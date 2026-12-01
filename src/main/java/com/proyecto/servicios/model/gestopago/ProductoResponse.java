package com.proyecto.servicios.model.gestopago;
import java.math.BigDecimal;
import com.proyecto.servicios.config.GestoPagoContratoProperties;
import com.proyecto.servicios.config.GestoPagoContratoProperties.Destino;
import java.time.LocalDateTime;
public record ProductoResponse(
    Integer id,
    Integer idProducto,
    Integer idServicio,
    String servicio,
    String producto,
    Integer idCatTipoServicio,
    String tipoFront,
    Boolean hasDigitoVerificador,
    BigDecimal precio,
    Boolean showAyuda,
    String tipoReferencia,
    String legend,
    LocalDateTime fechaCreacion,
    LocalDateTime fechaActualizacion,
    Boolean activo, ReglasCompra reglasCompra) {
    public record ReglasCompra(boolean habilitado, String destino, boolean requiereReferencia,
            Integer referenciaMinima, Integer referenciaMaxima, BigDecimal montoMinimo,
            BigDecimal montoMaximo, BigDecimal montoFijo) {}

    public static ProductoResponse desde(com.proyecto.servicios.entity.gestopago.GestoPagoProducto p,
            GestoPagoContratoProperties configuracion) {
        var r = configuracion.getProductos().get(p.getIdProducto());
        boolean disponible = Boolean.TRUE.equals(p.getActivo()) && r != null && r.isHabilitado()
            && java.util.Objects.equals(r.getIdServicio(), p.getIdServicio())
            && r.getTipoFront() != null && java.util.Objects.equals(r.getTipoFront(), p.getTipoFront())
            && r.getIdCatTipoServicio() != null && java.util.Objects.equals(r.getIdCatTipoServicio(), p.getIdCatTipoServicio())
            && r.getDestino() != null && r.getMontoMinimo() != null && r.getMontoMaximo() != null
            && r.getMontoMinimo().signum() > 0 && r.getMontoMinimo().compareTo(r.getMontoMaximo()) <= 0;
        if (disponible) {
            boolean especial = p.getIdCatTipoServicio() == 10 || p.getIdCatTipoServicio() == 11;
            disponible = especial ? r.getDestino() == Destino.FIJO_ESPECIAL
                : ("1".equals(p.getTipoFront()) && (r.getDestino() == Destino.TELEFONO || r.getDestino() == Destino.REFERENCIA))
                || ("2".equals(p.getTipoFront()) && r.getDestino() == Destino.FIJO)
                || ("4".equals(p.getTipoFront()) && r.isIntegracionAprobada() && r.isRequiereReferencia() && r.getDestino() == Destino.REFERENCIA);
            disponible &= r.getMontoFijo() == null || (p.getPrecio() != null && p.getPrecio().compareTo(r.getMontoFijo()) == 0);
            disponible &= !r.isRequiereReferencia() || (r.getReferenciaMinima() != null && r.getReferenciaMaxima() != null
                && r.getReferenciaMinima() > 0 && r.getReferenciaMinima() <= r.getReferenciaMaxima() && r.getReferenciaMaxima() <= 100);
            disponible &= r.getDestino() != Destino.REFERENCIA || r.isRequiereReferencia();
        }
        var reglas = disponible ? new ReglasCompra(true, r.getDestino().name(), r.isRequiereReferencia(),
            r.getReferenciaMinima(), r.getReferenciaMaxima(), r.getMontoMinimo(), r.getMontoMaximo(), r.getMontoFijo())
            : new ReglasCompra(false, null, false, null, null, null, null, null);
        return new ProductoResponse(p.getId(),p.getIdProducto(),p.getIdServicio(),p.getServicio(),p.getProducto(),
            p.getIdCatTipoServicio(),p.getTipoFront(),p.getHasDigitoVerificador(),p.getPrecio(),p.getShowAyuda(),
            p.getTipoReferencia(),p.getLegend(),p.getFechaCreacion(),p.getFechaActualizacion(),p.getActivo(),reglas);
    }
    public static ProductoResponse desde(com.proyecto.servicios.entity.gestopago.GestoPagoProducto p) { return new ProductoResponse(p.getId(),p.getIdProducto(),p.getIdServicio(),p.getServicio(),p.getProducto(),p.getIdCatTipoServicio(),p.getTipoFront(),p.getHasDigitoVerificador(),p.getPrecio(),p.getShowAyuda(),p.getTipoReferencia(),p.getLegend(),p.getFechaCreacion(),p.getFechaActualizacion(),p.getActivo(), null); }
}
