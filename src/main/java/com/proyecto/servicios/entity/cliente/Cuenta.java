package com.proyecto.servicios.entity.cliente;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "cuentas")
public class Cuenta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "numero_cuenta", nullable = false, unique = true, length = 20)
    private String numeroCuenta;

    // Las actualizaciones financieras se hacen con bloqueo JDBC. Un merge JPA de estatus no restaura un saldo viejo.
    @Column(name = "saldo", nullable = false, updatable = false)
    private BigDecimal saldo;
    // Solo el libro financiero puede establecer esta marca; nunca un merge del expediente.
    @Column(name="saldo_demostracion", nullable=false, insertable=false, updatable=false)
    private boolean saldoDemostracion;

    @Column(name = "estatus", nullable = false, length = 20)
    private String estatus;

    @Column(name = "fecha_creacion", nullable = false)
    private LocalDateTime fechaCreacion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;
}
