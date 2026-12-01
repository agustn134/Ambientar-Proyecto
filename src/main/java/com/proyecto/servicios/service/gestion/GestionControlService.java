package com.proyecto.servicios.service.gestion;

import com.proyecto.servicios.exception.GestionException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import javax.sql.DataSource;

@Service
@Transactional(value="sfTransactionManager", propagation=Propagation.MANDATORY)
public class GestionControlService {
    private final JdbcTemplate sql;
    public GestionControlService(@Qualifier("sfDatasource") DataSource ds) { sql=new JdbcTemplate(ds); }
    public void bloquear() { sql.queryForObject("SELECT id FROM gestion_control WHERE id=1 FOR UPDATE", Integer.class); }
    public void revocarSesiones(long usuarioId) {
        sql.update("UPDATE usuario_sesiones_activas SET activa=FALSE WHERE usuario_id=?",usuarioId);
    }
    public void exigirOtroGestor(long objetivo) {
        Long total=sql.queryForObject("""
            SELECT count(*) FROM usuarios u JOIN clientes c ON c.id=u.cliente_id
            WHERE u.activo AND c.estatus='ACTIVO' AND u.rol='EJECUTIVO'
              AND u.permiso_gestion_roles AND u.id<>?
            """,Long.class,objetivo);
        if (total==null || total==0) throw new GestionException(409,"ULTIMO_GESTOR_DE_ROLES");
    }
}
