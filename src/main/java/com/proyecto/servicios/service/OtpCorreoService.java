package com.proyecto.servicios.service;

import com.proyecto.servicios.exception.OtpException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import jakarta.mail.MessagingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Slf4j
public class OtpCorreoService {
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String mailHost;
    private final String remitente;
    private final boolean buzonLocalPruebas;
    private final long templateId;
    private final ObjectMapper mapper;
    private final Map<String, String> ultimoCodigoPorCorreo = new ConcurrentHashMap<>();

    public OtpCorreoService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${gpago.mail.from:${spring.mail.username:no-reply@gpago.local}}") String remitente,
            @Value("${auth.otp.buzon-local-pruebas:false}") boolean buzonLocalPruebas,
            @Value("${gpago.mail.template-id:0}") long templateId,
            ObjectMapper mapper) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailHost = mailHost == null ? "" : mailHost.trim();
        this.remitente = remitente;
        this.buzonLocalPruebas = buzonLocalPruebas;
        if (templateId < 0) throw new IllegalArgumentException("ID de plantilla inválido");
        this.templateId = templateId;
        this.mapper = mapper;
    }

    public void enviarOtp(String correo, String codigoOtp, long ttlSeconds, String plataforma) {
        String normalizado = correo.toLowerCase(Locale.ROOT);
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (!mailHost.isEmpty() && sender != null) {
            try {
                SimpleMailMessage mensaje = new SimpleMailMessage();
                if (remitente != null && !remitente.isBlank()) {
                    mensaje.setFrom(remitente);
                }
                mensaje.setTo(normalizado);
                mensaje.setSubject("GPago · Código de verificación de inicio de sesión");
                long minutos = Math.max(1L, ttlSeconds / 60L);
                mensaje.setText("Tu código de verificación de un solo uso es: " + codigoOtp
                    + "\n\nVálido durante " + minutos + " minutos para iniciar sesión en " + plataforma
                    + ".\nSi no reconoces este intento, no compartas este código y cambia tu contraseña.");
                if (templateId > 0) {
                    var mime = sender.createMimeMessage();
                    var helper = new MimeMessageHelper(mime, "UTF-8");
                    helper.setFrom(remitente, "GPago");
                    helper.setTo(normalizado);
                    helper.setSubject(mensaje.getSubject());
                    helper.setText(mensaje.getText());
                    mime.setHeader("X-MJ-TemplateID", Long.toString(templateId));
                    mime.setHeader("X-MJ-TemplateLanguage", "true");
                    mime.setHeader("X-MJ-TemplateErrorDeliver", "0");
                    mime.setHeader("X-Mailjet-TrackOpen", "0");
                    mime.setHeader("X-Mailjet-TrackClick", "0");
                    mime.setHeader("X-MJ-Vars", mapper.writeValueAsString(Map.of(
                        "codigoOtp", codigoOtp, "minutos", minutos,
                        "ttlSeconds", ttlSeconds, "plataforma", plataforma)));
                    sender.send(mime);
                } else {
                    sender.send(mensaje);
                }
                log.info("Código OTP enviado por correo para inicio en plataforma={}", plataforma);
                if (buzonLocalPruebas) {
                    ultimoCodigoPorCorreo.put(normalizado, codigoOtp);
                }
                return;
            } catch (MailException | MessagingException | java.io.IOException ex) {
                log.error("Fallo al enviar OTP por correo; tipo={}", ex.getClass().getSimpleName());
                throw new OtpException(503, "SERVICIO_CORREO_NO_DISPONIBLE",
                    "No fue posible entregar el código de verificación por correo; intenta más tarde");
            }
        }
        if (buzonLocalPruebas) {
            ultimoCodigoPorCorreo.put(normalizado, codigoOtp);
            log.info("Código OTP registrado en buzón local de pruebas para plataforma={}", plataforma);
            return;
        }
        log.warn("Envío de OTP rechazado: servidor SMTP no configurado");
        throw new OtpException(503, "SERVICIO_CORREO_NO_DISPONIBLE",
            "El servicio de correo para envío de OTP no está configurado");
    }

    /** Reutiliza la misma infraestructura de correo transaccional que el OTP de inicio de
     * sesión (Mailjet si hay plantilla, SMTP simple si no, buzón local de pruebas si está
     * habilitado). El token NUNCA se registra en logs; solo se envía al titular. */
    public void enviarRestablecimiento(String correo, String token, long ttlMinutes) {
        String normalizado = correo.toLowerCase(Locale.ROOT);
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (!mailHost.isEmpty() && sender != null) {
            try {
                SimpleMailMessage mensaje = new SimpleMailMessage();
                if (remitente != null && !remitente.isBlank()) mensaje.setFrom(remitente);
                mensaje.setTo(normalizado);
                mensaje.setSubject("GPago · Restablecimiento de contraseña");
                mensaje.setText("Se solicitó un restablecimiento de tu contraseña en GPago.\n\n"
                    + "Tu código de restablecimiento de un solo uso es: " + token
                    + "\n\nVálido durante " + ttlMinutes + " minutos."
                    + "\nSi no solicitaste este cambio, ignora este mensaje: tu contraseña actual sigue vigente.");
                sender.send(mensaje);
                log.info("Correo de restablecimiento de contraseña enviado");
                if (buzonLocalPruebas) ultimoCodigoPorCorreo.put("reset:" + normalizado, token);
                return;
            } catch (MailException ex) {
                log.error("Fallo al enviar correo de restablecimiento; tipo={}", ex.getClass().getSimpleName());
                throw new OtpException(503, "SERVICIO_CORREO_NO_DISPONIBLE",
                    "No fue posible entregar el correo de restablecimiento; intenta más tarde");
            }
        }
        if (buzonLocalPruebas) {
            ultimoCodigoPorCorreo.put("reset:" + normalizado, token);
            log.info("Token de restablecimiento registrado en buzón local de pruebas");
            return;
        }
        log.warn("Envío de restablecimiento rechazado: servidor SMTP no configurado");
        throw new OtpException(503, "SERVICIO_CORREO_NO_DISPONIBLE",
            "El servicio de correo para restablecimiento no está configurado");
    }

    public String obtenerUltimoCodigoParaPruebas(String correo) {
        if (!buzonLocalPruebas || correo == null) {
            return null;
        }
        return ultimoCodigoPorCorreo.get(correo.trim().toLowerCase(Locale.ROOT));
    }

    public void limpiarBuzonPruebas() {
        ultimoCodigoPorCorreo.clear();
    }
}
