package com.proyecto.servicios;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.config.*;
import com.proyecto.servicios.controller.*;
import com.proyecto.servicios.repositorys.gestopago.HistorialPagoRepository;
import com.proyecto.servicios.security.SecurityErrorHandler;
import com.proyecto.servicios.security.UsuarioJwtValidator;
import com.proyecto.servicios.service.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = HistorialPagosIntegrationTest.Config.class, properties = {
    "spring.datasource.url=jdbc:h2:mem:historial_m4;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=15000",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.flyway.enabled=false",
    "security.jwt.secret=MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=",
    "auth.otp.buzon-local-pruebas=true"
})
@AutoConfigureMockMvc
class HistorialPagosIntegrationTest {
    @SpringBootConfiguration
    @EnableAutoConfiguration
    @Import({
        ConfigDB.class, RegistroClienteService.class, ClienteController.class,
        com.proyecto.servicios.repositorys.cliente.CatalogoRepository.class, CatalogoController.class,
        ConsultaClienteService.class, CuentaController.class,
        ValidacionDatosCliente.class, MantenimientoClienteService.class, com.proyecto.servicios.service.gestion.PermisoAdministrativoService.class, com.proyecto.servicios.service.gestion.AuditoriaService.class, com.proyecto.servicios.service.gestion.GestionControlService.class,
        MantenimientoUsuarioService.class, UsuarioController.class,
        RegistroClienteExceptionHandler.class, GlobalExceptionHandler.class,
        RespuestaExitosaAdvice.class, PasswordConfig.class, LoggingAspect.class,
        JwtConfig.class, SecurityConfig.class, UsuarioJwtValidator.class,
        SecurityErrorHandler.class, LoginService.class, OtpCorreoService.class,
        JwtService.class, UsuarioSesionService.class, AuthController.class,
        HistorialPagoRepository.class, HistorialPagoController.class
    })
    static class Config {
        @Bean(name = "flyway")
        Object schema(DataSource dataSource) throws Exception {
            var sql = new JdbcTemplate(dataSource);
            sql.execute("CREATE ALIAS IF NOT EXISTS clock_timestamp AS $$ java.sql.Timestamp clockTimestamp() { return new java.sql.Timestamp(System.currentTimeMillis()); } $$");
            String v13 = new String(new ClassPathResource("db/migration/V13__pagos_reales.sql").getInputStream().readAllBytes(), StandardCharsets.UTF_8)
                .replace("TIMESTAMPTZ", "TIMESTAMP WITH TIME ZONE");
            new ResourceDatabasePopulator(
                new ClassPathResource("db/migration/V1__create_gestopago_tokens.sql"),
                new ClassPathResource("db/migration/V2__create_gestopago_productos.sql"),
                new ClassPathResource("db/migration/V3__create_clientes_domicilios_cuentas.sql"),
                new ClassPathResource("db/migration/V5__create_usuarios.sql"),
                new ClassPathResource("db/migration/V6__version_token_usuarios.sql"),
                new ClassPathResource("db/migration/V7__catalogos_mexico.sql"),
                new ClassPathResource("db/migration/V8__roles_y_fecha_registro.sql"),
                new ByteArrayResource(v13.getBytes(StandardCharsets.UTF_8), "V13__pagos_reales.sql"),
                new ClassPathResource("db/migration/V14__auth_otp_y_sesion_unica.sql"),
                new ClassPathResource("db/migration/V15__historial_referencia_enmascarada.sql"),
                new ClassPathResource("db/migration/V16__fondeo_demo.sql"),
                new ClassPathResource("db/migration/V17__gestion_clientes_usuarios.sql"),
                new ClassPathResource("db/migration/V18__tickets_correo_y_leyenda.sql"),
                new ClassPathResource("catalogo-postal-prueba.sql")
            ).execute(dataSource);
            return new Object();
        }

        @Bean(name = "catalogoPostal")
        Object postalPrueba() {
            return new Object();
        }
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcTemplate sql;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired OtpCorreoService otpCorreo;

    private long clienteA, usuarioA, cuentaA;
    private long clienteB, usuarioB, cuentaB;
    private String tokenA, tokenB;

