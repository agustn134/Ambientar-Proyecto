package com.proyecto.servicios.controller.gestion;

import com.proyecto.servicios.model.gestion.CompletarRestablecimientoRequest;
import com.proyecto.servicios.model.gestion.IniciarRestablecimientoRequest;
import com.proyecto.servicios.model.gestion.SolicitarRestablecimientoRequest;
import com.proyecto.servicios.service.gestion.RestablecimientoPasswordService;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class RestablecimientoController {
    private final RestablecimientoPasswordService servicio;
    private final com.proyecto.servicios.security.VentanaDeslizanteRateLimiter limite =
        new com.proyecto.servicios.security.VentanaDeslizanteRateLimiter(20,java.time.Duration.ofMinutes(5));

    /** Iniciado por un ejecutivo autorizado (permiso RESTABLECIMIENTO) sobre OTRO usuario.
     * Nunca devuelve el token: se envía únicamente al correo ya registrado del titular. */
    @PostMapping("/ejecutivo/usuarios/restablecimiento")
    public ResponseEntity<Void> iniciarPorEjecutivo(@Valid @RequestBody IniciarRestablecimientoRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        servicio.iniciarPorEjecutivo(request.usuarioId(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.accepted().build();
    }

    /** Autoservicio público ("olvidé mi contraseña"). Responde igual exista o no la
     * cuenta, para no permitir enumeración de correos registrados. */
    @PostMapping("/auth/restablecimiento/solicitar")
    @SecurityRequirements
    public ResponseEntity<Void> solicitarPublico(@Valid @RequestBody SolicitarRestablecimientoRequest request,
            jakarta.servlet.http.HttpServletRequest http) {
        if(limite.permitir("solicitar:"+http.getRemoteAddr())) {
            try { servicio.solicitarPublico(request.correo()); }
            catch(com.proyecto.servicios.exception.OtpException ex) { /* respuesta pública uniforme */ }
        }
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/auth/restablecimiento/completar")
    @SecurityRequirements
    public ResponseEntity<Void> completarPublico(@Valid @RequestBody CompletarRestablecimientoRequest request,
            jakarta.servlet.http.HttpServletRequest http) {
        if(!limite.permitir("completar:"+http.getRemoteAddr()))
            throw new com.proyecto.servicios.exception.GestionException(429,"LIMITE_INTENTOS_RESTABLECIMIENTO");
        servicio.completarPublico(request);
        return ResponseEntity.noContent().build();
    }
}
