package com.proyecto.servicios.model.fondeo;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/** DTOs del fondeo administrativo de demostración. Nunca se serializan entidades ni se acepta
 * saldo, rol o identificador de ejecutivo desde el cliente: el servidor los determina. */
public final class FondeoDemoDtos {
    private FondeoDemoDtos() {}

    public record SolicitudAbono(
        @NotNull(message="La cuenta es obligatoria") @Positive Long cuentaId,
        @NotNull(message="El importe es obligatorio")
        @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=MontoFondeoEstricto.class)
        @DecimalMin(value="0.01", message="El importe debe ser mayor a cero") BigDecimal monto,
        @NotBlank(message="El motivo es obligatorio")
        @Size(max=140, message="El motivo no puede exceder 140 caracteres") String motivo,
        @Size(max=60, message="La referencia no puede exceder 60 caracteres") String referencia
    ) {}

    /** Constancia del abono. `saldoDisponible` se recalcula en el servidor; nunca se acepta el
     * que calculó el navegador. */
    public record Abono(
        UUID folio, Long cuentaId, BigDecimal monto, String motivo, String referenciaEnmascarada,
        String origen, LocalDateTime creadoEnServidor, BigDecimal saldoDisponible, String leyenda
    ) {}

    /** Vista del cliente sobre su propio movimiento: sin datos del ejecutivo ni de otras cuentas. */
    public record AbonoCliente(
        UUID folio, Long cuentaId, BigDecimal monto, String motivo, String referenciaEnmascarada,
        String origen, LocalDateTime creadoEnServidor, String leyenda
    ) {}

    /** Reversión (cargo compensatorio) de un abono de demostración: nunca se sobreescribe
     * cuentas.saldo con un valor fijo, se descuenta exactamente el monto original del abono. */
    public record SolicitudReversion(
        @NotNull(message="El folio del abono es obligatorio") UUID abonoFolio,
        @NotBlank(message="El motivo es obligatorio")
        @Size(max=140, message="El motivo no puede exceder 140 caracteres") String motivo
    ) {}

    public record Reversion(
        UUID folio, UUID abonoFolio, Long cuentaId, BigDecimal monto, String motivo,
        LocalDateTime creadoEnServidor, BigDecimal saldoDisponible, String leyenda
    ) {}
}
