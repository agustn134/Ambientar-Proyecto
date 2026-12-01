package com.proyecto.servicios.service.gestion;

import com.proyecto.servicios.entity.usuario.RolUsuario;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Revalidación en vivo de permisos administrativos independientes del rol EJECUTIVO.
 * El rol EJECUTIVO por sí solo nunca otorga estas potestades: cada una se concede por
 * separado (ver docs/GESTION_CLIENTES_USUARIOS.md) y se vuelve a comprobar contra la
 * base de datos en cada petición, nunca solo contra lo que diga el token JWT. Mismo
 * patrón de dos capas que permiso_fondeo_demo (ruta con hasRole("EJECUTIVO") +
 * revalidación aquí).
 */
@Service
@RequiredArgsConstructor
public class PermisoAdministrativoService {
    private final UsuarioRepository usuarios;

    public enum Permiso { CONSULTA_CLIENTES, EDICION_CLIENTES, HISTORIAL_AJENO, RESTABLECIMIENTO, GESTION_ROLES, FONDEO_DEMO }

    @Transactional(value = "sfTransactionManager", readOnly = true)
    public boolean tiene(long usuarioId, Permiso permiso) {
        return switch (permiso) {
            case CONSULTA_CLIENTES -> usuarios.findById(usuarioId).filter(u -> u.isActivo()
                && u.getRol()==RolUsuario.EJECUTIVO && u.isPermisoConsultaClientes()
                && "ACTIVO".equals(u.getCliente().getEstatus())).isPresent();
            case EDICION_CLIENTES -> usuarios.existsByIdAndActivoTrueAndRolAndPermisoEdicionClientesTrueAndClienteEstatus(
                    usuarioId, RolUsuario.EJECUTIVO, "ACTIVO");
            case HISTORIAL_AJENO -> usuarios.existsByIdAndActivoTrueAndRolAndPermisoHistorialAjenoTrueAndClienteEstatus(
                    usuarioId, RolUsuario.EJECUTIVO, "ACTIVO");
            case RESTABLECIMIENTO -> usuarios.existsByIdAndActivoTrueAndRolAndPermisoRestablecimientoTrueAndClienteEstatus(
                    usuarioId, RolUsuario.EJECUTIVO, "ACTIVO");
            case GESTION_ROLES -> usuarios.existsByIdAndActivoTrueAndRolAndPermisoGestionRolesTrueAndClienteEstatus(
                    usuarioId, RolUsuario.EJECUTIVO, "ACTIVO");
            case FONDEO_DEMO -> usuarios.existsByIdAndActivoTrueAndRolAndPermisoFondeoDemoTrueAndClienteEstatus(
                    usuarioId, RolUsuario.EJECUTIVO, "ACTIVO");
        };
    }

    public void exigir(long usuarioId, Permiso permiso) {
        if (!tiene(usuarioId, permiso)) {
            throw new AccessDeniedException("Permiso administrativo no concedido");
        }
    }
}
