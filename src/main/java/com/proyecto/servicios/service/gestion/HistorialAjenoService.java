package com.proyecto.servicios.service.gestion;

import com.proyecto.servicios.exception.RegistroClienteException;
import com.proyecto.servicios.model.cliente.ConsultasResponse.Pagina;
import com.proyecto.servicios.model.gestion.ConsultarHistorialAjenoRequest;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.ComprobanteHistorial;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.FiltroHistorial;
import com.proyecto.servicios.repositorys.gestopago.HistorialPagoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;

/**
 * Consulta del historial de pagos de un cliente distinto del propio. Exige el permiso
 * HISTORIAL_AJENO (nunca basta el rol EJECUTIVO por sí solo) y deja un rastro de
 * auditoría de cada consulta exitosa, con el cliente consultado y quién lo consultó.
 */
@Service
@RequiredArgsConstructor
public class HistorialAjenoService {
    private final HistorialPagoRepository historial;
    private final PermisoAdministrativoService permisos;
    private final AuditoriaService auditoria;

    public Pagina<ComprobanteHistorial> consultar(ConsultarHistorialAjenoRequest r, long actorId) {
        permisos.exigir(actorId, PermisoAdministrativoService.Permiso.HISTORIAL_AJENO);
        FiltroHistorial filtro = parsearEstado(r.estado());
        LocalDate desde = parsearFecha("desde", r.desde());
        LocalDate hasta = parsearFecha("hasta", r.hasta());
        if (desde != null && hasta != null && desde.isAfter(hasta)) {
            throw new RegistroClienteException("desde", "La fecha inicial no puede ser posterior a la final", 400);
        }
        var pagina = historial.listarPorCliente(r.clienteId(), r.page(), r.size(), filtro, desde, hasta);
        auditoria.registrar(actorId, "CONSULTAR_HISTORIAL_AJENO", "CLIENTE", r.clienteId(), AuditoriaService.Resultado.EXITO);
        return pagina;
    }

    private static FiltroHistorial parsearEstado(String estado) {
        if (estado == null || estado.isBlank()) return null;
        try {
            return FiltroHistorial.valueOf(estado.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new RegistroClienteException("estado", "Estado no válido. Usa CAPTURED, FAILED, UNKNOWN, RESERVED, PROCESSING o PENDIENTE", 400);
        }
    }

    private static LocalDate parsearFecha(String campo, String valor) {
        if (valor == null || valor.isBlank()) return null;
        try {
            return LocalDate.parse(valor.trim());
        } catch (DateTimeParseException ex) {
            throw new RegistroClienteException(campo, "Fecha no válida. Usa el formato AAAA-MM-DD", 400);
        }
    }
}
