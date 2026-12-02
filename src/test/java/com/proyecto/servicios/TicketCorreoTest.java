package com.proyecto.servicios;

import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository;
import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository.Ticket;
import com.proyecto.servicios.service.TicketCorreoService;
import com.proyecto.servicios.scheduler.TicketCorreoWorker;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TicketCorreoTest {
    @Test void envioSimuladoConstruyeMimeConTicketRealSinPlantillaRemota() throws Exception {
        var sender=mock(org.springframework.mail.javamail.JavaMailSender.class);
        @SuppressWarnings("unchecked")
        org.springframework.beans.factory.ObjectProvider<org.springframework.mail.javamail.JavaMailSender> provider=mock(org.springframework.beans.factory.ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        var message=new jakarta.mail.internet.MimeMessage(jakarta.mail.Session.getInstance(new java.util.Properties()));
        when(sender.createMimeMessage()).thenReturn(message);
        var ticket=new Ticket(java.util.UUID.randomUUID(),"cliente@example.com","Recarga","Servicio",new java.math.BigDecimal("150.00"),"123456789012345","Conserva tu ticket","****1234",null,java.time.LocalDateTime.now());
        new TicketCorreoService(provider,"in-v3.mailjet.com","sender@example.com").enviarSimulado(ticket);
        verify(sender).send(message);
        assertTrue(message.getSubject().contains("simulación"));
        assertTrue(message.getContent() instanceof jakarta.mail.Multipart);
        assertNull(message.getHeader("X-MJ-TemplateID",null));
    }
    @Test void correoIncluyeUpcLeyendaYReferenciaEnmascaradaConHtmlSeguro() {
        var t=new Ticket(java.util.UUID.randomUUID(),"cliente@example.com","Recarga 150","Ejemplo",
            new java.math.BigDecimal("150.00"),"123456789012345","Conserva tu ticket <script>alert(1)</script>","******1234","9988",java.time.LocalDateTime.of(2026,11,30,12,0));
        String html=TicketCorreoService.html(t);
        assertTrue(html.contains("123456789012345"));assertTrue(html.contains("******1234"));
        assertTrue(html.contains("Conserva tu ticket"));assertTrue(html.contains("&lt;script&gt;"));assertFalse(html.contains("<script>"));
        assertTrue(TicketCorreoService.texto(t).contains("150.00 MXN"));
    }
    @Test void unFalloDeCorreoSoloReprogramaLaTareaDeNotificacion() throws Exception {
        var repo=mock(TicketCorreoRepository.class);var correo=mock(TicketCorreoService.class);
        var id=java.util.UUID.randomUUID();when(correo.configurado()).thenReturn(true);
        when(repo.pendientes()).thenReturn(java.util.List.of(id));when(repo.reclamar(id)).thenReturn(true);
        doThrow(new org.springframework.mail.MailSendException("Fallo controlado")).when(correo).enviar(any());
        new TicketCorreoWorker(repo,correo).pendientes();
        verify(repo).fallido(id);verify(repo,never()).entregado(id);
    }
    @Test void correoUsaTablasConTarjetaBlancaYMismosDatosQueElComprobanteDeLaApp() {
        var t=new Ticket(java.util.UUID.randomUUID(),"cliente@example.com","Recarga $30","Telcel",
            new java.math.BigDecimal("30.00"),"218482218908790","Conserva tu comprobante","****4553",null,java.time.LocalDateTime.of(2026,12,2,5,50,5));
        String html=TicketCorreoService.html(t);
        assertFalse(html.contains("<main"));
        assertTrue(html.contains("bgcolor='#FFFFFF'"));
        assertTrue(html.contains("Pagada"));assertTrue(html.contains("$30.00 MXN"));
        assertTrue(html.contains("02/12/2026, 05:50:05"));assertTrue(html.contains("Leyenda del producto"));
        assertFalse(html.contains("Folio del proveedor"));
    }
}
