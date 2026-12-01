package com.proyecto.servicios.controller.gestion;

import com.proyecto.servicios.model.cliente.ConsultasResponse.Pagina;
import com.proyecto.servicios.model.gestion.ConsultarHistorialAjenoRequest;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.ComprobanteHistorial;
import com.proyecto.servicios.service.gestion.HistorialAjenoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/ejecutivo/clientes")
@RequiredArgsConstructor
public class HistorialAjenoController {
    private final HistorialAjenoService servicio;

    @PostMapping("/historial")
    public Pagina<ComprobanteHistorial> historial(@Valid @RequestBody ConsultarHistorialAjenoRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return servicio.consultar(request, Long.parseLong(jwt.getSubject()));
    }
}
