package com.proyecto.servicios.model.gestion;

import com.proyecto.servicios.entity.usuario.RolUsuario;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/** Reemplazo explícito y completo del rol y los permisos administrativos de un usuario.
 * No admite parches parciales: el llamador siempre envía el estado deseado completo,
 * para que quede claro en la auditoría qué se concedió y qué se retiró. Los permisos no
 * declarados aquí (como permisoFondeoDemo) también se incluyen explícitamente: no hay
 * forma de "dejar como estaba" un campo sensible por omisión. */
public record AsignarRolPermisosRequest(
    @NotNull(message="El ID del usuario es obligatorio") @Positive(message="El ID debe ser mayor que cero") @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.LongEstricto.class) Long usuarioId,
    @NotNull(message="El rol es obligatorio") RolUsuario rol,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoEdicionClientes,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoHistorialAjeno,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoFondeoDemo,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoRestablecimiento,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoGestionRoles,
    @com.fasterxml.jackson.databind.annotation.JsonDeserialize(using=com.proyecto.servicios.validation.BooleanEstricto.class) @NotNull Boolean permisoConsultaClientes
) {}
