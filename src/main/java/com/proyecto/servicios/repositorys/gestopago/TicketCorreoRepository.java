package com.proyecto.servicios.repositorys.gestopago;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;

@Repository
public class TicketCorreoRepository {
    private final JdbcTemplate sql;
    public TicketCorreoRepository(@Qualifier("sfDatasource") javax.sql.DataSource ds) {sql=new JdbcTemplate(ds);}
    public record Ticket(UUID id,String correo,String producto,String servicio,java.math.BigDecimal monto,
        String upc,String leyenda,String referencia,String folioProveedor,LocalDateTime fecha) {}
    public List<UUID> pendientes() {
        return sql.query("SELECT pago_id FROM pago_correos_ticket WHERE entregado_en IS NULL AND intentos<5 AND siguiente_en<=CURRENT_TIMESTAMP AND (bloqueado_hasta IS NULL OR bloqueado_hasta<CURRENT_TIMESTAMP) ORDER BY creado_en LIMIT 10",
            (r,n)->r.getObject(1,UUID.class));
    }
    public boolean reclamar(UUID id) {
        return sql.update("UPDATE pago_correos_ticket SET bloqueado_hasta=?,intentos=intentos+1 WHERE pago_id=? AND entregado_en IS NULL AND intentos<5 AND siguiente_en<=CURRENT_TIMESTAMP AND (bloqueado_hasta IS NULL OR bloqueado_hasta<CURRENT_TIMESTAMP)",
            Timestamp.valueOf(LocalDateTime.now().plusMinutes(5)),id)==1;
    }
    public Ticket leer(UUID id) {
        return sql.query("""
            SELECT p.id,u.correo,g.producto,g.servicio,p.monto,p.upc,p.legend_producto,p.referencia_enmascarada,p.id_tx,p.actualizado_en
            FROM pago_operaciones p JOIN usuarios u ON u.id=p.usuario_id
            LEFT JOIN gestopago_productos g ON g.id_producto=p.id_producto
            WHERE p.id=? AND p.estado='CAPTURED'
            """,(r,n)->new Ticket(r.getObject(1,UUID.class),r.getString(2),r.getString(3),r.getString(4),r.getBigDecimal(5),
                r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getTimestamp(10).toLocalDateTime()),id)
            .stream().findFirst().orElseThrow(()->new IllegalStateException("El ticket requiere un pago confirmado"));
    }
    public void entregado(UUID id) {sql.update("UPDATE pago_correos_ticket SET entregado_en=CURRENT_TIMESTAMP,bloqueado_hasta=NULL WHERE pago_id=?",id);}
    public void fallido(UUID id) {sql.update("UPDATE pago_correos_ticket SET bloqueado_hasta=NULL,siguiente_en=? WHERE pago_id=?",Timestamp.valueOf(LocalDateTime.now().plusMinutes(15)),id);}
}
