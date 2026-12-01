package com.proyecto.servicios.service;

import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository.Ticket;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

@Service
public class TicketCorreoService {
    private final ObjectProvider<JavaMailSender> proveedor;
    private final String host,remitente;
    public TicketCorreoService(ObjectProvider<JavaMailSender> proveedor,@Value("${spring.mail.host:}") String host,
        @Value("${gpago.mail.from:${spring.mail.username:}}") String remitente) {
        this.proveedor=proveedor;this.host=host;this.remitente=remitente;
    }
    public boolean configurado() {return !host.isBlank() && !remitente.isBlank() && proveedor.getIfAvailable()!=null;}
    public static String texto(Ticket t) {
        return "GPago · Comprobante de pago confirmado\nFolio: "+t.id()+"\nFecha registrada: "+t.fecha()
            +"\nServicio: "+seguro(t.servicio())+"\nProducto: "+seguro(t.producto())+"\nImporte: $"+t.monto().toPlainString()+" MXN"
            +"\nUPC: "+seguro(t.upc())+"\nReferencia: "+seguro(t.referencia())
            +(t.folioProveedor()==null?"":"\nFolio del proveedor: "+t.folioProveedor())
            +(t.leyenda()==null || t.leyenda().isBlank()?"":"\nInformación del producto: "+t.leyenda())
            +"\n\nConserva este comprobante. Revisa que los datos de tu pago sean correctos.";
    }
    public static String html(Ticket t) {
        return "<!doctype html><html lang='es'><body style='margin:0;background:#f1f7f3;color:#102c24;font-family:Arial,sans-serif'>"
            +"<main style='max-width:560px;margin:24px auto;padding:28px;background:white;border-radius:16px'>"
            +"<h1 style='color:#086b4b'>GPago</h1><h2>Tu pago fue confirmado</h2>"
            +"<p>Este es tu comprobante de pago.</p><div style='white-space:pre-wrap;line-height:1.7'>"
            +HtmlUtils.htmlEscape(texto(t))+"</div></main></body></html>";
    }
    private static String seguro(String valor) {return valor==null?"No disponible":valor;}
    public void enviar(Ticket t) throws jakarta.mail.MessagingException {
        var sender=proveedor.getIfAvailable();if(sender==null || !configurado())throw new IllegalStateException("Correo no configurado");
        var mensaje=sender.createMimeMessage();var helper=new MimeMessageHelper(mensaje,"UTF-8");
        helper.setFrom(remitente);helper.setTo(t.correo());helper.setSubject("GPago · Comprobante de pago "+t.id());
        helper.setText(texto(t),html(t));
        mensaje.setHeader("X-Mailjet-TrackOpen","0");mensaje.setHeader("X-Mailjet-TrackClick","0");
        sender.send(mensaje);
    }
}
