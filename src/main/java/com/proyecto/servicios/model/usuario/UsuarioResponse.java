package com.proyecto.servicios.model.usuario;

import com.proyecto.servicios.entity.usuario.RolUsuario;
import java.time.LocalDateTime;

/** Vista pública del usuario; excluye credenciales, OTP y tokens. Los permisos mostrados
 * son solo los administrativos independientes del rol (edición de clientes, historial
 * ajeno, fondeo de demostración, restablecimiento, gestión de roles); nunca se exponen
 * password_hash, OTP ni version_token. */
public record UsuarioResponse(Long usuarioId,Long clienteId,String correo,boolean activo,
        RolUsuario rol,LocalDateTime fechaCreacion,LocalDateTime fechaActualizacion,
        boolean permisoEdicionClientes,boolean permisoHistorialAjeno,boolean permisoFondeoDemo,
        boolean permisoRestablecimiento,boolean permisoGestionRoles,boolean permisoConsultaClientes) {}
