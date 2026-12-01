package com.proyecto.servicios.model.gestion;

import jakarta.validation.constraints.*;

public record ConsultarHistorialAjenoRequest(
    @NotNull(message="El ID del cliente es obligatorio") @Positive(message="El ID debe ser mayor que cero") Long clienteId,
    @Min(value=0,message="La página no puede ser negativa") int page,
    @Min(value=1,message="El tamaño debe ser mayor que cero") @Max(value=50,message="El tamaño máximo es 50") Integer size,
    String estado,
    String desde,
    String hasta
) {
    public ConsultarHistorialAjenoRequest { if (size==null) size=10; }
}
