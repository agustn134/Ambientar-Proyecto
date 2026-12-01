package com.proyecto.servicios.service.fondeo;

import com.proyecto.servicios.entity.usuario.RolUsuario;
import com.proyecto.servicios.exception.FondeoDemoException;
import com.proyecto.servicios.model.fondeo.FondeoDemoDtos.*;
import com.proyecto.servicios.repositorys.fondeo.FondeoDemoRepository;
import com.proyecto.servicios.repositorys.fondeo.FondeoDemoRepository.Registro;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.Base64;

/**
 * Fondeo administrativo de demostración. Acredita exclusivamente {@code cuentas.saldo} (el
 * mismo saldo que el flujo de compra consulta y reserva). No representa un depósito bancario
 * verificado ni fondea llamadas reales a GestoPago: estas cantidades son ficticias para aula
 * y siempre se identifican con origen {@code DEMOSTRACION}.
 *
 * Autorización en dos capas: {@code SecurityConfig} exige el rol EJECUTIVO a nivel de ruta;
 * este servicio revalida, en cada petición y contra la base de datos (nunca solo el token),
 * el permiso explícito {@code permiso_fondeo_demo}. Ocultar el botón en la interfaz no
 * sustituye esta verificación.
 */
@Service
@Profile("!simulacion")
public class FondeoDemoService {
    private final FondeoDemoRepository repo;
    private final UsuarioRepository usuarios;
    private final boolean habilitado;
    private final BigDecimal montoMaximo;

    public FondeoDemoService(FondeoDemoRepository repo, UsuarioRepository usuarios,
            @Value("${fondeo.demo.habilitado:false}") boolean habilitado,
            @Value("${fondeo.demo.monto-maximo:500.00}") BigDecimal montoMaximo) {
        this.repo = repo;
        this.usuarios = usuarios;
        this.habilitado = habilitado;
        this.montoMaximo = montoMaximo;
    }

    public Abono registrar(long ejecutivoUsuarioId, String idempotencyKey, SolicitudAbono solicitud) {
        exigirHabilitado();
        exigirEjecutivoAutorizado(ejecutivoUsuarioId);
        if (idempotencyKey == null || !idempotencyKey.matches("[A-Za-z0-9_-]{1,100}"))
            throw new FondeoDemoException(400, "IDEMPOTENCIA_INVALIDA");
        validar(solicitud);
        String huella = huella(solicitud);
        var previo = repo.buscarPorClave(ejecutivoUsuarioId, idempotencyKey, huella);
        if (previo != null) return dto(previo);
        var registro = repo.registrar(ejecutivoUsuarioId, solicitud.cuentaId(), idempotencyKey, huella,
                solicitud.monto(), solicitud.motivo(), solicitud.referencia(), UUID.randomUUID());
        return dto(registro);
    }

    // La ruta ya exige hasRole("EJECUTIVO") en SecurityConfig; ver el folio de un abono no
    // requiere el permiso de fondeo (más estricto), solo el rol.
    public Abono consultarComoEjecutivo(long ejecutivoUsuarioId, UUID folio) {
        return dto(repo.consultar(folio, ejecutivoUsuarioId, true));
    }

    public AbonoCliente consultarPropio(long usuarioId, UUID folio) {
        var r = repo.consultar(folio, usuarioId, false);
        return dtoCliente(r);
    }

    public Reversion revertir(long ejecutivoUsuarioId, String idempotencyKey, SolicitudReversion solicitud) {
        exigirHabilitado();
        exigirEjecutivoAutorizado(ejecutivoUsuarioId);
        if (idempotencyKey == null || !idempotencyKey.matches("[A-Za-z0-9_-]{1,100}"))
            throw new FondeoDemoException(400, "IDEMPOTENCIA_INVALIDA");
        if (solicitud.motivo() == null || solicitud.motivo().isBlank()) throw new FondeoDemoException(400, "VALIDACION");
        String huella = huellaReversion(solicitud);
        var previo = repo.buscarReversionPorClave(ejecutivoUsuarioId, idempotencyKey, huella);
        if (previo != null) return dtoReversion(previo);
        var registro = repo.revertir(ejecutivoUsuarioId, solicitud.abonoFolio(), idempotencyKey, huella, solicitud.motivo(), UUID.randomUUID());
        return dtoReversion(registro);
    }

