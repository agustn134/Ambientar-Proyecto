package com.proyecto.servicios.controller;

import com.proyecto.servicios.exception.RegistroClienteException;
import com.proyecto.servicios.model.cliente.ConsultasResponse.Pagina;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.ComprobanteHistorial;
import com.proyecto.servicios.model.gestopago.pago.PagoDtos.FiltroHistorial;
import com.proyecto.servicios.repositorys.gestopago.HistorialPagoRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.UUID;

@RestController
@RequestMapping("/api/gestopago/pagos/historial")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Historial de pagos", description = "Historial paginado de operaciones propias en cualquier estado (CAPTURED, FAILED, UNKNOWN y en proceso) y constancia trazable.")
public class HistorialPagoController {
    private static final int MAX_PAGE_SIZE = 50;
    private final HistorialPagoRepository historial;

    public HistorialPagoController(HistorialPagoRepository historial) {
        this.historial = historial;
    }

    @GetMapping
    @Operation(summary = "Listar operaciones propias paginadas",
            description = "Sin filtros devuelve todas las operaciones propias, de la más reciente a la más antigua. "
                    + "estado: CAPTURED | FAILED | UNKNOWN | RESERVED | PROCESSING | PENDIENTE (reservada, en proceso o incierta). "
                    + "desde/hasta: fechas ISO (AAAA-MM-DD) inclusivas sobre la creación. "
                    + "Solo CAPTURED es un pago confirmado; el resto se identifica con tipoDocumento y leyenda.")
    public Pagina<ComprobanteHistorial> listar(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String estado,
            @RequestParam(required = false) String desde,
            @RequestParam(required = false) String hasta) {
        if (page < 0) {
            throw new RegistroClienteException("page", "El número de página debe ser mayor o igual a 0", 400);
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new RegistroClienteException("size", "El tamaño de página debe estar entre 1 y " + MAX_PAGE_SIZE, 400);
        }
        FiltroHistorial filtro = parsearEstado(estado);
        LocalDate fechaDesde = parsearFecha("desde", desde);
        LocalDate fechaHasta = parsearFecha("hasta", hasta);
        if (fechaDesde != null && fechaHasta != null && fechaDesde.isAfter(fechaHasta)) {
            throw new RegistroClienteException("desde", "La fecha inicial no puede ser posterior a la final", 400);
        }
        return historial.listarPorUsuario(Long.parseLong(jwt.getSubject()), page, size, filtro, fechaDesde, fechaHasta);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consultar la constancia de una operación propia",
            description = "Devuelve 404 si la operación no existe o pertenece a otro propietario. "
                    + "La leyenda y el tipo de documento se derivan del estado persistido.")
    public ComprobanteHistorial detalle(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id) {
        return historial.detallePorUsuario(Long.parseLong(jwt.getSubject()), id);
    }

    private static FiltroHistorial parsearEstado(String estado) {
        if (estado == null || estado.isBlank()) {
            return null;
        }
        try {
            return FiltroHistorial.valueOf(estado.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new RegistroClienteException("estado", "Estado no válido. Usa CAPTURED, FAILED, UNKNOWN, RESERVED, PROCESSING o PENDIENTE", 400);
        }
    }

    private static LocalDate parsearFecha(String campo, String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(valor.trim());
        } catch (DateTimeParseException ex) {
            throw new RegistroClienteException(campo, "Fecha no válida. Usa el formato AAAA-MM-DD", 400);
        }
    }
}
