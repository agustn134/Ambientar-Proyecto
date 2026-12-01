package com.proyecto.servicios.service.gestion;

import com.proyecto.servicios.entity.usuario.Usuario;
import com.proyecto.servicios.exception.GestionException;
import com.proyecto.servicios.exception.RecursoNoEncontradoException;
import com.proyecto.servicios.model.gestion.CompletarRestablecimientoRequest;
import com.proyecto.servicios.repositorys.gestion.RestablecimientoPasswordRepository;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import com.proyecto.servicios.security.VentanaDeslizanteRateLimiter;
import com.proyecto.servicios.service.OtpCorreoService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Locale;

/**
 * Restablecimiento de contraseña: un ejecutivo autorizado (permiso RESTABLECIMIENTO) o
 * el propio titular puede *iniciar* el proceso; solo el titular, en el correo que ya
 * tiene registrado (canal ya verificado al registrarse), puede completarlo. El ejecutivo
 * nunca llega a conocer el token ni la contraseña nueva. El token es aleatorio, de un
 * solo uso, con expiración, y solo se persiste su hash SHA-256.
 */
@Service
@RequiredArgsConstructor
public class RestablecimientoPasswordService {
    private static final long TTL_MINUTOS = 30;
    private static final SecureRandom ALEATORIO = new SecureRandom();
    private final VentanaDeslizanteRateLimiter limitePorEjecutivo =
            new VentanaDeslizanteRateLimiter(5, Duration.ofMinutes(1));
    private final VentanaDeslizanteRateLimiter limitePorCorreo =
            new VentanaDeslizanteRateLimiter(3, Duration.ofMinutes(5));

    private final UsuarioRepository usuarios;
    private final RestablecimientoPasswordRepository tokens;
    private final PermisoAdministrativoService permisos;
    private final AuditoriaService auditoria;
    private final OtpCorreoService correo;
    private final PasswordEncoder passwordEncoder;
    private final com.proyecto.servicios.repositorys.usuario.UsuarioSesionActivaRepository sesiones;
    @PersistenceContext(unitName = "sfDatasource") private EntityManager entityManager;

    public void iniciarPorEjecutivo(long usuarioObjetivoId, long actorId) {
        permisos.exigir(actorId, PermisoAdministrativoService.Permiso.RESTABLECIMIENTO);
        if (!limitePorEjecutivo.permitir(actorId)) {
            throw new GestionException(429, "LIMITE_SOLICITUDES_RESTABLECIMIENTO");
        }
        var usuario = usuarios.findById(usuarioObjetivoId).orElseThrow(RecursoNoEncontradoException::new);
        emitirYEnviar(usuario, actorId);
        auditoria.registrar(actorId, "INICIAR_RESTABLECIMIENTO", "USUARIO", usuarioObjetivoId, AuditoriaService.Resultado.EXITO);
    }

    /** Ruta pública: nunca revela si el correo existe o no (misma respuesta siempre). */
    public void solicitarPublico(String correoSolicitado) {
        String normalizado = correoSolicitado.trim().toLowerCase(Locale.ROOT);
        if (!limitePorCorreo.permitir(normalizado)) {
            return; // Silencioso: evita enumeración y confirma el límite sin distinguir motivo.
        }
        usuarios.findByCorreo(normalizado)
                .filter(Usuario::isActivo)
                .ifPresent(u -> emitirYEnviar(u, null));
    }

    private void emitirYEnviar(Usuario usuario, Long solicitadoPorUsuarioId) {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        String tokenCrudo = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.emitir(usuario.getId(), hash(tokenCrudo), solicitadoPorUsuarioId, LocalDateTime.now().plusMinutes(TTL_MINUTOS))
            .ifPresent(destino -> correo.enviarRestablecimiento(destino, tokenCrudo, TTL_MINUTOS));
    }

    @Transactional(value="sfTransactionManager", noRollbackFor=GestionException.class)
    public void completarPublico(CompletarRestablecimientoRequest r) {
        String hash = hash(r.token());
        long usuarioId=tokens.usuarioPorHash(hash).orElseThrow(() -> new GestionException(400,"TOKEN_INVALIDO"));
        var usuario = usuarios.buscarParaModificar(usuarioId).orElseThrow(RecursoNoEncontradoException::new);
        entityManager.refresh(usuario, LockModeType.PESSIMISTIC_WRITE);
        var registro = tokens.buscarPorHashParaUsar(hash).orElseThrow(() -> new GestionException(400, "TOKEN_INVALIDO"));
        if (registro.usadoEn() != null) throw new GestionException(409, "TOKEN_YA_UTILIZADO");
        if (registro.intentos() >= RestablecimientoPasswordRepository.maxIntentos()) {
            throw new GestionException(429, "LIMITE_INTENTOS_RESTABLECIMIENTO");
        }
        tokens.incrementarIntentos(registro.id());
        if (registro.expiraEn().isBefore(LocalDateTime.now())) throw new GestionException(410, "TOKEN_EXPIRADO");

        if (!usuario.isActivo() || !"ACTIVO".equals(usuario.getCliente().getEstatus()))
            throw new GestionException(400,"TOKEN_INVALIDO");
        usuario.setPasswordHash(passwordEncoder.encode(r.passwordNueva()));
        usuario.setVersionToken(usuario.getVersionToken() + 1);
        usuario.setIntentosFallidos(0);
        usuarios.saveAndFlush(usuario);
        sesiones.buscarPorUsuarioIdParaModificar(usuario.getId()).ifPresent(s -> {s.setActiva(false);sesiones.save(s);});
        tokens.invalidarPendientes(usuario.getId());
        auditoria.registrar(usuario.getId(), "COMPLETAR_RESTABLECIMIENTO", "USUARIO", usuario.getId(), AuditoriaService.Resultado.EXITO);
    }

    private static String hash(String valor) {
        try {
            var digest = MessageDigest.getInstance("SHA-256").digest(valor.getBytes(StandardCharsets.UTF_8));
            var sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
