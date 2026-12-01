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
    private final boolean renderLocal;
    private final ObjectMapper mapper;
    private final Map<String, String> ultimoCodigoPorCorreo = new ConcurrentHashMap<>();

    public OtpCorreoService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${gpago.mail.from:${spring.mail.username:no-reply@gpago.local}}") String remitente,
            @Value("${auth.otp.buzon-local-pruebas:false}") boolean buzonLocalPruebas,
            @Value("${gpago.mail.template-id:0}") long templateId,
            @Value("${gpago.mail.render-local:true}") boolean renderLocal,
            ObjectMapper mapper) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailHost = mailHost == null ? "" : mailHost.trim();
        this.remitente = remitente;
        this.buzonLocalPruebas = buzonLocalPruebas;
        if (templateId < 0) throw new IllegalArgumentException("ID de plantilla inválido");
        this.templateId = templateId;
        this.renderLocal = renderLocal;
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
                if (renderLocal || templateId > 0) {
                    var mime = sender.createMimeMessage();
                    var helper = new MimeMessageHelper(mime, renderLocal, "UTF-8");
                    helper.setFrom(remitente, "GPago");
                    helper.setTo(normalizado);
                    helper.setSubject(mensaje.getSubject());
                    mime.setHeader("X-Mailjet-TrackOpen", "0");
                    mime.setHeader("X-Mailjet-TrackClick", "0");
                    if (renderLocal) {
                        helper.setText(mensaje.getText(), htmlOtp(codigoOtp, minutos, plataforma));
                        mime.setHeader("X-GPago-Message-Version", "otp-inline-v1");
                    } else {
                        helper.setText(mensaje.getText());
                        mime.setHeader("X-MJ-TemplateID", Long.toString(templateId));
                        mime.setHeader("X-MJ-TemplateLanguage", "true");
                        mime.setHeader("X-MJ-TemplateErrorDeliver", "0");
                        mime.setHeader("X-MJ-Vars", mapper.writeValueAsString(Map.of(
                            "codigoOtp", codigoOtp, "minutos", minutos,
                            "ttlSeconds", ttlSeconds, "plataforma", plataforma)));
                    }
                    sender.send(mime);
                } else {
                    sender.send(mensaje);
                }
                log.info("OTP entregado a SMTP render={} plataforma={}", renderLocal ? "inline-v1" : "mailjet-template", plataforma);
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

    /** HTML ya resuelto en el servidor. El proveedor recibe el código, nunca una expresión de plantilla. */
    static String htmlOtp(String codigo, long minutos, String plataforma) {
        String code = org.springframework.web.util.HtmlUtils.htmlEscape(codigo);
        String platform = org.springframework.web.util.HtmlUtils.htmlEscape(plataforma);
        return """
            <!doctype html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
            <body style="margin:0;padding:24px 12px;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#272f36">
            <table role="presentation" width="100%%" cellspacing="0" cellpadding="0"><tr><td align="center">
            <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff">
            <tr><td style="padding:16px 24px;background:#547f5c;color:#fff;font-weight:bold">GPago · Acceso seguro</td></tr>
            <tr><td align="center" style="padding:40px 24px">
            <h1 style="font-size:28px;margin:0 0 24px">GPago · Verifica tu acceso</h1>
            <p style="font-size:16px;line-height:1.6">Ingresa este código en GPago para confirmar tu inicio de sesión. Es personal y de un solo uso.</p>
            <p style="font-size:36px;letter-spacing:8px;font-weight:bold;padding:24px 8px;background:#f4f6f8;border-radius:12px">%s</p>
            <p style="font-size:14px;line-height:1.6">Válido durante %d minutos para iniciar sesión en %s.</p>
            <h2 style="font-size:24px;margin-top:32px">Protege tu cuenta</h2>
            <p style="line-height:1.6">Nunca compartas este código. Si no solicitaste iniciar sesión, ignora este correo.</p>
            </td></tr></table>
            <p style="max-width:600px;font-size:12px;line-height:1.5;color:#526078">Este correo se generó por una solicitud de acceso a GPago. Nunca te pediremos compartir tu código ni tu contraseña.</p>
            </td></tr></table></body></html>
            """.formatted(code, minutos, platform);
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