    private String huellaReversion(SolicitudReversion s) {
        String json = s.abonoFolio() + "|" + Base64.getEncoder().encodeToString(s.motivo().getBytes(StandardCharsets.UTF_8));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private Reversion dtoReversion(com.proyecto.servicios.repositorys.fondeo.FondeoDemoRepository.RegistroReversion r) {
        return new Reversion(r.folio(), r.abonoFolio(), r.cuentaId(), r.monto(), r.motivo(), r.creadoEn(), r.saldoDisponible(),
                "Reversión de abono de demostración — ajusta dinero ficticio de aula, no es un retiro bancario real");
    }

    public record PaginaAbonosCliente(List<AbonoCliente> contenido, int page, int size, long totalElementos, int totalPaginas) {}

    public PaginaAbonosCliente listarPropios(long usuarioId, int page, int size) {
        if (page < 0 || size < 1 || size > 50) throw new FondeoDemoException(400, "VALIDACION");
        var p = repo.listarPropios(usuarioId, page, size);
        int totalPaginas = (int) Math.ceil(p.total() / (double) size);
        return new PaginaAbonosCliente(p.contenido().stream().map(this::dtoCliente).toList(), page, size, p.total(), totalPaginas);
    }

    private void exigirHabilitado() {
        if (!habilitado) throw new FondeoDemoException(403, "FONDEO_DEMO_DESHABILITADO");
    }

    /** Relee el permiso en la base de datos: una sesión con rol EJECUTIVO pero sin el permiso
     * explícito, o revocado después de emitido el token, no puede fondear. */
    private void exigirEjecutivoAutorizado(long usuarioId) {
        if (!usuarios.existsByIdAndActivoTrueAndRolAndPermisoFondeoDemoTrueAndClienteEstatus(
                usuarioId, RolUsuario.EJECUTIVO, "ACTIVO")) {
            throw new AccessDeniedException("Acceso no disponible");
        }
    }

    private void validar(SolicitudAbono s) {
        if (s.monto().scale() > 2) throw new FondeoDemoException(400, "IMPORTE_INVALIDO");
        if (s.monto().compareTo(BigDecimal.ZERO) <= 0) throw new FondeoDemoException(400, "IMPORTE_INVALIDO");
        if (s.monto().compareTo(montoMaximo) > 0) throw new FondeoDemoException(422, "IMPORTE_EXCEDE_LIMITE");
        if (s.motivo() == null || s.motivo().isBlank()) throw new FondeoDemoException(400, "VALIDACION");
    }

    private String huella(SolicitudAbono s) {
        String json = s.cuentaId() + "|" + s.monto().stripTrailingZeros().toPlainString() + "|"
                + Base64.getEncoder().encodeToString(s.motivo().getBytes(StandardCharsets.UTF_8)) + "|"
                + Base64.getEncoder().encodeToString((s.referencia() == null ? "" : s.referencia()).getBytes(StandardCharsets.UTF_8));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private Abono dto(Registro r) {
        return new Abono(r.folio(), r.cuentaId(), r.monto(), r.motivo(), enmascarar(r.referencia()),
                r.origen(), r.creadoEn(), r.saldoDisponible(), LEYENDA);
    }

    private AbonoCliente dtoCliente(Registro r) {
        return new AbonoCliente(r.folio(), r.cuentaId(), r.monto(), r.motivo(), enmascarar(r.referencia()),
                r.origen(), r.creadoEn(), LEYENDA);
    }

    private static final String LEYENDA =
            "Abono de demostración — dinero ficticio de aula, no es un depósito bancario verificado";

    /** Solo los últimos 4 caracteres; referencias de 4 o menos se ocultan por completo. */
    static String enmascarar(String referencia) {
        if (referencia == null || referencia.isBlank()) return null;
        String r = referencia.trim();
        return r.length() <= 4 ? "••••" : "•".repeat(Math.min(r.length() - 4, 12)) + r.substring(r.length() - 4);
    }
}
