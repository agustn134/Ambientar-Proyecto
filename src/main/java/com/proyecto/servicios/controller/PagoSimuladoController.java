package com.proyecto.servicios.controller;

import com.proyecto.servicios.model.gestopago.simulacion.SimulacionDtos.*;
import com.proyecto.servicios.service.simulacion.PagoSimuladoService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.*;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@Profile("simulacion")
@RequestMapping("/api/simulacion")
@SecurityRequirement(name="bearerAuth")
@Tag(name="Pagos ficticios",description="Solo perfil simulacion. Usa tu sesión y cuenta, con saldo ficticio separado. No llama a GestoPago. Orden: productos, saldo, fondear, crear pago, procesar, consultar y conciliar si queda UNKNOWN.")
public class PagoSimuladoController {
    private final PagoSimuladoService pagos;
    public PagoSimuladoController(PagoSimuladoService pagos){this.pagos=pagos;}
    @GetMapping("/productos")
    @Operation(summary="Ver catálogo disponible para simulación; no descarga catálogo externo")
    public List<Producto> productos(){return pagos.productos();}
    @GetMapping("/cuentas/{cuentaId}/saldo")
    @Operation(summary="Consultar saldo ficticio de tu cuenta")
    public Saldo saldo(@AuthenticationPrincipal Jwt jwt,@PathVariable long cuentaId){return pagos.saldo(usuario(jwt),cuentaId);}
    @PostMapping("/cuentas/{cuentaId}/fondear")
    @Operation(summary="Agregar dinero ficticio (no modifica cuentas.saldo)")
    @io.swagger.v3.oas.annotations.parameters.RequestBody(content=@Content(examples=@ExampleObject(value="{\"monto\":200.00}")))
    public Saldo fondear(@AuthenticationPrincipal Jwt jwt,@PathVariable long cuentaId,@Valid @RequestBody Fondeo request){return pagos.fondear(usuario(jwt),cuentaId,request);}
    @PostMapping("/pagos")
    @Operation(summary="Reservar fondos ficticios y guardar pago (202)",description="Usa un producto activo de GET /api/simulacion/productos y sus reglasCompra. Repetir clave y datos devuelve el mismo pago; cambiar datos con la misma clave da 409. Las reglas son locales, no se llama al proveedor externo.")
    public ResponseEntity<Pago> crear(@AuthenticationPrincipal Jwt jwt,@RequestHeader("Idempotency-Key") String key,@Valid @RequestBody Solicitud request){
        var pago=pagos.crear(usuario(jwt),key,request);
        return ResponseEntity.accepted().location(java.net.URI.create("/api/simulacion/pagos/"+pago.id())).body(pago);
    }
    @PostMapping("/pagos/validar")
    public Map<String,Object> validar(@Valid @RequestBody com.proyecto.servicios.model.gestopago.pago.CrearPagoRequest pago){return pagos.validar(pago);}
    @GetMapping("/pagos/{id}")
    @Operation(summary="Consultar estado del pago ficticio")
    public Pago consultar(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){return pagos.consultar(usuario(jwt),id);}
    @PostMapping("/pagos/{id}/procesar")
    @Operation(summary="Ejecutar una vez contra el proveedor ficticio",description="EXITO captura; RECHAZO libera; TIMEOUT_APLICADO y TIMEOUT_NO_APLICADO dejan UNKNOWN y mantienen la reserva. No reenvía UNKNOWN ni pagos terminados.")
    public Pago procesar(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){return pagos.procesar(usuario(jwt),id);}
    @PostMapping("/pagos/{id}/conciliar")
    @Operation(summary="Resolver UNKNOWN con el libro del proveedor ficticio",description="Captura si fue aplicado o libera si consta como no aplicado. No reenvía. No usa confirmTx ni certifica el contrato real del proveedor.")
    public Pago conciliar(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){return pagos.conciliar(usuario(jwt),id);}

    @GetMapping("/pagos/por-clave")
    public Map<String,Object> recuperar(@AuthenticationPrincipal Jwt jwt,@RequestHeader("Idempotency-Key") String key){return pagos.recuperar(usuario(jwt),key);}
    @GetMapping("/pagos/historial")
    public Map<String,Object> historial(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="0") int page,
        @RequestParam(defaultValue="10") int size,@RequestParam(required=false) String estado,
        @RequestParam(required=false) java.time.LocalDate desde,@RequestParam(required=false) java.time.LocalDate hasta){return pagos.historial(usuario(jwt),page,size,estado,desde,hasta);}
    @GetMapping("/pagos/historial/{id}")
    public Map<String,Object> detalle(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id){return pagos.detalle(usuario(jwt),id);}
    @PostMapping("/ejecutivo/cuentas/{cuentaId}/fondear")
    @Operation(summary="Abono ficticio de un ejecutivo a cualquier cuenta activa (requiere permiso de fondeo; no modifica cuentas.saldo)")
    public Abono fondearComoEjecutivo(@AuthenticationPrincipal Jwt jwt,@PathVariable long cuentaId,@Valid @RequestBody Fondeo request){return pagos.fondearComoEjecutivo(usuario(jwt),cuentaId,request);}
    private long usuario(Jwt jwt){return Long.parseLong(jwt.getSubject());}
}
