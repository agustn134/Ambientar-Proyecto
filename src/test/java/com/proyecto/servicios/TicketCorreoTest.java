package com.proyecto.servicios;

import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository;
import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository.Ticket;
import com.proyecto.servicios.service.TicketCorreoService;
import com.proyecto.servicios.scheduler.TicketCorreoWorker;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TicketCorreoTest {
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
}
