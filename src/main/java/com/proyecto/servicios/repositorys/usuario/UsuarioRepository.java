package com.proyecto.servicios.repositorys.usuario;

import com.proyecto.servicios.entity.usuario.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;

public interface UsuarioRepository extends JpaRepository<Usuario, Long>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<Usuario> {
    boolean existsByCorreo(String correo);
    Optional<Usuario> findByCorreo(String correo);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.correo = :correo")
    Optional<Usuario> buscarParaLogin(@Param("correo") String correo);

    boolean existsByIdAndActivoTrueAndVersionTokenAndClienteEstatus(Long id, long versionToken, String estatus);

    boolean existsByIdAndActivoTrueAndVersionTokenAndClienteEstatusAndRol(Long id, long versionToken, String estatus, com.proyecto.servicios.entity.usuario.RolUsuario rol);

    boolean existsByCorreoAndIdNot(String correo,Long id);
    /** Reautorización en vivo: rol EJECUTIVO y permiso de fondeo concedidos por el servidor,
     * cuenta y cliente activos. No depende de lo que diga el token. */
    boolean existsByIdAndActivoTrueAndRolAndPermisoFondeoDemoTrueAndClienteEstatus(
            Long id, com.proyecto.servicios.entity.usuario.RolUsuario rol, String clienteEstatus);
    boolean existsByIdAndActivoTrueAndRolAndPermisoEdicionClientesTrueAndClienteEstatus(
            Long id, com.proyecto.servicios.entity.usuario.RolUsuario rol, String clienteEstatus);
    boolean existsByIdAndActivoTrueAndRolAndPermisoHistorialAjenoTrueAndClienteEstatus(
            Long id, com.proyecto.servicios.entity.usuario.RolUsuario rol, String clienteEstatus);
    boolean existsByIdAndActivoTrueAndRolAndPermisoRestablecimientoTrueAndClienteEstatus(
            Long id, com.proyecto.servicios.entity.usuario.RolUsuario rol, String clienteEstatus);
    boolean existsByIdAndActivoTrueAndRolAndPermisoGestionRolesTrueAndClienteEstatus(
            Long id, com.proyecto.servicios.entity.usuario.RolUsuario rol, String clienteEstatus);
    /** Salvaguarda de "ultimo administrador": cuantos usuarios activos, distintos de id,
     * conservarian el permiso de gestion de roles tras una modificacion. */
    long countByActivoTrueAndPermisoGestionRolesTrueAndIdNot(Long id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.cliente.id=:clienteId")
    Optional<Usuario> buscarPorClienteParaModificar(@Param("clienteId") Long clienteId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id=:id")
    Optional<Usuario> buscarParaModificar(@Param("id") Long id);
}
