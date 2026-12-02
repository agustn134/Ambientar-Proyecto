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
    /** Mismo diseño de ticket que se muestra dentro de la app: tarjeta blanca sobre fondo azul,
     * dos columnas de campos y el mismo texto de advertencia de vista ilustrativa. */
    public static String html(Ticket t) {
        String servicio=esc(seguro(t.servicio())),producto=esc(seguro(t.producto())),
            upc=esc(seguro(t.upc())),referencia=esc(seguro(t.referencia())),
            folio=esc(t.folioProveedor()==null?"No disponible":t.folioProveedor()),
            leyenda=esc(t.leyenda()==null||t.leyenda().isBlank()?"No disponible":t.leyenda()),
            fecha=esc(String.valueOf(t.fecha())),monto=esc(t.monto().toPlainString());
        return "<!doctype html><html lang='es'><body style='margin:0;padding:24px;background:#0b4f8a;"
            +"font-family:Arial,Helvetica,sans-serif;color:#0f2a3d'>"
            +"<main style='max-width:480px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px 24px;'>"
            +"<div style='font-size:22px;font-weight:bold;color:#0b4f8a'>GPago</div>"
            +"<div style='color:#6b7a85;font-size:13px;margin-top:2px'>Cada detalle, en su lugar.</div>"
            +"<div style='margin:18px 0 6px;font-size:15px;font-weight:bold;color:#0f2a3d'>Comprobante de pago · $"+monto+" MXN</div>"
            +"<hr style='border:none;border-top:2px dotted #c7d2da;margin:14px 0'/>"
            +"<table role='presentation' width='100%' cellpadding='0' cellspacing='0'><tr>"
            +"<td style='vertical-align:top;width:50%;padding-right:10px;font-size:13px;line-height:1.9'>"
            +"<div style='color:#8792a0'>Tu servicio</div><div style='font-weight:bold'>"+servicio+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>Seguimiento</div><div style='font-weight:bold'>"+fecha+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>Referencia interna</div><div style='font-weight:bold'>"+referencia+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>Información</div><div>"+folio+"</div>"
            +"</td>"
            +"<td style='vertical-align:top;width:50%;padding-left:10px;font-size:13px;line-height:1.9;border-left:1px dotted #c7d2da'>"
            +"<div style='color:#8792a0'>Producto elegido</div><div style='font-weight:bold'>"+producto+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>Folio de operación</div><div style='font-weight:bold'>"+esc(String.valueOf(t.id()))+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>UPC</div><div style='font-weight:bold'>"+upc+"</div>"
            +"<div style='color:#8792a0;margin-top:10px'>Leyenda del producto</div><div>"+leyenda+"</div>"
            +"</td></tr></table>"
            +"<hr style='border:none;border-top:2px dotted #c7d2da;margin:16px 0 10px'/>"
            +"<div style='font-size:11px;color:#8792a0;text-align:center'>Vista ilustrativa. No acredita un pago.</div>"
            +"</main></body></html>";
    }
    private static String esc(String valor){return HtmlUtils.htmlEscape(valor);}
    private static String seguro(String valor) {return valor==null?"No disponible":valor;}
    public void enviar(Ticket t) throws jakarta.mail.MessagingException { enviar(t,false); }
    public void enviarSimulado(Ticket t) throws jakarta.mail.MessagingException { enviar(t,true); }
    private void enviar(Ticket t,boolean simulado) throws jakarta.mail.MessagingException {
        var sender=proveedor.getIfAvailable();if(sender==null || !configurado())throw new IllegalStateException("Correo no configurado");
        var mensaje=sender.createMimeMessage();var helper=new MimeMessageHelper(mensaje,true,"UTF-8");
        helper.setFrom(remitente);helper.setTo(t.correo());helper.setSubject((simulado ? "GPago · Ticket de simulación " : "GPago · Comprobante de pago ")+t.id());
        helper.setText(simulado ? "OPERACIÓN SIMULADA — NO ACREDITA UN PAGO REAL\n"+texto(t).replace("Comprobante de pago confirmado","Ticket de simulación") : texto(t),
            simulado ? html(t).replace("Comprobante de pago", "Ticket de simulación").replace("Vista ilustrativa. No acredita un pago.", "Operación simulada — no acredita un pago real.") : html(t));
        mensaje.setHeader("X-Mailjet-TrackOpen","0");mensaje.setHeader("X-Mailjet-TrackClick","0");
        sender.send(mensaje);
    }
}
