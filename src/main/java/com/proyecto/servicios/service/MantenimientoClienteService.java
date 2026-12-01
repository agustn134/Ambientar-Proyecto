package com.proyecto.servicios.service;

import com.proyecto.servicios.entity.cliente.*;
import com.proyecto.servicios.entity.usuario.*;
import com.proyecto.servicios.exception.*;
import com.proyecto.servicios.model.cliente.*;
import com.proyecto.servicios.repositorys.cliente.*;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import com.proyecto.servicios.service.gestion.AuditoriaService;
import com.proyecto.servicios.service.gestion.PermisoAdministrativoService;
import jakarta.persistence.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional("sfTransactionManager")
public class MantenimientoClienteService {
    private final ClienteRepository clientes;
    private final CuentaRepository cuentas;
    private final UsuarioRepository usuarios;
    private final UsuarioSesionService sesiones;
    private final ValidacionDatosCliente validacion;
    private final ConsultaClienteService consultas;
    private final PermisoAdministrativoService permisos;
    private final AuditoriaService auditoria;
    private final com.proyecto.servicios.service.gestion.GestionControlService control;
    @PersistenceContext(unitName="sfDatasource") private EntityManager entityManager;

    private record Objetivo(Cliente cliente,Usuario usuario,boolean actuaSobreOtro) {}

    private Objetivo bloquearAutorizado(long id,long actorId) {
        control.bloquear();
        var sesion=sesiones.consultar(actorId);
        boolean actuaSobreOtro = sesion.rol()==RolUsuario.EJECUTIVO && sesion.clienteId()!=id;
        if (sesion.rol()!=RolUsuario.EJECUTIVO && sesion.clienteId()!=id) throw new RecursoNoEncontradoException();
        // Editar o desactivar el expediente de OTRO cliente es una acción administrativa:
        // el rol EJECUTIVO por sí solo no basta, se exige el permiso explícito y se
        // revalida contra la base de datos en cada petición (nunca solo el token).
        if (actuaSobreOtro) permisos.exigir(actorId, PermisoAdministrativoService.Permiso.EDICION_CLIENTES);
        // Mismo orden que login/provisión: usuario antes del cliente, sin resucitar estados obsoletos.
        var usuario=usuarios.buscarPorClienteParaModificar(id).orElse(null);
        if (usuario!=null) entityManager.refresh(usuario,LockModeType.PESSIMISTIC_WRITE);
        var cliente=clientes.buscarParaModificar(id).orElseThrow(RecursoNoEncontradoException::new);
        entityManager.refresh(cliente,LockModeType.PESSIMISTIC_WRITE);
        if (sesion.rol()!=RolUsuario.EJECUTIVO && !"ACTIVO".equals(cliente.getEstatus())) throw new RecursoNoEncontradoException();
        return new Objetivo(cliente,usuario,actuaSobreOtro);
    }

