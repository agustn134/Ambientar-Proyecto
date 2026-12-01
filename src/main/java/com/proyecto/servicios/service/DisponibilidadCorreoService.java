package com.proyecto.servicios.service;

import com.proyecto.servicios.repositorys.cliente.ClienteRepository;
import com.proyecto.servicios.repositorys.usuario.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service @RequiredArgsConstructor
public class DisponibilidadCorreoService {
    private final ClienteRepository clientes;
    private final UsuarioRepository usuarios;
    @Transactional(value="sfTransactionManager",readOnly=true)
    public boolean disponible(String correo) {
        String normalizado=correo.trim().toLowerCase(java.util.Locale.ROOT);
        return !clientes.existsByCorreoElectronicoIgnoreCase(normalizado) && !usuarios.existsByCorreo(normalizado);
    }
}
