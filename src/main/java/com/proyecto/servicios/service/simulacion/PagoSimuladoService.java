package com.proyecto.servicios.service.simulacion;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.entity.gestopago.GestoPagoProducto;
import com.proyecto.servicios.exception.SimulacionException;
import com.proyecto.servicios.integration.gestopago.TokenCacheCipher;
import com.proyecto.servicios.integration.simulacion.ProveedorSimulado;
import com.proyecto.servicios.model.gestopago.simulacion.SimulacionDtos.*;
import com.proyecto.servicios.repositorys.gestopago.GestoPagoProductoRepository;
import com.proyecto.servicios.repositorys.simulacion.SimulacionRepository;
import jakarta.validation.Validator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Profile("simulacion")
public class PagoSimuladoService {
    private final SimulacionRepository repo;
    private final GestoPagoProductoRepository catalogo;
    private final ProveedorSimulado proveedor;
    private final ObjectMapper mapper;
    private final Validator validator;
    private final TokenCacheCipher storage;
    /** Los dos productos de prueba originales, con el patrón SIM####### ya documentado para
     * verificación ficticia de referencia. Se conservan intactos por compatibilidad. */
    private static final List<Producto> PRODUCTOS_FIJOS = List.of(
        new Producto(78,219,1,"Oui Móvil","Recarga $40 (simulada)",
            new BigDecimal("40.00"),new BigDecimal("40.00"),false,null,null),
        new Producto(9900,990001,4,"Servicio de prueba","Con referencia (simulado)",
            new BigDecimal("10.00"),new BigDecimal("5000.00"),true,"SIM0000001",
            "Producto de prueba: usa la referencia SIM0000001 para un resultado válido."));
    public PagoSimuladoService(SimulacionRepository repo,GestoPagoProductoRepository catalogo,ProveedorSimulado proveedor,
            ObjectMapper mapper,Validator validator,@Value("${simulacion.storage-key-base64}") String key) {
        this.repo=repo;this.catalogo=catalogo;this.proveedor=proveedor;this.mapper=mapper;this.validator=validator;
        // Falla al arrancar el perfil si falta protección local. No usa la clave AES pública para persistir datos.
        try{if(Base64.getDecoder().decode(key).length!=32)throw new IllegalArgumentException();}
        catch(Exception ex){throw new IllegalStateException("Configura SIMULACION_STORAGE_KEY_BASE64 con 32 bytes Base64.");}
        storage=new TokenCacheCipher(key);
    }
    /** Catálogo comprable en la simulación: los dos productos de prueba fijos más todos los
     * productos reales activos sincronizados en gestopago_productos (mismo catálogo que ve la
     * app principal). Las reglas de monto/referencia son locales y ficticias; no confirman el
     * contrato externo real de cada servicio. */
    public List<Producto> productos(){
        var fijosIds = PRODUCTOS_FIJOS.stream().map(Producto::idProducto).collect(java.util.stream.Collectors.toSet());
        var reales = catalogo.findByActivoTrue().stream()
                .filter(p -> p.getIdProducto()!=null && p.getIdServicio()!=null && !fijosIds.contains(p.getIdProducto()))
                .map(PagoSimuladoService::desdeCatalogo)
                .toList();
        return java.util.stream.Stream.concat(PRODUCTOS_FIJOS.stream(), reales.stream()).toList();
    }
    private static Producto desdeCatalogo(GestoPagoProducto p) {
        int tipoFront = parseIntSeguro(p.getTipoFront());
        boolean requiereReferencia = p.getTipoReferencia()!=null && !p.getTipoReferencia().isBlank();
        BigDecimal precio = p.getPrecio();
        boolean montoFijo = precio!=null && precio.signum()>0;
        BigDecimal minimo = montoFijo ? precio : new BigDecimal("1.00");
        BigDecimal maximo = montoFijo ? precio : new BigDecimal("5000.00");
        return new Producto(p.getIdServicio(),p.getIdProducto(),tipoFront,
                vacio(p.getServicio()),vacio(p.getProducto()),minimo,maximo,requiereReferencia,null,p.getLegend());
    }
    private static String vacio(String v){return v==null?"":v;}
    private static int parseIntSeguro(String v){try{return v==null?0:Integer.parseInt(v.trim());}catch(Exception ex){return 0;}}
    public Saldo saldo(long usuario,long cuenta){return repo.saldo(usuario,cuenta);}
    public Saldo fondear(long usuario,long cuenta,Fondeo request){
        validarBean(request);return repo.fondear(usuario,cuenta,request.monto());
    }
    public Abono fondearComoEjecutivo(long ejecutivo,long cuenta,Fondeo request){
        validarBean(request);return repo.fondearComoEjecutivo(ejecutivo,cuenta,request.monto());
    }
    public Pago crear(long usuario,String key,Solicitud request){
        validarBean(request);
        if(key==null || !key.matches("[A-Za-z0-9_-]{8,128}"))throw new SimulacionException(400,"IDEMPOTENCIA_INVALIDA");
        var p=request.pago();
        var producto=productos().stream().filter(c->c.idProducto()==p.idProducto() && c.idServicio()==p.idServicio())
                .findFirst().orElseThrow(()->new SimulacionException(422,"PRODUCTO_SIMULADO_NO_HABILITADO"));
        if(p.montoPago().compareTo(producto.minimo())<0 || p.montoPago().compareTo(producto.maximo())>0)
            throw new SimulacionException(422,"MONTO_NO_PERMITIDO");
        if(p.telefono()==null || !p.telefono().matches("[0-9]{10}"))throw new SimulacionException(422,"TELEFONO_INVALIDO");
        boolean esProductoDePrueba = producto.referenciaDePrueba()!=null;
        if(producto.requiereReferencia()){
            if(p.referencia()==null || p.referencia().isBlank())throw new SimulacionException(422,"REFERENCIA_INVALIDA");
            // Los productos reales del catálogo no tienen un verificador ficticio propio: solo se
            // exige un formato razonable, sin afirmar que se validó contra el proveedor real.
            if(!esProductoDePrueba && !p.referencia().matches("[A-Za-z0-9-]{4,20}"))
                throw new SimulacionException(422,"REFERENCIA_INVALIDA");
        }else if(p.referencia()!=null && !p.referencia().isEmpty())throw new SimulacionException(422,"REFERENCIA_NO_PERMITIDA");
        var json=mapper.createObjectNode().put("cuentaId",request.cuentaId()).put("idServicio",p.idServicio())
                .put("idProducto",p.idProducto()).put("montoPago",p.montoPago().setScale(2))
                .put("telefono",p.telefono()).put("referencia",p.referencia()==null?"":p.referencia())
                .put("servicio",producto.servicio()).put("producto",producto.producto())
                .put("legend",producto.legend()==null?"":producto.legend())
                .put("escenario",request.escenario().name());
        String huella=huella(json.toString());
        var anterior=repo.porClave(usuario,request.cuentaId(),key,huella);
        if(anterior!=null)return anterior;
        if(producto.requiereReferencia() && esProductoDePrueba){
            var resultado=proveedor.verificarReferencia(json.toString());
            if(resultado==com.proyecto.servicios.integration.gestopago.GestoPagoReferenceVerifier.Resultado.INDETERMINADA)
                throw new SimulacionException(503,"REFERENCIA_NO_CONCLUYENTE");
            if(resultado!=com.proyecto.servicios.integration.gestopago.GestoPagoReferenceVerifier.Resultado.VALIDA)
                throw new SimulacionException(422,"REFERENCIA_INVALIDA");
        }
        UUID id=UUID.randomUUID();
        String upc=new java.math.BigInteger(id.toString().replace("-",""),16).mod(java.math.BigInteger.TEN.pow(15)).toString();
        upc="0".repeat(15-upc.length())+upc;
        json.put("horaLocal",LocalDateTime.now(ZoneId.of("America/Mexico_City")).format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss")))
                .put("upc",upc).put("unidad",1);
        try{return repo.reservar(usuario,request.cuentaId(),key,huella,p.montoPago(),id,upc,storage.encrypt(json.toString()));}
        catch(DuplicateKeyException ex){
            var pago=repo.porClave(usuario,request.cuentaId(),key,huella);
            if(pago!=null)return pago;throw new SimulacionException(409,"COLISION_IDENTIFICADOR");
        }
    }
    public Pago consultar(long usuario,UUID id){return repo.consultar(usuario,id);}
    public Pago procesar(long usuario,UUID id){
        ejecutar(repo.reclamar(usuario,id));return repo.consultar(usuario,id);
    }
    public void procesarPendientes(){for(var id:repo.pendientes())ejecutar(repo.reclamarInterno(id));}
    private void ejecutar(SimulacionRepository.Pendiente pendiente){
        if(pendiente==null)return;
        Estado resultado;
        try{resultado=proveedor.enviar(pendiente.id(),storage.decrypt(pendiente.cifrado()),pendiente.monto());}
        catch(Exception ex){resultado=Estado.UNKNOWN;}
        repo.finalizar(pendiente.id(),resultado);
    }
    public Pago conciliar(long usuario,UUID id){
        var pago=repo.consultar(usuario,id);
        if(pago.estado()==Estado.UNKNOWN)repo.finalizar(id,proveedor.consultar(id,pago.monto()));
        return repo.consultar(usuario,id);
    }
    public void recuperarInciertos(){repo.recuperarInciertos();}
    private void validarBean(Object value){if(value==null || !validator.validate(value).isEmpty())throw new SimulacionException(400,"DATOS_INVALIDOS");}
    private static String huella(String value){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}
        catch(Exception ex){throw new IllegalStateException("No fue posible preparar la operación simulada.");}
    }

