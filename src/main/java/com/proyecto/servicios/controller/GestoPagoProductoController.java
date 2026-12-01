package com.proyecto.servicios.controller;

import com.proyecto.servicios.model.gestopago.ProductoResponse;
import com.proyecto.servicios.model.gestopago.GestoPagoProductResponse;
import com.proyecto.servicios.service.GestoPagoProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@org.springframework.context.annotation.Profile("!simulacion")
@RequestMapping("/api/gestopago/productos")
@RequiredArgsConstructor
@Tag(name = "GestoPago Productos", description = "Endpoints para consulta y sincronización del catálogo GestoPago")
public class GestoPagoProductoController {

    private final GestoPagoProductService productService;
    private final com.proyecto.servicios.config.GestoPagoContratoProperties contrato;

    @PostMapping("/sincronizar")
    @Operation(summary = "Obtener o sincronizar catálogo", description = "Jerarquía de caché: Redis -> PostgreSQL -> API GestoPago. Si no está en Redis busca en BD, y si no está en BD sincroniza desde la API.")
    public ResponseEntity<List<ProductoResponse>> sincronizarCatalogo() {
        return ResponseEntity.ok(productService.obtenerOSincronizarProductos().stream().map(p -> ProductoResponse.desde(p, contrato)).toList());
    }

    @PostMapping("/forzar-sincronizacion")
    @Operation(summary = "Forzar sincronización de catálogo", description = "Descarga el catálogo desde GestoPago, actualiza por idProducto y agrega productos nuevos en una transacción. Conserva el ID local y la fecha de creación e invalida la caché después de confirmar el guardado.")
    public ResponseEntity<GestoPagoProductResponse> forzarSincronizacion() {
        return ResponseEntity.ok(productService.sincronizarCatalogoProductos());
    }

    @GetMapping("/consultar-externo")
    @Operation(summary = "Consultar catálogo externo", description = "Consulta GestoPago con la sesión administrada por el backend. Comparte una cuota de tres intentos en 24 horas con sincronizaciones y tareas. Los fallos consumen intento. Para consultar productos habitualmente usa GET /api/gestopago/productos, que lee la base local.")
    public ResponseEntity<GestoPagoProductResponse> consultarCatalogoExterno() {
        return ResponseEntity.ok(productService.consultarCatalogoGestoPago());
    }

    @GetMapping
    @Operation(summary = "Listar productos", description = "Obtiene los productos activos guardados en la base de datos local.")
    public ResponseEntity<List<ProductoResponse>> listarProductos() {
        return ResponseEntity.ok(productService.obtenerProductosGuardados().stream().map(p -> ProductoResponse.desde(p, contrato)).toList());
    }
}
