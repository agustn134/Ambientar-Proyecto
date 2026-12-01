package com.proyecto.servicios.repositorys.gestion;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;

import javax.sql.DataSource;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Tokens de restablecimiento de contraseña: solo se persiste el hash SHA-256 del token,
 * nunca el valor en claro. Un solo uso (usado_en), con expiración y límite de intentos
 * de verificación. Transacciones cortas, sin HTTP, mismo patrón que FondeoDemoRepository.
 */
@Repository
@Transactional("sfTransactionManager")
public class RestablecimientoPasswordRepository {
    private static final int MAX_INTENTOS = 5;

    private final JdbcTemplate sql;
    private final TransactionTemplate tx;

    public RestablecimientoPasswordRepository(@Qualifier("sfDatasource") DataSource ds,
            @Qualifier("sfTransactionManager") PlatformTransactionManager manager) {
        sql = new JdbcTemplate(ds);
        tx = new TransactionTemplate(manager);
        tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
    }

    public record Token(long id, long usuarioId, LocalDateTime expiraEn, LocalDateTime usadoEn, int intentos) {}

    @Transactional(value="sfTransactionManager", propagation=Propagation.REQUIRES_NEW)
    public Optional<String> emitir(long usuarioId, String hash, Long actor, LocalDateTime expira) {
        var rows=sql.query("SELECT correo,activo,cliente_id FROM usuarios WHERE id=? FOR UPDATE",
            (r,n)->new Object[]{r.getString(1),r.getBoolean(2),r.getLong(3)},usuarioId);
        if(rows.isEmpty() || !Boolean.TRUE.equals(rows.get(0)[1])) return Optional.empty();
        if(!"ACTIVO".equals(sql.queryForObject("SELECT estatus FROM clientes WHERE id=?",String.class,rows.get(0)[2])))
            return Optional.empty();
        invalidarPendientes(usuarioId);
        crear(usuarioId,hash,actor,expira);
        return Optional.of((String)rows.get(0)[0]);
    }

    public Optional<Long> usuarioPorHash(String hash) {
        return sql.query("SELECT usuario_id FROM restablecimientos_password WHERE token_hash=?",
            (r,n)->r.getLong(1),hash).stream().findFirst();
    }

    public void crear(long usuarioId, String tokenHash, Long solicitadoPorUsuarioId, LocalDateTime expiraEn) {
        tx.executeWithoutResult(s -> sql.update("""
            INSERT INTO restablecimientos_password (usuario_id, token_hash, solicitado_por_usuario_id, expira_en)
            VALUES (?,?,?,?)
            """, usuarioId, tokenHash, solicitadoPorUsuarioId, expiraEn));
    }

    /** Invalida (marca como usados) los tokens previos no usados del usuario: solo el
     * restablecimiento más reciente puede completarse, evitando confusión sobre cuál
     * correo o token es el vigente. */
    public void invalidarPendientes(long usuarioId) {
        tx.executeWithoutResult(s -> sql.update(
                "UPDATE restablecimientos_password SET usado_en=CURRENT_TIMESTAMP WHERE usuario_id=? AND usado_en IS NULL",
                usuarioId));
    }

    public Optional<Token> buscarPorHashParaUsar(String tokenHash) {
        return tx.execute(s -> {
            var filas = sql.query(
                    "SELECT id, usuario_id, expira_en, usado_en, intentos FROM restablecimientos_password WHERE token_hash=? FOR UPDATE",
                    (r, n) -> new Token(r.getLong(1), r.getLong(2),
                            r.getTimestamp(3).toLocalDateTime(),
                            r.getTimestamp(4) == null ? null : r.getTimestamp(4).toLocalDateTime(),
                            r.getInt(5)),
                    tokenHash);
            return filas.stream().findFirst();
        });
    }

    public void incrementarIntentos(long id) {
        tx.executeWithoutResult(s -> sql.update("UPDATE restablecimientos_password SET intentos=intentos+1 WHERE id=?", id));
    }

    public void marcarUsado(long id) {
        tx.executeWithoutResult(s -> sql.update("UPDATE restablecimientos_password SET usado_en=CURRENT_TIMESTAMP WHERE id=?", id));
    }

    public static int maxIntentos() { return MAX_INTENTOS; }
}
