package com.proyecto.servicios.controller.gestion;

import com.proyecto.servicios.model.gestion.AsignarRolPermisosRequest;
import com.proyecto.servicios.model.usuario.UsuarioResponse;
import com.proyecto.servicios.service.gestion.GestionRolesService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/ejecutivo/usuarios")
@RequiredArgsConstructor
public class GestionRolesController {
    private final GestionRolesService gestion;

    @PostMapping("/permisos")
    public UsuarioResponse asignar(@Valid @RequestBody AsignarRolPermisosRequest request, @AuthenticationPrincipal Jwt jwt) {
        return gestion.asignar(request, Long.parseLong(jwt.getSubject()));
    }
}
