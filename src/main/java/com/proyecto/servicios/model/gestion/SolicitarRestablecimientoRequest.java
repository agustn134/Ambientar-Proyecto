package com.proyecto.servicios.model.gestion;

import jakarta.validation.constraints.*;

public record SolicitarRestablecimientoRequest(
    @NotBlank(message="El correo es obligatorio") @Email(message="El correo no tiene un formato válido")
    @Size(max=100,message="El correo no debe exceder 100 caracteres") String correo
) {}
