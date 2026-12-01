package com.proyecto.servicios;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.model.gestion.AsignarRolPermisosRequest;
import com.proyecto.servicios.model.cliente.OperacionRequest;
import com.proyecto.servicios.model.fondeo.FondeoDemoDtos.SolicitudAbono;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GestionContratoTest {
    final ObjectMapper mapper=new ObjectMapper();

    @Test void identificadoresNoSeTruncanNiAceptanTexto() {
        for(String valor:new String[]{"1.9","\"1\"","true","1e2"}) {
            assertThrows(com.fasterxml.jackson.core.JsonProcessingException.class,
                ()->mapper.readValue("{\"id\":"+valor+"}",OperacionRequest.Id.class));
        }
    }

    @Test void permisosSonBooleanosJsonLiterales() {
        for(String valor:new String[]{"\"true\"","1","\"false\""}) {
            assertThrows(com.fasterxml.jackson.core.JsonProcessingException.class,()->mapper.readValue(
                "{\"usuarioId\":1,\"rol\":\"EJECUTIVO\",\"permisoGestionRoles\":"+valor+"}",AsignarRolPermisosRequest.class));
        }
    }

    @Test void abonoNoAdmiteExponentesCadenasNiMasDeDosDecimales() throws Exception {
        for(String monto:new String[]{"1e2","\"200\"","20.001","-1"}) {
            assertThrows(com.fasterxml.jackson.core.JsonProcessingException.class,()->mapper.readValue(
                "{\"cuentaId\":1,\"monto\":"+monto+",\"motivo\":\"Prueba\"}",SolicitudAbono.class));
        }
        assertEquals(new java.math.BigDecimal("200.00"),mapper.readValue(
            "{\"cuentaId\":1,\"monto\":200.00,\"motivo\":\"Prueba\"}",SolicitudAbono.class).monto());
    }
}
