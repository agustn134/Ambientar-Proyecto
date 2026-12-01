package com.proyecto.servicios.service.gestion;

import com.proyecto.servicios.entity.usuario.RolUsuario;
import com.proyecto.servicios.entity.usuario.Usuario;
import com.proyecto.servicios.exception.GestionException;
import com.proyecto.servicios.exception.RecursoNoEncontradoException;
import com.proyecto.servicios.model.gestion.AsignarRolPermisosRequest;
import com.proyecto.servicios.model.usuario.UsuarioResponse;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Asignación de rol y permisos administrativos. Requiere el permiso GESTION_ROLES
 * (nunca basta el rol EJECUTIVO por sí solo) y aplica tres salvaguardas obligatorias:
 * 1) ningún usuario puede modificar su propio rol o permisos (autopromoción);
 * 2) nunca se permite dejar el sistema sin ningún usuario activo con permiso de
 *    gestión de roles (el "último administrador" no se puede autodegradar ni ser
 *    degradado);
 * 3) todo cambio revoca las sesiones ya emitidas del usuario afectado (version_token),
 *    y queda registrado en auditoría con el resultado exacto.
 * La asignación inicial y controlada del primer usuario con GESTION_ROLES se hace por
 * un UPDATE directo en base de datos (ver docs/GESTION_CLIENTES_USUARIOS.md); no existe
 * ni existirá un endpoint público para auto-otorgarse este permiso.
 */
@Service
@RequiredArgsConstructor
public class GestionRolesService {
    private final UsuarioRepository usuarios;
    private final PermisoAdministrativoService permisos;
    private final AuditoriaService auditoria;
    private final GestionControlService control;
    @PersistenceContext(unitName="sfDatasource") private EntityManager entityManager;

    @Transactional("sfTransactionManager")
    public UsuarioResponse asignar(AsignarRolPermisosRequest r, long actorId) {
        control.bloquear();
        permisos.exigir(actorId, PermisoAdministrativoService.Permiso.GESTION_ROLES);
        if (r.rol()==RolUsuario.CLIENTE && (r.permisoEdicionClientes() || r.permisoHistorialAjeno()
                || r.permisoFondeoDemo() || r.permisoRestablecimiento() || r.permisoGestionRoles() || r.permisoConsultaClientes()))
            throw new GestionException(400,"PERMISOS_INCOMPATIBLES_CON_ROL");

        if (r.usuarioId() == actorId) {
            auditoria.registrar(actorId, "ASIGNAR_ROL_PERMISOS", "USUARIO", r.usuarioId(), AuditoriaService.Resultado.RECHAZADO);
            throw new GestionException(403, "AUTOPROMOCION_NO_PERMITIDA");
        }

        var usuario = usuarios.buscarParaModificar(r.usuarioId()).orElseThrow(RecursoNoEncontradoException::new);
        entityManager.refresh(usuario, LockModeType.PESSIMISTIC_WRITE);

        boolean teniaGestionRolesEfectivo = usuario.getRol() == RolUsuario.EJECUTIVO && usuario.isPermisoGestionRoles() && usuario.isActivo();
        boolean tendraGestionRolesEfectivo = r.rol() == RolUsuario.EJECUTIVO && r.permisoGestionRoles();
        if (teniaGestionRolesEfectivo && !tendraGestionRolesEfectivo) {
            control.exigirOtroGestor(usuario.getId());
        }

        boolean cambio = usuario.getRol() != r.rol()
                || usuario.isPermisoConsultaClientes() != r.permisoConsultaClientes()
                || usuario.isPermisoEdicionClientes() != r.permisoEdicionClientes()
                || usuario.isPermisoHistorialAjeno() != r.permisoHistorialAjeno()
                || usuario.isPermisoFondeoDemo() != r.permisoFondeoDemo()
                || usuario.isPermisoRestablecimiento() != r.permisoRestablecimiento()
                || usuario.isPermisoGestionRoles() != r.permisoGestionRoles();

        usuario.setRol(r.rol());
        usuario.setPermisoConsultaClientes(r.permisoConsultaClientes());
        usuario.setPermisoEdicionClientes(r.permisoEdicionClientes());
        usuario.setPermisoHistorialAjeno(r.permisoHistorialAjeno());
        usuario.setPermisoFondeoDemo(r.permisoFondeoDemo());
        usuario.setPermisoRestablecimiento(r.permisoRestablecimiento());
        usuario.setPermisoGestionRoles(r.permisoGestionRoles());
        if (cambio) {
            // Revoca de inmediato cualquier sesión/JWT ya emitido con el rol o los
            // permisos anteriores: la próxima validación de token fallará.
            usuario.setVersionToken(usuario.getVersionToken() + 1);
        }
        usuarios.saveAndFlush(usuario);
        if(cambio) control.revocarSesiones(usuario.getId());

        auditoria.registrar(actorId, "ASIGNAR_ROL_PERMISOS", "USUARIO", r.usuarioId(), AuditoriaService.Resultado.EXITO);

        return new UsuarioResponse(usuario.getId(), usuario.getCliente().getId(), usuario.getCorreo(), usuario.isActivo(),
                usuario.getRol(), usuario.getFechaCreacion(), usuario.getFechaActualizacion(),
                usuario.isPermisoEdicionClientes(), usuario.isPermisoHistorialAjeno(), usuario.isPermisoFondeoDemo(),
                usuario.isPermisoRestablecimiento(), usuario.isPermisoGestionRoles(), usuario.isPermisoConsultaClientes());
    }
}
