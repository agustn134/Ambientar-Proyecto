package com.proyecto.servicios.repositorys.gestopago;

import com.proyecto.servicios.exception.RecursoNoEncontradoException;
import com.proyecto.servicios.model.cliente.ConsultasResponse.Pagina;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.ComprobanteHistorial;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.Estado;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.FiltroHistorial;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Historial de operaciones propias en cualquier estado (CAPTURED, FAILED, UNKNOWN, RESERVED, PROCESSING).
 * Solo lee columnas ya persistidas: nunca expone payload cifrado, evidencia del proveedor ni la referencia completa.
 */
@Repository
@Transactional(value = "sfTransactionManager", readOnly = true)
public class HistorialPagoRepository {
    static final String LEYENDA_COMPROBANTE = "Comprobante de pago";
    static final String LEYENDA_FALLIDA = "Constancia de intento — no acredita un pago";
    static final String LEYENDA_INCIERTA = "Operación pendiente de confirmación — no acredita un pago confirmado";
    static final String LEYENDA_EN_PROCESO = "Operación en proceso — no acredita un pago confirmado";

    private static final String FILTRO_PROPIETARIO = """
            FROM pago_operaciones po
            JOIN cuentas c ON c.id = po.cuenta_id
            JOIN usuarios u ON u.id = ? AND u.cliente_id = c.cliente_id AND u.activo = TRUE
            JOIN clientes cl ON cl.id = c.cliente_id AND cl.estatus = 'ACTIVO'
            LEFT JOIN gestopago_productos gp ON gp.id_producto = po.id_producto
            WHERE po.cliente_id = c.cliente_id
            """;
    // Variante por cliente (para consulta administrativa del historial ajeno). No exige
    // que el llamador sea titular de la cuenta: la autorización (permiso específico +
    // auditoría) se resuelve en el servicio que invoca este repositorio, nunca aquí.
    private static final String FILTRO_POR_CLIENTE = """
            FROM pago_operaciones po
            JOIN cuentas c ON c.id = po.cuenta_id
            LEFT JOIN gestopago_productos gp ON gp.id_producto = po.id_producto
            WHERE c.cliente_id = ?
            """;
    private static final String COLUMNAS = """
            SELECT po.id, po.cuenta_id, po.id_servicio, gp.servicio, po.id_producto, gp.producto,
                   po.monto, po.estado, po.upc, po.id_tx, po.creado_en, po.actualizado_en,
                   po.referencia_enmascarada, po.revision_manual, po.legend_producto, po.codigo_proveedor
            """;

    private final JdbcTemplate sql;

    public HistorialPagoRepository(@Qualifier("sfDatasource") DataSource ds) {
        this.sql = new JdbcTemplate(ds);
    }

    /** {@code desde}/{@code hasta} son fechas inclusivas sobre la fecha de creación; cualquiera puede ser null. */
    public Pagina<ComprobanteHistorial> listarPorUsuario(long usuarioId, int page, int size,
                                                         FiltroHistorial filtro, LocalDate desde, LocalDate hasta) {
        exigirUsuarioActivo(usuarioId);
        // Solo se concatenan fragmentos fijos del código; los valores del cliente siempre van como parámetros.
        StringBuilder where = new StringBuilder(FILTRO_PROPIETARIO);
        List<Object> params = new ArrayList<>();
        params.add(usuarioId);
        if (filtro != null) {
            where.append(" AND ").append(filtro.sql()).append('\n');
        }
        if (desde != null) {
            where.append(" AND po.creado_en >= ?\n");
            params.add(Timestamp.valueOf(desde.atStartOfDay()));
        }
        if (hasta != null) {
            where.append(" AND po.creado_en < ?\n");
            params.add(Timestamp.valueOf(hasta.plusDays(1).atStartOfDay()));
        }
        Long totalObj = sql.queryForObject("SELECT COUNT(*) " + where, Long.class, params.toArray());
        long totalElementos = totalObj != null ? totalObj : 0L;
        int totalPaginas = size > 0 ? (int) ((totalElementos + size - 1) / size) : 0;
        long offset = (long) page * size;

        List<Object> paramsPagina = new ArrayList<>(params);
        paramsPagina.add(size);
        paramsPagina.add(offset);
        List<ComprobanteHistorial> contenido = sql.query(
                COLUMNAS + where + " ORDER BY po.creado_en DESC, po.id DESC LIMIT ? OFFSET ?",
                (r, n) -> mapear(r), paramsPagina.toArray());
        return new Pagina<>(contenido, page, size, totalElementos, totalPaginas);
    }

