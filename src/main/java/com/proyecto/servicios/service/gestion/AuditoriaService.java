package com.proyecto.servicios.service.gestion;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.util.UUID;

/**
 * Registro de auditoría de operaciones administrativas sensibles. Solo guarda
 * identificadores y el resultado de la acción: nunca contraseñas, tokens, OTP, ni datos
 * personales adicionales del cliente afectado. Inserción simple, sin leer ni exponer el
 * registro desde ningún endpoint público (es un rastro para revisión interna/entrega).
 */
@Service
public class AuditoriaService {
    public enum Resultado { EXITO, RECHAZADO }

    private final JdbcTemplate sql;

    public AuditoriaService(@Qualifier("sfDatasource") DataSource ds) {
        this.sql = new JdbcTemplate(ds);
    }

    public void registrar(long actorUsuarioId, String accion, String objetivoTipo, Long objetivoId,
            Resultado resultado, UUID folio) {
        sql.update("""
            INSERT INTO auditoria_eventos (actor_usuario_id, accion, objetivo_tipo, objetivo_id, resultado, folio)
            VALUES (?,?,?,?,?,?)
            """, actorUsuarioId, accion, objetivoTipo, objetivoId, resultado.name(), folio);
    }

    public void registrar(long actorUsuarioId, String accion, String objetivoTipo, Long objetivoId, Resultado resultado) {
        registrar(actorUsuarioId, accion, objetivoTipo, objetivoId, resultado, null);
    }
}
