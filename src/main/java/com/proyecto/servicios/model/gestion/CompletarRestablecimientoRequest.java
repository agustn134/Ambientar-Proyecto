package com.proyecto.servicios.model.gestion;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.proyecto.servicios.model.usuario.PasswordEstricto;
import com.proyecto.servicios.validation.PasswordValida;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CompletarRestablecimientoRequest(
    @NotBlank(message="El token es obligatorio") @Size(max=128,message="Token inválido") String token,
    @JsonProperty(access=JsonProperty.Access.WRITE_ONLY) @JsonDeserialize(using=PasswordEstricto.class)
    @PasswordValida(message="La contraseña nueva debe contener al menos 8 caracteres, una mayúscula, una minúscula, un número y un carácter especial; no admite espacios ni más de 72 bytes UTF-8") String passwordNueva
) {
    @Override public String toString() { return "CompletarRestablecimientoRequest[datos protegidos]"; }
}
