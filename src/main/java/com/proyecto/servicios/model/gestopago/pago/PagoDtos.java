package com.proyecto.servicios.model.gestopago.pago;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public final class PagoDtos {
    private PagoDtos() {}
    public enum Estado { RESERVED, PROCESSING, UNKNOWN, CAPTURED, FAILED }
    public record Solicitud(@NotNull @Positive Long cuentaId, @NotNull @Valid CrearPagoRequest pago) {
        @Override public String toString() { return "Solicitud[pago protegido]"; }
    }
    public record Pago(UUID id, long cuentaId, BigDecimal monto, Estado estado, boolean revisionManual, String codigoProveedor, String referenciaInternaUpc) {
        public Pago(UUID id, long cuentaId, BigDecimal monto, Estado estado, boolean revisionManual) {
            this(id, cuentaId, monto, estado, revisionManual, null, null);
        }
        public Pago(UUID id, long cuentaId, BigDecimal monto, Estado estado, boolean revisionManual, String codigoProveedor) {
            this(id, cuentaId, monto, estado, revisionManual, codigoProveedor, null);
        }
    }
    public record Saldo(long cuentaId, BigDecimal contabilizado, BigDecimal reservado, BigDecimal disponible) {}
    public record ComprobanteHistorial(
            UUID id,
            long cuentaId,
            int idServicio,
            String servicio,
            int idProducto,
            String producto,
            BigDecimal monto,
            Estado estado,
            String referenciaInternaUpc,
            String folioProveedorIdTx,
            LocalDateTime creadoEn,
            LocalDateTime capturadoEn,
            String referenciaEnmascarada,
            String tipoDocumento,
            String leyenda,
            boolean requiereRevisionManual,
            LocalDateTime actualizadoEn,
            String leyendaProducto,
            String codigoProveedor) {}
    /** Filtros de historial: cada valor de {@code estado} del API se traduce a estados persistidos. */
    public enum FiltroHistorial {
        CAPTURED("po.estado = 'CAPTURED'"),
        FAILED("po.estado = 'FAILED'"),
        UNKNOWN("po.estado = 'UNKNOWN'"),
        RESERVED("po.estado = 'RESERVED'"),
        PROCESSING("po.estado = 'PROCESSING'"),
        /** Aún sin resolver: reservada, en proceso o incierta. */
        PENDIENTE("po.estado IN ('RESERVED','PROCESSING','UNKNOWN')");
        private final String sql;
        FiltroHistorial(String sql) { this.sql = sql; }
        public String sql() { return sql; }
    }
}
