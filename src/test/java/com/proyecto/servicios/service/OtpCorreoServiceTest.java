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
            "sender@example.com", false, 8574780, mapper);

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
}
