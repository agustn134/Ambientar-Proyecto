package com.proyecto.servicios.repositorys.simulacion;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.integration.gestopago.TokenCacheCipher;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

/** Mismo patrón de pago_correos_ticket (V18), pero leyendo el payload cifrado del
 * flujo simulado, el único lugar donde se conservó servicio/producto/legend/referencia
 * al momento de la compra. */
@Repository
@org.springframework.context.annotation.Profile("simulacion")
public class SimulacionCorreoTicketRepository {
    private final JdbcTemplate sql;
    private final ObjectMapper mapper;
    private final TokenCacheCipher storage;
    public SimulacionCorreoTicketRepository(@Qualifier("sfDatasource") javax.sql.DataSource ds,ObjectMapper mapper,
            @Value("${simulacion.storage-key-base64}") String key) {
        sql=new JdbcTemplate(ds);this.mapper=mapper;
        try{if(Base64.getDecoder().decode(key).length!=32)throw new IllegalArgumentException();}
        catch(Exception ex){throw new IllegalStateException("Configura SIMULACION_STORAGE_KEY_BASE64 con 32 bytes Base64.");}
        storage=new TokenCacheCipher(key);
    }
    public record Ticket(UUID id,String correo,String producto,String servicio,BigDecimal monto,
        String upc,String leyenda,String referencia,LocalDateTime fecha) {}
    public List<UUID> pendientes() {
        return sql.query("SELECT pago_id FROM simulacion_correos_ticket WHERE entregado_en IS NULL AND intentos<5 AND siguiente_en<=CURRENT_TIMESTAMP AND (bloqueado_hasta IS NULL OR bloqueado_hasta<CURRENT_TIMESTAMP) ORDER BY creado_en LIMIT 10",
            (r,n)->r.getObject(1,UUID.class));
    }
    public boolean reclamar(UUID id) {
        return sql.update("UPDATE simulacion_correos_ticket SET bloqueado_hasta=?,intentos=intentos+1 WHERE pago_id=? AND entregado_en IS NULL AND intentos<5 AND siguiente_en<=CURRENT_TIMESTAMP AND (bloqueado_hasta IS NULL OR bloqueado_hasta<CURRENT_TIMESTAMP)",
            Timestamp.valueOf(LocalDateTime.now().plusMinutes(5)),id)==1;
    }
    public Ticket leer(UUID id) {
        return sql.query("""
            SELECT p.id,c.correo_electronico,p.monto,p.upc,p.payload_cifrado,p.actualizado_en
            FROM simulacion_pagos p JOIN clientes c ON c.id=p.cliente_id
            WHERE p.id=? AND p.estado='CAPTURED'
            """,(r,n)->{
                JsonNode json;
                try{json=mapper.readTree(storage.decrypt(r.getString(5)));}
                catch(Exception ex){throw new IllegalStateException("No fue posible leer el detalle del ticket simulado",ex);}
                String referencia=json.path("referencia").asText("");
                if(referencia.isBlank())referencia=json.path("telefono").asText("");
                return new Ticket(r.getObject(1,UUID.class),r.getString(2),json.path("producto").asText(null),
                    json.path("servicio").asText(null),r.getBigDecimal(3),r.getString(4),
                    blank(json.path("legend").asText(null)),enmascarar(referencia),
                    r.getTimestamp(6).toLocalDateTime());
            },id)
            .stream().findFirst().orElseThrow(()->new IllegalStateException("El ticket requiere un pago simulado confirmado"));
    }
    public void entregado(UUID id) {sql.update("UPDATE simulacion_correos_ticket SET entregado_en=CURRENT_TIMESTAMP,bloqueado_hasta=NULL WHERE pago_id=?",id);}
    public void fallido(UUID id) {sql.update("UPDATE simulacion_correos_ticket SET bloqueado_hasta=NULL,siguiente_en=? WHERE pago_id=?",Timestamp.valueOf(LocalDateTime.now().plusMinutes(15)),id);}
    private static String blank(String v){return v==null || v.isBlank()?null:v;}
    /** Solo los últimos 4 caracteres; referencias de 4 o menos se ocultan por completo. */
    private static String enmascarar(String referencia) {
        if(referencia==null || referencia.isBlank())return null;
        String r=referencia.trim();
        return r.length()<=4 ? "••••" : "•".repeat(Math.min(r.length()-4,12))+r.substring(r.length()-4);
    }
}
