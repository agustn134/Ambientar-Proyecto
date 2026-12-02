package com.proyecto.servicios.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.entity.gestopago.GestoPagoProducto;
import com.proyecto.servicios.exception.SimulacionException;
import com.proyecto.servicios.integration.simulacion.ProveedorSimulado;
import com.proyecto.servicios.model.gestopago.pago.CrearPagoRequest;
import com.proyecto.servicios.model.gestopago.simulacion.SimulacionDtos.*;
import com.proyecto.servicios.repositorys.gestopago.GestoPagoProductoRepository;
import com.proyecto.servicios.repositorys.simulacion.SimulacionRepository;
import com.proyecto.servicios.service.simulacion.PagoSimuladoService;
import jakarta.validation.Validation;
import org.junit.jupiter.api.*;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class SimulacionCatalogoTest {
    @Test void todoElCatalogoEsComprableSinListaManualYConDatosDelProducto() {
        var repo=mock(SimulacionRepository.class);
        var catalogo=mock(GestoPagoProductoRepository.class);
        var proveedor=mock(ProveedorSimulado.class);
        var productos=new ArrayList<GestoPagoProducto>();
        for(int i=1;i<=1500;i++) productos.add(GestoPagoProducto.builder()
            .idProducto(i).idServicio(i).idCatTipoServicio(i%2==0?13:4)
            .servicio("Servicio "+i).producto("Producto "+i).legend("Leyenda "+i)
            .tipoFront(String.valueOf(i%4)).precio(i%3==0?BigDecimal.ZERO:new BigDecimal("150.00")).build());
        when(catalogo.findByActivoTrue()).thenReturn(productos);
        try(var v=Validation.buildDefaultValidatorFactory()) {
            var servicio=new PagoSimuladoService(repo,catalogo,proveedor,new ObjectMapper(),v.getValidator(),Base64.getEncoder().encodeToString(new byte[32]));
            assertEquals(1500,servicio.productos().size());
            for(var p:servicio.productos()) {
                assertTrue(p.reglasCompra().habilitado());
                assertEquals("Leyenda "+p.idProducto(),p.legend());
                boolean telefono=p.idProducto()%2==0 || p.idProducto()%4==1; // categoría 13, o tipoFront 1 sin tipoReferencia
                var solicitud=new CrearPagoRequest(p.idServicio(),p.idProducto(),new BigDecimal("150.00"),telefono?"5512345678":null,telefono?null:"AB-123456");
                assertEquals(true,servicio.validar(solicitud).get("contratoLocalValido"));
                servicio.crear(7,"catalogo-"+p.idProducto(),new Solicitud(13L,solicitud,Escenario.EXITO));
            }
            verify(repo,times(1500)).reservar(eq(7L),eq(13L),anyString(),anyString(),eq(new BigDecimal("150.00")),any(),anyString(),anyString());
            verifyNoInteractions(proveedor);
            when(catalogo.findByActivoTrue()).thenReturn(List.of());
            assertTrue(servicio.productos().isEmpty()); // No productos fijos ni catálogo inventado.
            assertThrows(SimulacionException.class,()->servicio.validar(new CrearPagoRequest(1,1,BigDecimal.TEN,null,"AB123")));
        }
    }
    @Test void destinoSeDeduceDelCatalogoTelefonoParaTipoReferenciaAYReferenciaParaElResto() {
        var catalogo=mock(GestoPagoProductoRepository.class);
        when(catalogo.findByActivoTrue()).thenReturn(List.of(
            GestoPagoProducto.builder().idProducto(407).idServicio(133).idCatTipoServicio(2).servicio("Telcel").producto("Recarga $150")
                .tipoFront("1").tipoReferencia("a").precio(new BigDecimal("150.00")).build(),
            GestoPagoProducto.builder().idProducto(901).idServicio(300).idCatTipoServicio(8).servicio("Televia").producto("Televia $100")
                .tipoFront("1").tipoReferencia("bc").precio(new BigDecimal("100.00")).build(),
            GestoPagoProducto.builder().idProducto(902).idServicio(301).idCatTipoServicio(15).servicio("Agua").producto("Agua")
                .tipoFront("2").tipoReferencia("a").precio(BigDecimal.ZERO).build()));
        try(var v=Validation.buildDefaultValidatorFactory()) {
            var servicio=new PagoSimuladoService(mock(SimulacionRepository.class),catalogo,mock(ProveedorSimulado.class),new ObjectMapper(),v.getValidator(),Base64.getEncoder().encodeToString(new byte[32]));
            var porId=new java.util.HashMap<Integer,String>();
            for(var p:servicio.productos()) porId.put(p.idProducto(),p.reglasCompra().destino());
            assertEquals("TELEFONO",porId.get(407));
            assertEquals("REFERENCIA",porId.get(901));
            assertEquals("REFERENCIA",porId.get(902));
        }
    }
    @Test void servidorRechazaImportesYDestinosManipuladosSinReservar() {
        var repo=mock(SimulacionRepository.class);var catalogo=mock(GestoPagoProductoRepository.class);
        when(catalogo.findByActivoTrue()).thenReturn(List.of(
            GestoPagoProducto.builder().idProducto(1).idServicio(1).producto("Recarga").precio(new BigDecimal("100")).build(),
            GestoPagoProducto.builder().idProducto(2).idServicio(2).producto("Electricidad").build()));
        try(var v=Validation.buildDefaultValidatorFactory()) {
            var s=new PagoSimuladoService(repo,catalogo,mock(ProveedorSimulado.class),new ObjectMapper(),v.getValidator(),Base64.getEncoder().encodeToString(new byte[32]));
            for(var p:List.of(new CrearPagoRequest(1,1,BigDecimal.TEN,"5512345678",null),
                new CrearPagoRequest(1,1,new BigDecimal("100"),"abcdef1234",null),
                new CrearPagoRequest(2,2,BigDecimal.TEN,null,"<script>"),
                new CrearPagoRequest(2,2,new BigDecimal("10000.01"),null,"AB123"),
                new CrearPagoRequest(2,2,new BigDecimal("1.001"),null,"AB123")))
                assertThrows(SimulacionException.class,()->s.crear(7,"manipulada-01",new Solicitud(13L,p,Escenario.EXITO)));
            verifyNoInteractions(repo);
        }
    }
}
