package com.proyecto.servicios.controller;

import com.proyecto.servicios.model.fondeo.FondeoDemoDtos.*;
import com.proyecto.servicios.security.FondeoDemoRateLimiter;
import com.proyecto.servicios.service.fondeo.FondeoDemoService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

/**
 * Fondeo administrativo de demostración. Registra abonos ficticios de aula sobre
 * {@code cuentas.saldo}: no representan depósitos verificados ni fondean GestoPago real.
 * Deshabilitado por defecto (ver {@code fondeo.demo.habilitado}); el rol EJECUTIVO por sí
 * solo no basta, se exige además el permiso explícito concedido por el servidor.
 */
@RestController
@Profile("!simulacion")
@SecurityRequirement(name="bearerAuth")
@RequiredArgsConstructor
@Tag(name="Fondeo de demostración", description="Abonos administrativos ficticios para demostración en clase. Requiere rol EJECUTIVO y permiso explícito de fondeo; deshabilitado salvo activación expresa.")
public class FondeoDemoController {
    private final FondeoDemoService fondeo;
    private final FondeoDemoRateLimiter limitador;

    @PostMapping("/ejecutivo/abonos")
    @Operation(summary="Registrar un abono de demostración", description="Idempotente por ejecutivo+clave: repetir clave y datos devuelve el mismo abono; repetir clave con datos distintos da 409.")
    public Abono registrar(@AuthenticationPrincipal Jwt jwt, @RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody SolicitudAbono solicitud) {
        long ejecutivoUsuarioId = Long.parseLong(jwt.getSubject());
        limitador.exigirDentroDeLimite(ejecutivoUsuarioId);
        return fondeo.registrar(ejecutivoUsuarioId, key, solicitud);
    }

    @PostMapping("/ejecutivo/abonos/revertir")
    @Operation(summary="Revertir (cargo compensatorio) un abono de demostración", description="Idempotente por ejecutivo+clave. Nunca borra ni modifica el abono original; descuenta exactamente su monto de cuentas.saldo.")
    public Reversion revertir(@AuthenticationPrincipal Jwt jwt, @RequestHeader("Idempotency-Key") String key,
            @Valid @RequestBody SolicitudReversion solicitud) {
        long ejecutivoUsuarioId = Long.parseLong(jwt.getSubject());
        limitador.exigirDentroDeLimite(ejecutivoUsuarioId);
        return fondeo.revertir(ejecutivoUsuarioId, key, solicitud);
    }

    @GetMapping("/ejecutivo/abonos/{folio}")
    @Operation(summary="Consultar un abono registrado (vista del ejecutivo)")
    public Abono consultarComoEjecutivo(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID folio) {
        return fondeo.consultarComoEjecutivo(Long.parseLong(jwt.getSubject()), folio);
    }

    @GetMapping("/abonos/me")
    @Operation(summary="Listar mis propios abonos de demostración, paginado")
    public FondeoDemoService.PaginaAbonosCliente propios(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="10") int size) {
        return fondeo.listarPropios(Long.parseLong(jwt.getSubject()), page, size);
    }

    @GetMapping("/abonos/{folio}")
    @Operation(summary="Consultar un abono propio (vista del cliente)")
    public AbonoCliente consultarPropio(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID folio) {
        return fondeo.consultarPropio(Long.parseLong(jwt.getSubject()), folio);
    }
}
