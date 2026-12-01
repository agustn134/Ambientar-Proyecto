package com.proyecto.servicios.entity.usuario;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.proyecto.servicios.entity.cliente.Cliente;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name="usuarios")
@Getter
@Setter
public class Usuario {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch=FetchType.LAZY)
    @JoinColumn(name="cliente_id", nullable=false, unique=true)
    @JsonIgnore
    private Cliente cliente;

    @Column(nullable=false, unique=true, length=100)
    private String correo;

    @Column(name="password_hash", nullable=false, length=60)
    @JsonIgnore
    private String passwordHash;

    @Column(nullable=false)
    private boolean activo=true;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false,length=10)
    private RolUsuario rol=RolUsuario.CLIENTE;

    @Column(name="intentos_fallidos", nullable=false)
    private int intentosFallidos=0;

    /** Permiso explícito y exclusivo para registrar abonos administrativos de demostración.
     * Nunca se concede por un endpoint público; lo asigna el servidor (ver
     * docs/FONDEO_DEMOSTRACION.md). Se revalida en cada petición, no solo en el token. */
    @Column(name="permiso_fondeo_demo", nullable=false)
    private boolean permisoFondeoDemo=false;

    /** Permisos administrativos independientes del rol EJECUTIVO: cada uno se concede por
     * separado y se revalida en cada peticion (nunca por un endpoint publico ni por el
     * token por si solo). Ver docs/GESTION_CLIENTES_USUARIOS.md para el procedimiento de
     * asignacion controlada. */
    @Column(name="permiso_edicion_clientes", nullable=false)
    private boolean permisoEdicionClientes=false;

    @Column(name="permiso_historial_ajeno", nullable=false)
    private boolean permisoHistorialAjeno=false;

    @Column(name="permiso_restablecimiento", nullable=false)
    private boolean permisoRestablecimiento=false;

    @Column(name="permiso_gestion_roles", nullable=false)
    private boolean permisoGestionRoles=false;
    @Column(name="permiso_consulta_clientes", nullable=false)
    private boolean permisoConsultaClientes=false;

    @Column(name="version_token", nullable=false)
    @JsonIgnore
    private long versionToken=0;

    @Column(name="fecha_creacion", nullable=false, updatable=false)
    private LocalDateTime fechaCreacion;

    @Column(name="fecha_actualizacion", nullable=false)
    private LocalDateTime fechaActualizacion;

    @PrePersist
    void crear() {
        fechaCreacion=LocalDateTime.now();
        fechaActualizacion=fechaCreacion;
    }

    @PreUpdate
    void actualizar() { fechaActualizacion=LocalDateTime.now(); }
}
