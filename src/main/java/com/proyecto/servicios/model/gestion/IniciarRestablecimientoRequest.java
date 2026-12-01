package com.proyecto.servicios.model.gestion;

import jakarta.validation.constraints.*;

public record IniciarRestablecimientoRequest(
    @NotNull(message="El ID del usuario es obligatorio") @Positive(message="El ID debe ser mayor que cero") Long usuarioId
) {}