    public Map<String,Object> detalle(long usuario,UUID id) {
        var d=repo.detalle(usuario,id);
        try {
            var json=mapper.readTree(storage.decrypt(d.cifrado()));
            var out=new LinkedHashMap<String,Object>();
            out.put("id",id);out.put("cuentaId",d.pago().cuentaId());out.put("monto",d.pago().monto());
            out.put("estado",d.pago().estado());out.put("simulado",true);out.put("enviadoAProveedorReal",false);
            out.put("creadoEn",d.creado());out.put("serverTimestamp",d.actualizado());
            if(d.pago().estado()==Estado.CAPTURED)out.put("capturadoEn",d.actualizado());
            out.put("idServicio",json.path("idServicio").asInt());out.put("idProducto",json.path("idProducto").asInt());
            out.put("servicio",json.path("servicio").asText("Servicio simulado"));out.put("producto",json.path("producto").asText("Producto simulado"));
            out.put("leyendaProducto",json.path("legend").asText(""));out.put("referenciaInternaUpc",d.upc());
            String ref=json.path("referencia").asText("");if(ref.isBlank())ref=json.path("telefono").asText("");
            out.put("referenciaEnmascarada",ref.length()>4 ? "****"+ref.substring(ref.length()-4) : "****");
            out.put("leyenda","Operación simulada — no acredita un pago real");
            return out;
        } catch(Exception ex){throw new SimulacionException(500,"DETALLE_NO_DISPONIBLE");}
    }
    public Map<String,Object> recuperar(long usuario,String key) {return detalle(usuario,repo.recuperar(usuario,key).id());}
    @SuppressWarnings("unchecked")
    public Map<String,Object> historial(long usuario,int page,int size,String estado,LocalDate desde,LocalDate hasta) {
        if(page<0 || page>1000000 || size<1 || size>100 || (estado!=null && !Set.of("CAPTURED","FAILED","UNKNOWN","RESERVED","PROCESSING","PENDIENTE").contains(estado)) || (desde!=null && hasta!=null && desde.isAfter(hasta)))
            throw new SimulacionException(400,"FILTROS_INVALIDOS");
        var pagina=new LinkedHashMap<>(repo.historial(usuario,page,size,estado,desde,hasta));
        var ids=(List<UUID>)pagina.remove("ids");
        pagina.put("contenido",ids.stream().map(id->detalle(usuario,id)).toList());return pagina;
    }
}
