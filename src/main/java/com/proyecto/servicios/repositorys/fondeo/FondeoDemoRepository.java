package com.proyecto.servicios.repositorys.fondeo;

import com.proyecto.servicios.exception.FondeoDemoException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Transacciones cortas sin HTTP. Orden de bloqueos: cuenta, luego inserción del abono.
 * Acredita exclusivamente {@code cuentas.saldo} (el mismo saldo que reserva y consulta el
 * flujo de compra); nunca {@code simulacion_saldos}.
 */
@Repository
@Profile("!simulacion")
public class FondeoDemoRepository {
    private final JdbcTemplate sql;
    private final TransactionTemplate tx;

    public FondeoDemoRepository(@Qualifier("sfDatasource") DataSource ds,
            @Qualifier("sfTransactionManager") PlatformTransactionManager manager) {
        sql = new JdbcTemplate(ds);
        tx = new TransactionTemplate(manager);
        tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public record Registro(UUID folio, Long cuentaId, BigDecimal monto, String motivo, String referencia,
            String origen, LocalDateTime creadoEn, BigDecimal saldoDisponible) {}

    /** Devuelve el abono existente si (ejecutivo, clave) ya coincide en huella, o null si no existe. */
    public Registro buscarPorClave(long ejecutivoUsuarioId, String key, String huella) {
        return tx.execute(s -> buscarPorClaveEnTransaccion(ejecutivoUsuarioId, key, huella));
    }

    private Registro buscarPorClaveEnTransaccion(long ejecutivoUsuarioId, String key, String huella) {
        return sql.query(
                "SELECT folio, huella FROM pago_abonos_demo WHERE ejecutivo_usuario_id=? AND idempotencia=?",
                (r, n) -> new Object[]{r.getObject(1, UUID.class), r.getString(2)}, ejecutivoUsuarioId, key)
            .stream().findFirst()
            .map(row -> {
                if (!huella.equals(row[1])) throw new FondeoDemoException(409, "IDEMPOTENCIA_CONFLICTO");
                return leer((UUID) row[0]);
            }).orElse(null);
    }

    /** Bloquea la cuenta, verifica que esté activa y pertenezca al cliente, acredita el saldo
     * y persiste el abono en una sola transacción. Lanza 404/422/409 según corresponda. */
    public Registro registrar(long ejecutivoUsuarioId, long cuentaId, String key, String huella,
            BigDecimal monto, String motivo, String referencia, UUID folio) {
        try {
            return tx.execute(s -> {
                if (sql.query("SELECT id FROM cuentas WHERE id=? FOR UPDATE", (r, n) -> r.getLong(1), cuentaId).isEmpty())
                    throw new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO");
                var previo = buscarPorClaveEnTransaccion(ejecutivoUsuarioId, key, huella);
                if (previo != null) return previo;
                // El envío real toma el mismo bloqueo de cuenta. Nunca mezclar un abono
                // ficticio con una reserva o un envío incierto ya en curso.
                if (sql.queryForObject("SELECT count(*) FROM pago_operaciones WHERE cuenta_id=? AND estado IN ('RESERVED','PROCESSING','UNKNOWN')",
                        Long.class, cuentaId) > 0)
                    throw new FondeoDemoException(409, "CUENTA_CON_OPERACIONES_PENDIENTES");
                var rows = sql.query("""
                    SELECT c.cliente_id, c.estatus, cl.estatus FROM cuentas c
                    JOIN clientes cl ON cl.id = c.cliente_id WHERE c.id=?
                    """, (r, n) -> new Object[]{r.getLong(1), r.getString(2), r.getString(3)}, cuentaId);
                if (rows.isEmpty()) throw new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO");
                if (!"ACTIVA".equals(rows.get(0)[1]) || !"ACTIVO".equals(rows.get(0)[2]))
                    throw new FondeoDemoException(422, "CUENTA_INACTIVA");
                long clienteId = (long) rows.get(0)[0];
                sql.update("UPDATE cuentas SET saldo = saldo + ?, saldo_demostracion = TRUE WHERE id=?", monto, cuentaId);
                sql.update("""
                    INSERT INTO pago_abonos_demo
                        (folio, cuenta_id, cliente_id, ejecutivo_usuario_id, monto, motivo, referencia,
                         idempotencia, huella)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """, folio, cuentaId, clienteId, ejecutivoUsuarioId, monto, motivo,
                        (referencia == null || referencia.isBlank()) ? null : referencia, key, huella);
                return leer(folio);
            });
        } catch (DuplicateKeyException ex) {
            // La transacción ya fue revertida, incluido el incremento de saldo.
            // PostgreSQL no permite consultar dentro de una transacción abortada.
            var existente = buscarPorClave(ejecutivoUsuarioId, key, huella);
            if (existente != null) return existente;
            throw new FondeoDemoException(409, "REFERENCIA_DUPLICADA");
        }
    }

    public record RegistroReversion(UUID folio, UUID abonoFolio, Long cuentaId, BigDecimal monto, String motivo,
            LocalDateTime creadoEn, BigDecimal saldoDisponible) {}

    /** Devuelve la reversión existente si (ejecutivo, clave) ya coincide en huella, o null si no existe. */
    public RegistroReversion buscarReversionPorClave(long ejecutivoUsuarioId, String key, String huella) {
        return tx.execute(s -> buscarReversionPorClaveEnTransaccion(ejecutivoUsuarioId, key, huella));
    }

    private RegistroReversion buscarReversionPorClaveEnTransaccion(long ejecutivoUsuarioId, String key, String huella) {
        return sql.query(
                "SELECT folio, huella FROM pago_abonos_demo_reversiones WHERE ejecutivo_usuario_id=? AND idempotencia=?",
                (r, n) -> new Object[]{r.getObject(1, UUID.class), r.getString(2)}, ejecutivoUsuarioId, key)
            .stream().findFirst()
            .map(row -> {
                if (!huella.equals(row[1])) throw new FondeoDemoException(409, "IDEMPOTENCIA_CONFLICTO");
                return leerReversion((UUID) row[0]);
            }).orElse(null);
    }

    /** Bloquea la cuenta del abono original, revierte exactamente su monto y registra la
     * reversión en una sola transacción. Nunca toca saldo_reservado ni permite dejar el
     * saldo disponible en negativo; nunca borra ni modifica el abono original. */
    public RegistroReversion revertir(long ejecutivoUsuarioId, UUID abonoFolio, String key, String huella, String motivo, UUID folioReversion) {
        try {
            return tx.execute(s -> {
                var previo = buscarReversionPorClaveEnTransaccion(ejecutivoUsuarioId, key, huella);
                if (previo != null) return previo;
                var abono = sql.query("SELECT cuenta_id, monto FROM pago_abonos_demo WHERE folio=?",
                        (r, n) -> new Object[]{r.getLong(1), r.getBigDecimal(2)}, abonoFolio)
                        .stream().findFirst().orElseThrow(() -> new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO"));
                long cuentaId = (long) abono[0];
                BigDecimal monto = (BigDecimal) abono[1];
                if (sql.query("SELECT id FROM cuentas WHERE id=? FOR UPDATE", (r, n) -> r.getLong(1), cuentaId).isEmpty())
                    throw new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO");
                previo = buscarReversionPorClaveEnTransaccion(ejecutivoUsuarioId, key, huella);
                if (previo != null) return previo;
                if (sql.queryForObject("SELECT count(*) FROM pago_abonos_demo_reversiones WHERE abono_folio=?", Long.class, abonoFolio) > 0)
                    throw new FondeoDemoException(409, "ABONO_YA_REVERTIDO");
                if (sql.queryForObject("SELECT count(*) FROM pago_operaciones WHERE cuenta_id=? AND estado IN ('RESERVED','PROCESSING','UNKNOWN')",
                        Long.class, cuentaId) > 0)
                    throw new FondeoDemoException(409, "CUENTA_CON_OPERACIONES_PENDIENTES");
                var saldoActual = sql.queryForObject("SELECT saldo,saldo_reservado FROM cuentas WHERE id=?",
                        (r, n) -> new BigDecimal[]{r.getBigDecimal(1), r.getBigDecimal(2)}, cuentaId);
                BigDecimal disponible = saldoActual[0].subtract(saldoActual[1]);
                if (disponible.compareTo(monto) < 0)
                    throw new FondeoDemoException(422, "SALDO_INSUFICIENTE_PARA_REVERTIR");
                sql.update("UPDATE cuentas SET saldo = saldo - ? WHERE id=?", monto, cuentaId);
                sql.update("""
                    INSERT INTO pago_abonos_demo_reversiones
                        (folio, abono_folio, cuenta_id, ejecutivo_usuario_id, monto, motivo, idempotencia, huella)
                    VALUES (?,?,?,?,?,?,?,?)
                    """, folioReversion, abonoFolio, cuentaId, ejecutivoUsuarioId, monto, motivo, key, huella);
                sql.update("INSERT INTO auditoria_eventos(actor_usuario_id,accion,objetivo_tipo,objetivo_id,resultado,folio) VALUES(?,?,?,?,?,?)",
                    ejecutivoUsuarioId,"REVERTIR_ABONO_DEMO","CUENTA",cuentaId,"EXITO",folioReversion);
                return leerReversion(folioReversion);
            });
        } catch (DuplicateKeyException ex) {
            var existente = buscarReversionPorClave(ejecutivoUsuarioId, key, huella);
            if (existente != null) return existente;
            // La única otra restricción UNIQUE es abono_folio: ya existe una reversión previa.
            throw new FondeoDemoException(409, "ABONO_YA_REVERTIDO");
        }
    }

    private RegistroReversion leerReversion(UUID folio) {
        return sql.query("""
            SELECT v.folio, v.abono_folio, v.cuenta_id, v.monto, v.motivo, v.creado_en, c.saldo, c.saldo_reservado
            FROM pago_abonos_demo_reversiones v JOIN cuentas c ON c.id = v.cuenta_id WHERE v.folio=?
            """, (r, n) -> new RegistroReversion(
                r.getObject(1, UUID.class), r.getObject(2, UUID.class), r.getLong(3), r.getBigDecimal(4), r.getString(5),
                r.getTimestamp(6).toLocalDateTime(), r.getBigDecimal(7).subtract(r.getBigDecimal(8))), folio)
            .stream().findFirst().orElseThrow(() -> new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO"));
    }

    private Registro leer(UUID folio) {
        return sql.query("""
            SELECT a.folio, a.cuenta_id, a.monto, a.motivo, a.referencia, a.origen, a.creado_en,
                   c.saldo, c.saldo_reservado
            FROM pago_abonos_demo a JOIN cuentas c ON c.id = a.cuenta_id WHERE a.folio=?
            """, (r, n) -> new Registro(
                r.getObject(1, UUID.class), r.getLong(2), r.getBigDecimal(3), r.getString(4), r.getString(5),
                r.getString(6), r.getTimestamp(7).toLocalDateTime(),
                r.getBigDecimal(8).subtract(r.getBigDecimal(9))), folio)
            .stream().findFirst().orElseThrow(() -> new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO"));
    }

    /** Detalle propio del ejecutivo o del cliente dueño de la cuenta; 404 si es de un tercero. */
    public Registro consultar(UUID folio, long usuarioId, boolean esEjecutivo) {
        return tx.execute(s -> {
            var registro = leer(folio);
            if (esEjecutivo) return registro;
            var propio = sql.query("""
                SELECT 1 FROM pago_abonos_demo a JOIN clientes cl ON cl.id=a.cliente_id
                JOIN usuarios u ON u.cliente_id=cl.id WHERE a.folio=? AND u.id=?
                """, (r, n) -> 1, folio, usuarioId);
            if (propio.isEmpty()) throw new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO");
            return registro;
        });
    }

    public record Pagina(List<Registro> contenido, long total) {}

    /** Abonos propios del cliente autenticado (todas sus cuentas), más recientes primero. */
    public Pagina listarPropios(long usuarioId, int page, int size) {
        return tx.execute(s -> {
            var clientes = sql.query(
                    "SELECT cliente_id FROM usuarios WHERE id=? AND activo",
                    (r, n) -> r.getLong(1), usuarioId);
            if (clientes.isEmpty()) throw new FondeoDemoException(404, "RECURSO_NO_ENCONTRADO");
            long clienteId = clientes.get(0);
            long total = sql.queryForObject(
                    "SELECT count(*) FROM pago_abonos_demo WHERE cliente_id=?", Long.class, clienteId);
            var contenido = sql.query("""
                SELECT a.folio, a.cuenta_id, a.monto, a.motivo, a.referencia, a.origen, a.creado_en,
                       c.saldo, c.saldo_reservado
                FROM pago_abonos_demo a JOIN cuentas c ON c.id = a.cuenta_id
                WHERE a.cliente_id=? ORDER BY a.creado_en DESC, a.folio DESC LIMIT ? OFFSET ?
                """, (r, n) -> new Registro(
                    r.getObject(1, UUID.class), r.getLong(2), r.getBigDecimal(3), r.getString(4), r.getString(5),
                    r.getString(6), r.getTimestamp(7).toLocalDateTime(),
                    r.getBigDecimal(8).subtract(r.getBigDecimal(9))),
                    clienteId, size, (long) page * size);
            return new Pagina(contenido, total);
        });
    }
}