    /** Historial de TODAS las operaciones de un cliente (cualquiera de sus cuentas), para
     * uso administrativo exclusivo. El llamador ya validó permiso_historial_ajeno y debe
     * registrar la auditoría correspondiente. */
    public Pagina<ComprobanteHistorial> listarPorCliente(long clienteId, int page, int size,
                                                          FiltroHistorial filtro, LocalDate desde, LocalDate hasta) {
        Integer existe = sql.queryForObject("SELECT COUNT(*) FROM clientes WHERE id=?", Integer.class, clienteId);
        if (existe == null || existe == 0) throw new RecursoNoEncontradoException();
        StringBuilder where = new StringBuilder(FILTRO_POR_CLIENTE);
        List<Object> params = new ArrayList<>();
        params.add(clienteId);
        if (filtro != null) {
            where.append(" AND ").append(filtro.sql()).append('\n');
        }
        if (desde != null) {
            where.append(" AND po.creado_en >= ?\n");
            params.add(Timestamp.valueOf(desde.atStartOfDay()));
        }
        if (hasta != null) {
            where.append(" AND po.creado_en < ?\n");
            params.add(Timestamp.valueOf(hasta.plusDays(1).atStartOfDay()));
        }
        Long totalObj = sql.queryForObject("SELECT COUNT(*) " + where, Long.class, params.toArray());
        long totalElementos = totalObj != null ? totalObj : 0L;
        int totalPaginas = size > 0 ? (int) ((totalElementos + size - 1) / size) : 0;
        long offset = (long) page * size;

        List<Object> paramsPagina = new ArrayList<>(params);
        paramsPagina.add(size);
        paramsPagina.add(offset);
        List<ComprobanteHistorial> contenido = sql.query(
                COLUMNAS + where + " ORDER BY po.creado_en DESC, po.id DESC LIMIT ? OFFSET ?",
                (r, n) -> mapear(r), paramsPagina.toArray());
        return new Pagina<>(contenido, page, size, totalElementos, totalPaginas);
    }

    public ComprobanteHistorial detallePorUsuario(long usuarioId, UUID pagoId) {
        exigirUsuarioActivo(usuarioId);
        return sql.query(COLUMNAS + FILTRO_PROPIETARIO + " AND po.id = ?",
                        (r, n) -> mapear(r), usuarioId, pagoId)
                .stream()
                .findFirst()
                .orElseThrow(RecursoNoEncontradoException::new);
    }

    private void exigirUsuarioActivo(long usuarioId) {
        Integer activos = sql.queryForObject("""
                SELECT COUNT(*) FROM usuarios u
                JOIN clientes cl ON cl.id = u.cliente_id
                WHERE u.id = ? AND u.activo = TRUE AND cl.estatus = 'ACTIVO'
                """, Integer.class, usuarioId);
        if (activos == null || activos == 0) {
            throw new RecursoNoEncontradoException();
        }
    }

    private static ComprobanteHistorial mapear(ResultSet r) throws SQLException {
        Estado estado = Estado.valueOf(r.getString("estado"));
        String rawTx = r.getString("id_tx");
        String folioProveedor = (rawTx != null && !rawTx.isBlank()) ? rawTx.trim() : null;
        LocalDateTime actualizado = toLocalDateTime(r.getTimestamp("actualizado_en"));
        String tipo;
        String leyenda;
        switch (estado) {
            case CAPTURED -> { tipo = "COMPROBANTE_PAGO"; leyenda = LEYENDA_COMPROBANTE; }
            case FAILED -> { tipo = "CONSTANCIA_INTENTO"; leyenda = LEYENDA_FALLIDA; }
            case UNKNOWN -> { tipo = "OPERACION_PENDIENTE"; leyenda = LEYENDA_INCIERTA; }
            default -> { tipo = "OPERACION_EN_PROCESO"; leyenda = LEYENDA_EN_PROCESO; }
        }
        return new ComprobanteHistorial(
                r.getObject("id", UUID.class),
                r.getLong("cuenta_id"),
                r.getInt("id_servicio"),
                r.getString("servicio"),
                r.getInt("id_producto"),
                r.getString("producto"),
                r.getBigDecimal("monto"),
                estado,
                r.getString("upc"),
                folioProveedor,
                toLocalDateTime(r.getTimestamp("creado_en")),
                estado == Estado.CAPTURED ? actualizado : null,
                r.getString("referencia_enmascarada"),
                tipo,
                leyenda,
                r.getBoolean("revision_manual"),
                actualizado,
                r.getString("legend_producto"),
                r.getString("codigo_proveedor")
        );
    }

    private static LocalDateTime toLocalDateTime(Timestamp ts) {
        return ts != null ? ts.toLocalDateTime() : null;
    }
}