    @BeforeEach
    void prepararDatos() throws Exception {
        otpCorreo.limpiarBuzonPruebas();
        sql.update("DELETE FROM pago_eventos");
        sql.update("DELETE FROM pago_movimientos");
        sql.update("DELETE FROM pago_outbox");
        sql.update("DELETE FROM pago_correos_ticket");
        sql.update("DELETE FROM pago_operaciones");
        sql.update("DELETE FROM gestopago_productos");
        sql.update("DELETE FROM usuario_desafios_otp");
        sql.update("DELETE FROM usuario_sesiones_activas");
        sql.update("DELETE FROM auditoria_eventos");
        sql.update("DELETE FROM restablecimientos_password");
        sql.update("DELETE FROM pago_abonos_demo_reversiones");
        sql.update("DELETE FROM usuarios");
        sql.update("DELETE FROM cuentas");
        sql.update("DELETE FROM domicilios");
        sql.update("DELETE FROM clientes");

        sql.update("""
            INSERT INTO gestopago_productos(id_producto, id_servicio, servicio, producto, id_cat_tipo_servicio, tipo_front, precio, activo)
            VALUES (219, 78, 'Oui Movil', 'Recarga 40', 13, '1', 40.00, TRUE)
            """);

        String hash = passwordEncoder.encode("SoloPrueba2026!");
        clienteA = insertarCliente("Ana", "CAPP900101HMXABCA0", "CAPP900101AA1", "ana.hist@example.com");
        usuarioA = insertarUsuario(clienteA, "ana.hist@example.com", hash);
        cuentaA = insertarCuenta(clienteA, "00000000000000000101");

        clienteB = insertarCliente("Bruno", "BAPP900102HMXBCBA0", "BAPP900102BB2", "bruno.hist@example.com");
        usuarioB = insertarUsuario(clienteB, "bruno.hist@example.com", hash);
        cuentaB = insertarCuenta(clienteB, "00000000000000000202");

        tokenA = autenticarUsuario("ana.hist@example.com", "SoloPrueba2026!");
        tokenB = autenticarUsuario("bruno.hist@example.com", "SoloPrueba2026!");
    }

    private long insertarCliente(String nombre, String curp, String rfc, String correo) {
        sql.update("""
            INSERT INTO clientes(nombre, apellido_paterno, apellido_materno, fecha_nacimiento, curp, rfc,
                                 correo_electronico, telefono_movil, ocupacion, empresa, ingreso_mensual,
                                 sexo_id, nacionalidad_id, estado_civil_id)
            VALUES (?, 'Perez', 'Lopez', '1990-01-01', ?, ?, ?, '5512345678', 'QA', 'Prueba', 100.00, 1, 1, 7)
            """, nombre, curp, rfc, correo);
        return sql.queryForObject("SELECT id FROM clientes WHERE correo_electronico = ?", Long.class, correo);
    }

    private long insertarUsuario(long clienteId, String correo, String passwordHash) {
        sql.update("INSERT INTO usuarios(cliente_id, correo, password_hash) VALUES (?, ?, ?)", clienteId, correo, passwordHash);
        return sql.queryForObject("SELECT id FROM usuarios WHERE correo = ?", Long.class, correo);
    }

    private long insertarCuenta(long clienteId, String numeroCuenta) {
        sql.update("INSERT INTO cuentas(cliente_id, numero_cuenta, saldo) VALUES (?, ?, 1000.00)", clienteId, numeroCuenta);
        return sql.queryForObject("SELECT id FROM cuentas WHERE numero_cuenta = ?", Long.class, numeroCuenta);
    }

    private String autenticarUsuario(String correo, String password) throws Exception {
        String loginRaw = mvc.perform(post("/auth/login").contentType("application/json")
                .content(mapper.createObjectNode().put("correo", correo).put("password", password).put("plataforma", "ANDROID").toString()))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        String desafioId = mapper.readTree(loginRaw).get("datos").get("desafioId").asText();
        String otp = otpCorreo.obtenerUltimoCodigoParaPruebas(correo);
        String verifyRaw = mvc.perform(post("/auth/otp/verificar").contentType("application/json")
                .content(mapper.createObjectNode().put("desafioId", desafioId).put("codigoOtp", otp).toString()))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return mapper.readTree(verifyRaw).get("datos").get("accessToken").asText();
    }

    private UUID insertarOperacion(
            long clienteId,
            long usuarioId,
            long cuentaId,
            String idempotencia,
            String upc,
            String estado,
            String idTx,
            BigDecimal monto,
            LocalDateTime timestamp) {
        return insertarOperacion(clienteId, usuarioId, cuentaId, idempotencia, upc, estado, idTx, monto, timestamp, null);
    }

    private UUID insertarOperacion(
            long clienteId,
            long usuarioId,
            long cuentaId,
            String idempotencia,
            String upc,
            String estado,
            String idTx,
            BigDecimal monto,
            LocalDateTime timestamp,
            String referenciaEnmascarada) {
        UUID id = UUID.randomUUID();
        Timestamp ts = Timestamp.valueOf(timestamp);
        sql.update("""
            INSERT INTO pago_operaciones(id, cliente_id, usuario_id, cuenta_id, idempotencia, huella, monto, estado, upc,
                                         id_servicio, id_producto, catalogo_version, payload_cifrado, id_tx, creado_en, actualizado_en, referencia_enmascarada)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 78, 219, ?, 'v1.cifrado', ?, ?, ?, ?)
            """,
            id, clienteId, usuarioId, cuentaId, idempotencia, "a".repeat(64), monto, estado, upc, ts, idTx, ts, ts, referenciaEnmascarada);
        return id;
    }

