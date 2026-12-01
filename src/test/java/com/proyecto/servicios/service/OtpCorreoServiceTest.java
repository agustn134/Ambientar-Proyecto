package com.proyecto.servicios.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import java.util.Properties;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OtpCorreoServiceTest {
    @Test
    void enviaPlantillaConCodigoDinamicoSinPerderCeros() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
        when(sender.createMimeMessage()).thenReturn(message);
        ObjectMapper mapper = new ObjectMapper();
        var service = new OtpCorreoService(provider, "in-v3.mailjet.com",
            "sender@example.com", false, 8574780, false, mapper);

        service.enviarOtp("USER@example.com", "001234", 180, "ANDROID");

        verify(sender).send(message);
        assertEquals("8574780", message.getHeader("X-MJ-TemplateID", null));
        assertEquals("true", message.getHeader("X-MJ-TemplateLanguage", null));
        assertEquals("0", message.getHeader("X-MJ-TemplateErrorDeliver", null));
        var variables = mapper.readTree(message.getHeader("X-MJ-Vars", null));
        assertEquals("001234", variables.get("codigoOtp").asText());
        assertEquals(3, variables.get("minutos").asInt());
        assertEquals("ANDROID", variables.get("plataforma").asText());
        assertEquals("user@example.com", message.getAllRecipients()[0].toString());
        assertNull(service.obtenerUltimoCodigoParaPruebas("user@example.com"));
    }

    @Test void htmlIncluyeCodigoRealAntesDeLlegarAMailjet() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
        when(sender.createMimeMessage()).thenReturn(message);
        var service = new OtpCorreoService(provider, "in-v3.mailjet.com", "sender@example.com", false, 8583682, true, new ObjectMapper());
        service.enviarOtp("user@example.com", "001234", 180, "WEB");
        var bytes = new java.io.ByteArrayOutputStream();
        message.writeTo(bytes);
        var recibido = new MimeMessage(Session.getInstance(new Properties()), new java.io.ByteArrayInputStream(bytes.toByteArray()));
        String contenido = contenido(recibido);
        assertTrue(contenido.contains("001234"));
        assertTrue(contenido.contains("<html"));
        assertTrue(contenido.contains("3 minutos"));
        assertFalse(contenido.contains("{{"));
        // No pedir al proveedor que sustituya el HTML ya resuelto por otra plantilla.
        assertNull(recibido.getHeader("X-MJ-TemplateID", null));
        assertNull(recibido.getHeader("X-MJ-Vars", null));
        assertEquals("otp-inline-v1", recibido.getHeader("X-GPago-Message-Version", null));
        verify(sender).send(message);
        assertNull(service.obtenerUltimoCodigoParaPruebas("user@example.com"));
    }
    @Test void variablesDelHtmlSeEscapan() {
        String html = OtpCorreoService.htmlOtp("001234",3,"<script>alert(1)</script>");
        assertFalse(html.contains("<script>"));
        assertTrue(html.contains("&lt;script&gt;"));
    }
    private static String contenido(jakarta.mail.Part part) throws Exception {
        Object value = part.getContent();
        if(value instanceof String texto) return part.isMimeType("text/html") ? texto : "";
        if(value instanceof jakarta.mail.Multipart multi) {
            StringBuilder result = new StringBuilder();
            for(int i=0;i<multi.getCount();i++) result.append(contenido(multi.getBodyPart(i)));
            return result.toString();
        }
        return "";
    }
}
