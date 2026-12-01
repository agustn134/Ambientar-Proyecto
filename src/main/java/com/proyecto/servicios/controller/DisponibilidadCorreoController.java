package com.proyecto.servicios.controller;

import com.proyecto.servicios.service.DisponibilidadCorreoService;
import com.proyecto.servicios.security.VentanaDeslizanteRateLimiter;
import com.proyecto.servicios.model.gestion.SolicitarRestablecimientoRequest;
import com.proyecto.servicios.exception.GestionException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor
public class DisponibilidadCorreoController {
    private final DisponibilidadCorreoService servicio;
    private final VentanaDeslizanteRateLimiter limite=new VentanaDeslizanteRateLimiter(20,java.time.Duration.ofMinutes(1));
    public record Disponibilidad(boolean disponible) {}
    @PostMapping("/clientes/correo-disponible")
    public Disponibilidad consultar(@Valid @RequestBody SolicitarRestablecimientoRequest body,HttpServletRequest request) {
        if(!limite.permitir(request.getRemoteAddr())) throw new GestionException(429,"LIMITE_CONSULTAS_CORREO");
        return new Disponibilidad(servicio.disponible(body.correo()));
    }
}
