package com.proyecto.servicios.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.exception.SimulacionException;
import com.proyecto.servicios.integration.gestopago.TokenCacheCipher;
import com.proyecto.servicios.integration.simulacion.ProveedorSimulado;
import com.proyecto.servicios.model.gestopago.simulacion.SimulacionDtos.*;
import com.proyecto.servicios.repositorys.gestopago.GestoPagoProductoRepository;
import com.proyecto.servicios.repositorys.simulacion.SimulacionRepository;
import com.proyecto.servicios.service.simulacion.PagoSimuladoService;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SimulacionWebTest {
    @Test void detalleUsaOperacionPersistidaYReferenciaEnmascarada() {
        var repo=mock(SimulacionRepository.class);
        var id=UUID.randomUUID();var fecha=LocalDateTime.of(2026,12,1,12,0);
        String key=Base64.getEncoder().encodeToString(new byte[32]);
        var cifrado=new TokenCacheCipher(key).encrypt("{\"servicio\":\"Oui\",\"producto\":\"Recarga\",\"telefono\":\"5512345678\",\"legend\":\"Conserva el ticket\"}");
        when(repo.detalle(7,id)).thenReturn(new SimulacionRepository.Detalle(new Pago(id,13,new BigDecimal("150"),Estado.CAPTURED,true,false),cifrado,"12345",fecha,fecha));
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            var service=new PagoSimuladoService(repo,mock(GestoPagoProductoRepository.class),mock(ProveedorSimulado.class),new ObjectMapper(),factory.getValidator(),key);
            var out=service.detalle(7,id);
            assertEquals(true,out.get("simulado"));assertEquals(false,out.get("enviadoAProveedorReal"));
            assertEquals("****5678",out.get("referenciaEnmascarada"));assertEquals("Conserva el ticket",out.get("leyendaProducto"));
            assertFalse(out.toString().contains("5512345678"));assertFalse(out.containsKey("payload_cifrado"));
            when(repo.detalle(8,id)).thenThrow(new SimulacionException(404,"RECURSO_NO_ENCONTRADO"));
            assertThrows(SimulacionException.class,()->service.detalle(8,id));
            assertThrows(SimulacionException.class,()->service.historial(7,-1,10,null,null,null));
        }
    }
}
