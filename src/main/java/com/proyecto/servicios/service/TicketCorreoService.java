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
    private static final java.time.format.DateTimeFormatter FECHA_TICKET=java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy, HH:mm:ss");
    private static final String TINTA="#14213D",SUAVE="#5B6B82",MARCA="#005BE2",LINEA="#DCE6F7";
    /** Una fila etiqueta/valor del recuadro de datos. Solo tablas y estilos en línea: Gmail y Outlook
     * ignoran etiquetas como main y casi todo el CSS externo, y por eso el diseño anterior se perdía. */
    private static String fila(String etiqueta,String valor,boolean negrita,boolean mono) {
        return "<tr><td style='padding:11px 0;border-bottom:1px solid "+LINEA+";font-size:14px;color:"+SUAVE+";vertical-align:top'>"+etiqueta+"</td>"
            +"<td align='right' style='padding:11px 0 11px 12px;border-bottom:1px solid "+LINEA+";font-size:"+(mono?"12":"14")+"px;color:"+TINTA
            +";vertical-align:top;word-break:break-all;"+(negrita?"font-weight:bold;":"")+(mono?"font-family:Consolas,Menlo,monospace;":"")+"'>"+valor+"</td></tr>";
    }
    /** Mismo diseño del comprobante dentro de la app: tarjeta con borde punteado, icono de pago, estado,
     * importe grande y recuadro azul claro con los datos y la leyenda del producto. */
    public static String html(Ticket t) {
        String servicio=esc(seguro(t.servicio())),producto=esc(seguro(t.producto())),
            upc=esc(seguro(t.upc())),referencia=esc(seguro(t.referencia())),
            leyenda=esc(t.leyenda()==null||t.leyenda().isBlank()?"No disponible":t.leyenda()),
            fecha=esc(t.fecha()==null?"No disponible":t.fecha().format(FECHA_TICKET)),monto=esc(t.monto().toPlainString()),
            id=esc(String.valueOf(t.id()));
        String proveedor=t.folioProveedor()==null||t.folioProveedor().isBlank()?"":fila("Folio del proveedor",esc(t.folioProveedor()),false,true);
        return "<!doctype html><html lang='es'><head><meta charset='UTF-8'/>"
            +"<meta name='viewport' content='width=device-width,initial-scale=1'/>"
            +"<meta name='color-scheme' content='light only'/><meta name='supported-color-schemes' content='light'/></head>"
            +"<body style='margin:0;padding:0;background-color:#EEF3FB;font-family:Arial,Helvetica,sans-serif;color:"+TINTA+"'>"
            +"<table role='presentation' width='100%' cellpadding='0' cellspacing='0' bgcolor='#EEF3FB' style='background-color:#EEF3FB'><tr><td align='center' style='padding:24px 12px'>"
            +"<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='max-width:520px'>"
            // encabezado de marca
            +"<tr><td style='padding:0 4px 14px;font-size:22px;font-weight:bold;color:"+MARCA+"'>GPago"
            +"<span style='font-size:12px;font-weight:normal;color:"+SUAVE+"'> &nbsp;Cada detalle, en su lugar.</span></td></tr>"
            // tarjeta
            +"<tr><td bgcolor='#FFFFFF' style='background-color:#FFFFFF;border:2px dashed #B9C6DA;border-radius:22px;padding:28px 22px'>"
            +"<table role='presentation' width='100%' cellpadding='0' cellspacing='0'>"
            +"<tr><td align='center'><table role='presentation' cellpadding='0' cellspacing='0'><tr>"
            +"<td align='center' width='60' height='60' bgcolor='#E3F6E8' style='background-color:#E3F6E8;border-radius:30px;font-size:32px;line-height:60px;color:#1B6B3A;font-weight:bold'>&#10003;</td>"
            +"</tr></table></td></tr>"
            +"<tr><td align='center' style='padding:14px 0 8px;font-size:24px;font-weight:bold;color:"+TINTA+"'>Comprobante de pago</td></tr>"
            +"<tr><td align='center' style='padding-bottom:12px'><span style='display:inline-block;background-color:#D7F5E0;color:#1B6B3A;border-radius:999px;padding:6px 16px;font-size:13px;font-weight:bold'>&#10003; Pagada</span></td></tr>"
            +"<tr><td align='center' style='padding-bottom:18px;font-size:34px;font-weight:bold;color:"+TINTA+"'>$"+monto+" MXN</td></tr>"
            // recuadro de datos
            +"<tr><td bgcolor='#EEF3FF' style='background-color:#EEF3FF;border:1px solid "+LINEA+";border-radius:14px;padding:6px 16px 16px'>"
            +"<table role='presentation' width='100%' cellpadding='0' cellspacing='0'>"
            +fila("Folio interno",id,false,true)
            +fila("Fecha de captura",fecha,false,false)
            +fila("Servicio",servicio,true,false)
            +fila("Producto",producto,true,false)
            +fila("Importe","$"+monto+" MXN",false,false)
            +fila("Estado","Pagada",false,false)
            +fila("Referencia",referencia,false,true)
            +proveedor
            +fila("Referencia interna (UPC)",upc,false,true)
            +"<tr><td colspan='2' style='padding-top:14px;font-size:12px;color:"+SUAVE+"'>Leyenda del producto</td></tr>"
            +"<tr><td colspan='2' style='padding-top:4px;font-size:13px;line-height:1.55;color:"+TINTA+"'>"+leyenda+"</td></tr>"
            +"</table></td></tr>"
            +"<tr><td align='center' style='padding-top:16px;font-size:11px;color:"+SUAVE+"'>Vista ilustrativa. No acredita un pago.</td></tr>"
            +"</table></td></tr></table></td></tr></table></body></html>";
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