    public ConsultasResponse.DetalleCliente actualizar(long id,ActualizarClienteRequest r,long actorId) {
        var objetivo=bloquearAutorizado(id,actorId);
        var c=objetivo.cliente(); var usuario=objetivo.usuario();
        if (!c.getVersion().equals(r.version())) {
            if (objetivo.actuaSobreOtro()) auditoria.registrar(actorId,"ACTUALIZAR_CLIENTE","CLIENTE",id,AuditoriaService.Resultado.RECHAZADO);
            throw new GestionException(409,"CONFLICTO_VERSION");
        }
        var postal=validacion.validar(r.fechaNacimiento(),r.sexoId(),r.nacionalidadId(),r.estadoCivilId(),r.domicilio());
        if (clientes.existsByCorreoElectronicoIgnoreCaseAndIdNot(r.correoElectronico(),id)
                || (usuario==null?usuarios.existsByCorreo(r.correoElectronico()):usuarios.existsByCorreoAndIdNot(r.correoElectronico(),usuario.getId()))) {
            throw new RegistroClienteException("correoElectronico","Ya existe un cliente con este dato",409);
        }
        boolean cambiaCorreo=!r.correoElectronico().equals(c.getCorreoElectronico());
        // Cambiar el canal de recuperación exige verificación independiente. Este formulario
        // de expediente no puede transferir el acceso a otro correo.
        if (cambiaCorreo) throw new GestionException(422,"CAMBIO_CORREO_REQUIERE_VERIFICACION");
        // La dirección vive en otra entidad: también debe invalidar la versión leída,
        // aunque no cambie ningún campo escalar del cliente. El incremento es inmediato
        // para que el DTO devuelva una versión vigente antes de cerrar la transacción.
        entityManager.lock(c,LockModeType.PESSIMISTIC_FORCE_INCREMENT);
        c.setNombre(r.nombre());c.setSegundoNombre(r.segundoNombre());c.setApellidoPaterno(r.apellidoPaterno());c.setApellidoMaterno(r.apellidoMaterno());
        c.setFechaNacimiento(r.fechaNacimiento());c.setSexoId(r.sexoId().shortValue());c.setNacionalidadId(r.nacionalidadId().shortValue());c.setEstadoCivilId(r.estadoCivilId().shortValue());
        c.setCorreoElectronico(r.correoElectronico());c.setTelefonoMovil(r.telefonoMovil());c.setTelefonoAlternativo(r.telefonoAlternativo());
        c.setInformacionLaboral(InformacionLaboral.builder().ocupacion(r.informacionLaboral().ocupacion()).empresa(r.informacionLaboral().empresa()).ingresoMensual(r.informacionLaboral().ingresoMensual()).build());
        Domicilio domicilio=c.getDomicilio();
        if (domicilio==null) { domicilio=new Domicilio();domicilio.setCliente(c);c.setDomicilio(domicilio); }
        var d=r.domicilio();
        domicilio.setCalle(d.calle());domicilio.setNumeroExterior(d.numeroExterior());domicilio.setNumeroInterior(d.numeroInterior());
        domicilio.setColonia(postal.colonia());domicilio.setMunicipio(postal.municipio());domicilio.setEstado(postal.estado());
        domicilio.setCodigoPostal(d.codigoPostal());domicilio.setAsentamientoId(d.asentamientoId());domicilio.setPaisId(d.paisId().shortValue());
        clientes.saveAndFlush(c);
        if (objetivo.actuaSobreOtro()) auditoria.registrar(actorId,"ACTUALIZAR_CLIENTE","CLIENTE",id,AuditoriaService.Resultado.EXITO);
        return consultas.porId(id,actorId);
    }

    public void desactivar(long id,long actorId) {
        var objetivo=bloquearAutorizado(id,actorId);
        var c=objetivo.cliente();var usuario=objetivo.usuario();
        if (usuario!=null && usuario.isActivo() && usuario.getRol()==RolUsuario.EJECUTIVO && usuario.isPermisoGestionRoles())
            control.exigirOtroGestor(usuario.getId());
        boolean cambia=!"INACTIVO".equals(c.getEstatus()) || (usuario!=null && usuario.isActivo());
        c.setEstatus("INACTIVO");
        for (var cuenta:cuentas.findAllByClienteIdOrderByIdAsc(id)) cuenta.setEstatus("INACTIVA");
        if (usuario!=null) {
            usuario.setActivo(false);
            if (cambia) usuario.setVersionToken(usuario.getVersionToken()+1);
            control.revocarSesiones(usuario.getId());
        }
        clientes.flush();
        if (objetivo.actuaSobreOtro()) auditoria.registrar(actorId,"DESACTIVAR_CLIENTE","CLIENTE",id,AuditoriaService.Resultado.EXITO);
    }

    /** Reactivar es siempre una acción administrativa explícita: un cliente inactivo no
     * puede autenticarse (ver UsuarioSesionService), así que nunca llega aquí por sí
     * mismo. Exige el mismo permiso que editar/desactivar a otro, restaura el estatus del
     * cliente, sus cuentas y su usuario, y revoca las sesiones previas por seguridad. */
    public void reactivar(long id,long actorId) {
        control.bloquear();
        var sesion=sesiones.consultar(actorId);
        if (sesion.rol()!=RolUsuario.EJECUTIVO) throw new RecursoNoEncontradoException();
        permisos.exigir(actorId, PermisoAdministrativoService.Permiso.EDICION_CLIENTES);
        var usuario=usuarios.buscarPorClienteParaModificar(id).orElse(null);
        if (usuario!=null) entityManager.refresh(usuario,LockModeType.PESSIMISTIC_WRITE);
        var cliente=clientes.buscarParaModificar(id).orElseThrow(RecursoNoEncontradoException::new);
        entityManager.refresh(cliente,LockModeType.PESSIMISTIC_WRITE);
        cliente.setEstatus("ACTIVO");
        for (var cuenta:cuentas.findAllByClienteIdOrderByIdAsc(id)) cuenta.setEstatus("ACTIVA");
        if (usuario!=null) {
            usuario.setActivo(true);
            usuario.setVersionToken(usuario.getVersionToken()+1);
            control.revocarSesiones(usuario.getId());
        }
        clientes.flush();
        auditoria.registrar(actorId,"REACTIVAR_CLIENTE","CLIENTE",id,AuditoriaService.Resultado.EXITO);
    }
}