    @Test
    void historialMuestraTodosLosEstadosPropiosConPaginacionFiltrosYConstanciaDerivadaDelEstadoPersistido() throws Exception {
        UUID capReciente = insertarOperacion(clienteA, usuarioA, cuentaA, "k-1", "100000000000001", "CAPTURED", "TX-9001", new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 10, 30, 0), "••••4321");
        UUID capMedia = insertarOperacion(clienteA, usuarioA, cuentaA, "k-2", "100000000000002", "CAPTURED", null, new BigDecimal("80.00"), LocalDateTime.of(2026, 11, 21, 9, 15, 0));
        UUID capAntigua = insertarOperacion(clienteA, usuarioA, cuentaA, "k-3", "100000000000003", "CAPTURED", "TX-7003", new BigDecimal("120.00"), LocalDateTime.of(2026, 11, 20, 18, 0, 0));
        UUID failedA = insertarOperacion(clienteA, usuarioA, cuentaA, "k-4", "100000000000004", "FAILED", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 0, 0), "••••9999");
        UUID reservedA = insertarOperacion(clienteA, usuarioA, cuentaA, "k-5", "100000000000005", "RESERVED", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 5, 0));
        UUID processingA = insertarOperacion(clienteA, usuarioA, cuentaA, "k-6", "100000000000006", "PROCESSING", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 10, 0));
        UUID unknownA = insertarOperacion(clienteA, usuarioA, cuentaA, "k-7", "100000000000007", "UNKNOWN", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 15, 0));
        sql.update("UPDATE pago_operaciones SET revision_manual = TRUE WHERE id = ?", unknownA);
        UUID capturedB = insertarOperacion(clienteB, usuarioB, cuentaB, "kb-1", "200000000000001", "CAPTURED", "TX-B01", new BigDecimal("200.00"), LocalDateTime.of(2026, 11, 21, 11, 20, 0));
        UUID failedB = insertarOperacion(clienteB, usuarioB, cuentaB, "kb-2", "200000000000002", "FAILED", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 25, 0));
        UUID unknownB = insertarOperacion(clienteB, usuarioB, cuentaB, "kb-3", "200000000000003", "UNKNOWN", null, new BigDecimal("40.00"), LocalDateTime.of(2026, 11, 21, 11, 30, 0));

        // Sin filtro: las 7 operaciones propias (ninguna de Bruno), de la más reciente a la más antigua.
        String p0Raw = mvc.perform(get("/api/gestopago/pagos/historial?page=0&size=4")
                .header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(7))
            .andExpect(jsonPath("datos.totalPaginas").value(2))
            .andExpect(jsonPath("datos.contenido.length()").value(4))
            .andExpect(jsonPath("datos.contenido[0].id").value(unknownA.toString()))
            .andExpect(jsonPath("datos.contenido[0].estado").value("UNKNOWN"))
            .andExpect(jsonPath("datos.contenido[0].tipoDocumento").value("OPERACION_PENDIENTE"))
            .andExpect(jsonPath("datos.contenido[0].leyenda").value("Operación pendiente de confirmación — no acredita un pago confirmado"))
            .andExpect(jsonPath("datos.contenido[0].requiereRevisionManual").value(true))
            .andExpect(jsonPath("datos.contenido[0].capturadoEn").value(nullValue()))
            .andExpect(jsonPath("datos.contenido[1].id").value(processingA.toString()))
            .andExpect(jsonPath("datos.contenido[1].tipoDocumento").value("OPERACION_EN_PROCESO"))
            .andExpect(jsonPath("datos.contenido[3].id").value(failedA.toString()))
            .andExpect(jsonPath("datos.contenido[3].leyenda").value("Constancia de intento — no acredita un pago"))
            .andExpect(jsonPath("datos.contenido[3].folioProveedorIdTx").value(nullValue()))
            .andReturn().getResponse().getContentAsString();
        assertFalse(p0Raw.contains("v1.cifrado"));
        assertFalse(p0Raw.contains("payload"));
        assertFalse(p0Raw.contains("evidencia"));
        assertFalse(p0Raw.contains("200000000000001"), "no debe filtrarse operación de otro cliente");

        mvc.perform(get("/api/gestopago/pagos/historial?page=1&size=4")
                .header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.contenido.length()").value(3))
            .andExpect(jsonPath("datos.contenido[0].id").value(capReciente.toString()))
            .andExpect(jsonPath("datos.contenido[2].id").value(capAntigua.toString()));

        // Filtros por estado
        mvc.perform(get("/api/gestopago/pagos/historial?estado=CAPTURED").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(3))
            .andExpect(jsonPath("datos.contenido[0].id").value(capReciente.toString()))
            .andExpect(jsonPath("datos.contenido[0].tipoDocumento").value("COMPROBANTE_PAGO"))
            .andExpect(jsonPath("datos.contenido[0].leyenda").value("Comprobante de pago"))
            .andExpect(jsonPath("datos.contenido[0].referenciaEnmascarada").value("••••4321"))
            .andExpect(jsonPath("datos.contenido[0].folioProveedorIdTx").value("TX-9001"))
            .andExpect(jsonPath("datos.contenido[1].folioProveedorIdTx").value(nullValue()));
        mvc.perform(get("/api/gestopago/pagos/historial?estado=failed").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(1))
            .andExpect(jsonPath("datos.contenido[0].id").value(failedA.toString()));
        mvc.perform(get("/api/gestopago/pagos/historial?estado=PENDIENTE").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(3));
        mvc.perform(get("/api/gestopago/pagos/historial?estado=UNKNOWN").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(1));

        // Filtro por fechas (inclusivo)
        mvc.perform(get("/api/gestopago/pagos/historial?desde=2026-11-20&hasta=2026-11-20").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(1))
            .andExpect(jsonPath("datos.contenido[0].id").value(capAntigua.toString()));
        mvc.perform(get("/api/gestopago/pagos/historial?desde=2026-11-21&estado=CAPTURED").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.totalElementos").value(2));

        // Detalle de cada estado propio
        mvc.perform(get("/api/gestopago/pagos/historial/" + capReciente).header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.estado").value("CAPTURED"))
            .andExpect(jsonPath("datos.referenciaInternaUpc").value("100000000000001"))
            .andExpect(jsonPath("datos.referenciaEnmascarada").value("••••4321"))
            .andExpect(jsonPath("datos.capturadoEn").exists());
        mvc.perform(get("/api/gestopago/pagos/historial/" + failedA).header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.tipoDocumento").value("CONSTANCIA_INTENTO"))
            .andExpect(jsonPath("datos.leyenda").value("Constancia de intento — no acredita un pago"))
            .andExpect(jsonPath("datos.capturadoEn").value(nullValue()));
        mvc.perform(get("/api/gestopago/pagos/historial/" + unknownA).header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.tipoDocumento").value("OPERACION_PENDIENTE"))
            .andExpect(jsonPath("datos.leyenda").value("Operación pendiente de confirmación — no acredita un pago confirmado"));
        for (UUID enProceso : new UUID[]{reservedA, processingA}) {
            mvc.perform(get("/api/gestopago/pagos/historial/" + enProceso).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("datos.tipoDocumento").value("OPERACION_EN_PROCESO"));
        }
        mvc.perform(get("/api/gestopago/pagos/historial/" + capMedia).header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.folioProveedorIdTx").value(nullValue()))
            .andExpect(jsonPath("datos.referenciaEnmascarada").value(nullValue()));

        // Acceso cruzado en TODOS los estados -> 404 RECURSO_NO_ENCONTRADO (sin distinguir inexistente)
        for (UUID ajena : new UUID[]{capturedB, failedB, unknownB, UUID.randomUUID()}) {
            mvc.perform(get("/api/gestopago/pagos/historial/" + ajena).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("codigo").value("RECURSO_NO_ENCONTRADO"));
        }
        mvc.perform(get("/api/gestopago/pagos/historial/" + failedB).header("Authorization", "Bearer " + tokenB))
            .andExpect(status().isOk())
            .andExpect(jsonPath("datos.id").value(failedB.toString()));

        // Validación de parámetros
        for (String invalido : new String[]{"page=-1", "size=51", "estado=PAGADO", "desde=2026-13-40", "hasta=ayer", "desde=2026-11-22&hasta=2026-11-21"}) {
            mvc.perform(get("/api/gestopago/pagos/historial?" + invalido).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("codigo").value("VALIDACION"));
        }

        // Sin token o tras logout -> 401 NO_AUTENTICADO
        mvc.perform(get("/api/gestopago/pagos/historial")).andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/logout").header("Authorization", "Bearer " + tokenA)).andExpect(status().isNoContent());
        mvc.perform(get("/api/gestopago/pagos/historial").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("codigo").value("NO_AUTENTICADO"));
    }
}
