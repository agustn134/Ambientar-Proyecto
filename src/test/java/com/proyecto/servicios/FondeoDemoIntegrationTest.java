package com.proyecto.servicios;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.config.*;
import com.proyecto.servicios.controller.*;
import com.proyecto.servicios.repositorys.fondeo.FondeoDemoRepository;
import com.proyecto.servicios.security.FondeoDemoRateLimiter;
import com.proyecto.servicios.security.SecurityErrorHandler;
import com.proyecto.servicios.security.UsuarioJwtValidator;
import com.proyecto.servicios.service.*;
import com.proyecto.servicios.service.fondeo.FondeoDemoService;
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
import java.util.concurrent.*;
import java.util.UUID;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.transaction.PlatformTransactionManager;
import com.proyecto.servicios.repositorys.gestopago.PagoRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integración H2 del fondeo administrativo de demostración. Verifica autorización por rol +
 * permiso explícito (no solo el token), idempotencia, concurrencia, límites de importe,
 * separación de estados de cuenta y acceso cruzado. No sustituye las pruebas de
 * {@code FondeoDemoServiceUnitTest} (que cubren el flag deshabilitado sin Spring).
 */
@SpringBootTest(classes = FondeoDemoIntegrationTest.Config.class, properties = {
    "spring.datasource.url=jdbc:h2:mem:fondeo_demo;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=15000",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.flyway.enabled=false",
    "security.jwt.secret=MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=",
    "auth.otp.buzon-local-pruebas=true",
    "fondeo.demo.habilitado=true",
    "fondeo.demo.monto-maximo=500.00"
})
@AutoConfigureMockMvc
class FondeoDemoIntegrationTest {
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
        FondeoDemoRepository.class, FondeoDemoService.class, FondeoDemoController.class,
        FondeoDemoRateLimiter.class,
        com.proyecto.servicios.service.gestion.GestionRolesService.class,
        com.proyecto.servicios.service.gestion.RestablecimientoPasswordService.class,
        com.proyecto.servicios.repositorys.gestion.RestablecimientoPasswordRepository.class,
        com.proyecto.servicios.controller.gestion.GestionRolesController.class,
        com.proyecto.servicios.controller.gestion.RestablecimientoController.class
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
        Object postalPrueba() { return new Object(); }
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcTemplate sql;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired OtpCorreoService otpCorreo;
    @Autowired FondeoDemoRepository abonos;
    @Autowired @Qualifier("sfDatasource") DataSource dataSource;
    @Autowired @Qualifier("sfTransactionManager") PlatformTransactionManager transactionManager;

    private long clienteA, usuarioA, cuentaA;
    private long clienteE, usuarioE;
    private long clienteB, usuarioB;
    private String tokenA, tokenE, tokenB;

    @BeforeEach
    void prepararDatos() throws Exception {
        otpCorreo.limpiarBuzonPruebas();
        sql.update("DELETE FROM pago_abonos_demo_reversiones");
        sql.update("DELETE FROM pago_abonos_demo");
        sql.update("DELETE FROM pago_movimientos");
        sql.update("DELETE FROM pago_eventos");
        sql.update("DELETE FROM pago_outbox");
        sql.update("DELETE FROM pago_correos_ticket");
        sql.update("DELETE FROM pago_operaciones");
        sql.update("DELETE FROM usuario_desafios_otp");
        sql.update("DELETE FROM usuario_sesiones_activas");
        sql.update("DELETE FROM auditoria_eventos");
        sql.update("DELETE FROM restablecimientos_password");
        sql.update("DELETE FROM pago_abonos_demo_reversiones");
        sql.update("DELETE FROM usuarios");
        sql.update("DELETE FROM cuentas");
        sql.update("DELETE FROM domicilios");
        sql.update("DELETE FROM clientes");

        String hash = passwordEncoder.encode("SoloPrueba2026!");

        clienteA = insertarCliente("Ana", "CAPP900101HMXABCA0", "CAPP900101AA1", "ana.fondeo@example.com");
        usuarioA = insertarUsuario(clienteA, "ana.fondeo@example.com", hash, "CLIENTE", false);
        cuentaA = insertarCuenta(clienteA, "00000000000000000301", "100.00", "ACTIVA");

        clienteE = insertarCliente("Eva", "EXPP900101MMXABCB0", "EXPP900101BB2", "eva.ejecutivo@example.com");
        usuarioE = insertarUsuario(clienteE, "eva.ejecutivo@example.com", hash, "EJECUTIVO", true);

        clienteB = insertarCliente("Bruno", "BAPP900102HMXBCBA0", "BAPP900102BB2", "bruno.fondeo@example.com");
        usuarioB = insertarUsuario(clienteB, "bruno.fondeo@example.com", hash, "CLIENTE", false);

        tokenA = autenticarUsuario("ana.fondeo@example.com", "SoloPrueba2026!");
        tokenE = autenticarUsuario("eva.ejecutivo@example.com", "SoloPrueba2026!");
        tokenB = autenticarUsuario("bruno.fondeo@example.com", "SoloPrueba2026!");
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

    private long insertarUsuario(long clienteId, String correo, String passwordHash, String rol, boolean permisoFondeo) {
        sql.update("INSERT INTO usuarios(cliente_id, correo, password_hash, rol, permiso_fondeo_demo) VALUES (?, ?, ?, ?, ?)",
                clienteId, correo, passwordHash, rol, permisoFondeo);
        return sql.queryForObject("SELECT id FROM usuarios WHERE correo = ?", Long.class, correo);
    }

    private long insertarCuenta(long clienteId, String numeroCuenta, String saldo, String estatus) {
        sql.update("INSERT INTO cuentas(cliente_id, numero_cuenta, saldo, estatus) VALUES (?, ?, ?, ?)",
                clienteId, numeroCuenta, new BigDecimal(saldo), estatus);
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

    private BigDecimal saldoActual(long cuentaId) {
        return sql.queryForObject("SELECT saldo FROM cuentas WHERE id=?", BigDecimal.class, cuentaId);
    }

    private String cuerpo(long cuentaId, String monto, String motivo, String referencia) {
        var n = mapper.createObjectNode().put("cuentaId", cuentaId).put("motivo", motivo);
        n.put("monto", new BigDecimal(monto));
        if (referencia != null) n.put("referencia", referencia);
        return n.toString();
    }

    @Test
    void clienteSinRolEjecutivoRecibe403AlIntentarFondearOListarClientes() throws Exception {
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenA)
                .header("Idempotency-Key", "k-cliente-1").contentType("application/json")
                .content(cuerpo(cuentaA, "50.00", "Intento no autorizado", null)))
            .andExpect(status().isForbidden());
        mvc.perform(post("/clientes/listar").header("Authorization", "Bearer " + tokenA)
                .contentType("application/json").content("{}"))
            .andExpect(status().isForbidden());
        assertEquals(new BigDecimal("100.00"), saldoActual(cuentaA));
    }

    @Test
    void rolEjecutivoSinPermisoExplicitoNoPuedeFondear() throws Exception {
        // Bruno es CLIENTE; se eleva solo el rol en BD (sin tocar el permiso) para probar que
        // el rol por sí solo no basta: el servicio exige el permiso explícito y activo.
        mvc.perform(post("/auth/logout").header("Authorization", "Bearer " + tokenB))
            .andExpect(status().isNoContent());
        sql.update("UPDATE usuarios SET rol='EJECUTIVO' WHERE id=?", usuarioB);
        String token = autenticarUsuario("bruno.fondeo@example.com", "SoloPrueba2026!");
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", "k-sin-permiso").contentType("application/json")
                .content(cuerpo(cuentaA, "50.00", "Sin permiso explícito", null)))
            .andExpect(status().isForbidden());
        assertEquals(new BigDecimal("100.00"), saldoActual(cuentaA));
    }

    @Test
    void ejecutivoAutorizadoRegistraAbonoValidoYAcreditaSaldoExactamenteUnaVez() throws Exception {
        String raw = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-abono-1").contentType("application/json")
                .content(cuerpo(cuentaA, "150.00", "Fondeo de demostración en clase", "DEMO-REF-0001")))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        JsonNode datos = mapper.readTree(raw).get("datos");
        assertEquals("DEMOSTRACION", datos.get("origen").asText());
        assertFalse(datos.get("referenciaEnmascarada").asText().contains("DEMO-REF"));
        assertTrue(datos.get("referenciaEnmascarada").asText().endsWith("0001"));
        assertEquals(new BigDecimal("250.00"), saldoActual(cuentaA));
        assertEquals(0, new BigDecimal("250.00").compareTo(datos.get("saldoDisponible").decimalValue()));

        // Cliente dueño ve su movimiento y el saldo actualizado; GestoPago nunca se llamó
        // (no hay cliente HTTP salvo el de este propio backend/H2 en esta prueba).
        String folio = datos.get("folio").asText();
        mvc.perform(get("/abonos/" + folio).header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk());
        mvc.perform(get("/abonos/me").header("Authorization", "Bearer " + tokenA))
            .andExpect(status().isOk());
    }

    @Test
    void mismaClaveYMismoContenidoDevuelvenElMismoAbonoSinDuplicarSaldo() throws Exception {
        String r1 = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-repeticion").contentType("application/json")
                .content(cuerpo(cuentaA, "75.00", "Repetición idéntica", null)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String folio1 = mapper.readTree(r1).get("datos").get("folio").asText();

        String r2 = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-repeticion").contentType("application/json")
                .content(cuerpo(cuentaA, "75.00", "Repetición idéntica", null)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertEquals(folio1, mapper.readTree(r2).get("datos").get("folio").asText());
        assertEquals(new BigDecimal("175.00"), saldoActual(cuentaA));
    }

    @Test
    void mismaClaveConContenidoDistintoDaConflictoSinAlterarSaldo() throws Exception {
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-conflicto").contentType("application/json")
                .content(cuerpo(cuentaA, "60.00", "Primer contenido", null)))
            .andExpect(status().isOk());
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-conflicto").contentType("application/json")
                .content(cuerpo(cuentaA, "90.00", "Contenido distinto", null)))
            .andExpect(status().isConflict());
        assertEquals(new BigDecimal("160.00"), saldoActual(cuentaA));
    }

    @Test
    void cuentaInactivaImporteInvalidoOQueExcedeElLimiteSeRechazanSinModificarSaldo() throws Exception {
        long cuentaInactiva = insertarCuenta(clienteA, "00000000000000000399", "50.00", "INACTIVA");
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-inactiva").contentType("application/json")
                .content(cuerpo(cuentaInactiva, "20.00", "Cuenta inactiva", null)))
            .andExpect(status().isUnprocessableEntity());
        assertEquals(new BigDecimal("50.00"), saldoActual(cuentaInactiva));

        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-escala").contentType("application/json")
                .content(cuerpo(cuentaA, "10.123", "Tres decimales", null)))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-excede").contentType("application/json")
                .content(cuerpo(cuentaA, "999.00", "Excede el tope", null)))
            .andExpect(status().isUnprocessableEntity());
        assertEquals(new BigDecimal("100.00"), saldoActual(cuentaA));
    }

    @Test
    void referenciaYaAcreditadaNoPuedeRegistrarseDeNuevoConOtraClave() throws Exception {
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-ref-1").contentType("application/json")
                .content(cuerpo(cuentaA, "30.00", "Primer comprobante", "COMPROBANTE-77")))
            .andExpect(status().isOk());
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-ref-2").contentType("application/json")
                .content(cuerpo(cuentaA, "30.00", "Mismo comprobante, otra clave", "COMPROBANTE-77")))
            .andExpect(status().isConflict());
        assertEquals(new BigDecimal("130.00"), saldoActual(cuentaA));
    }

    @Test
    void dobleEnvioConcurrenteConLaMismaClaveNoDuplicaElAbono() throws Exception {
        var listo = new CountDownLatch(2);
        var salida = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(2);
        Callable<Integer> envio = () -> {
            listo.countDown();
            salida.await(5, TimeUnit.SECONDS);
            return mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                    .header("Idempotency-Key", "k-concurrente").contentType("application/json")
                    .content(cuerpo(cuentaA, "45.00", "Doble clic simultáneo", null)))
                .andReturn().getResponse().getStatus();
        };
        var f1 = pool.submit(envio);
        var f2 = pool.submit(envio);
        listo.await(5, TimeUnit.SECONDS);
        salida.countDown();
        int s1 = f1.get(10, TimeUnit.SECONDS), s2 = f2.get(10, TimeUnit.SECONDS);
        pool.shutdown();
        assertTrue(s1 == 200 && s2 == 200, "ambas respuestas deben ser 200 (misma operación recuperada)");
        assertEquals(new BigDecimal("145.00"), saldoActual(cuentaA), "el importe se acredita una sola vez");
        Long total = sql.queryForObject(
                "SELECT count(*) FROM pago_abonos_demo WHERE ejecutivo_usuario_id=? AND idempotencia='k-concurrente'",
                Long.class, usuarioE);
        assertEquals(1L, total);
    }

    @Test
    void clienteSoloConsultaSusPropiosAbonosNoLosDeUnTercero() throws Exception {
        String raw = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-ajeno").contentType("application/json")
                .content(cuerpo(cuentaA, "20.00", "Abono de Ana", null)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String folio = mapper.readTree(raw).get("datos").get("folio").asText();
        mvc.perform(get("/abonos/" + folio).header("Authorization", "Bearer " + tokenB))
            .andExpect(status().isNotFound());
    }

    @Test
    void tokenRevocadoOExpiradoNoPermiteFondear() throws Exception {
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer token-invalido-o-vencido")
                .header("Idempotency-Key", "k-token-malo").contentType("application/json")
                .content(cuerpo(cuentaA, "20.00", "Token inválido", null)))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void entradasConScriptSeMuestranComoTextoLiteralEnLosDatosGuardados() throws Exception {
        String payload = "<script>alert(1)</script>";
        String raw = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-xss").contentType("application/json")
                .content(cuerpo(cuentaA, "15.00", payload, null)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        // El JSON serializa el motivo literal (texto), nunca lo ejecuta ni lo reinterpreta;
        // la prueba de renderizado seguro en HTML vive en frontend_web (ver tests/*.test.mjs).
        assertEquals(payload, mapper.readTree(raw).get("datos").get("motivo").asText());
    }

    @Test
    void respuestaDeErrorNuncaIncluyeSecretosNiTrazasInternas() throws Exception {
        String raw = mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "k-error-1").contentType("application/json")
                .content(cuerpo(999999L, "20.00", "Cuenta inexistente", null)))
            .andExpect(status().isNotFound())
            .andReturn().getResponse().getContentAsString();
        assertFalse(raw.toLowerCase().contains("exception"));
        assertFalse(raw.toLowerCase().contains("stacktrace"));
        assertFalse(raw.contains("SoloPrueba2026!"));
    }

    @Test
    void carreraDirectaMismaClaveEntreCuentasRevierteLaCuentaPerdedora() throws Exception {
        long otra = insertarCuenta(clienteB, "00000000000000000388", "100.00", "ACTIVA");
        var inicio = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Boolean> a = () -> registrarEnCarrera(inicio, cuentaA, "huella-a");
            Callable<Boolean> b = () -> registrarEnCarrera(inicio, otra, "huella-b");
            var f1 = pool.submit(a);
            var f2 = pool.submit(b);
            inicio.countDown();
            assertNotEquals(f1.get(15, TimeUnit.SECONDS), f2.get(15, TimeUnit.SECONDS));
        }
        assertEquals(new BigDecimal("225.00"), saldoActual(cuentaA).add(saldoActual(otra)));
        assertEquals(1L, sql.queryForObject("SELECT count(*) FROM pago_abonos_demo", Long.class));
        assertEquals(1L, sql.queryForObject("SELECT count(*) FROM cuentas WHERE saldo_demostracion", Long.class));
    }

    private boolean registrarEnCarrera(CountDownLatch inicio, long cuenta, String huella) throws Exception {
        inicio.await(5, TimeUnit.SECONDS);
        try {
            abonos.registrar(usuarioE, cuenta, "clave-carrera-entre-cuentas", huella,
                    new BigDecimal("25.00"), "Carrera controlada", null, UUID.randomUUID());
            return true;
        } catch (com.proyecto.servicios.exception.FondeoDemoException ex) {
            assertEquals("IDEMPOTENCIA_CONFLICTO", ex.getCodigo());
            return false;
        }
    }

    @Test
    void falloAlGuardarMovimientoRevierteSaldoYMarcaDemostracion() {
        // La FK provoca el fallo después del UPDATE: no debe quedar saldo ni marca parcial.
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () ->
            abonos.registrar(-999L, cuentaA, "clave-rollback", "huella", new BigDecimal("25.00"),
                    "Prueba de rollback", null, UUID.randomUUID()));
        assertEquals(new BigDecimal("100.00"), saldoActual(cuentaA));
        assertFalse(sql.queryForObject("SELECT saldo_demostracion FROM cuentas WHERE id=?", Boolean.class, cuentaA));
        assertEquals(0L, sql.queryForObject("SELECT count(*) FROM pago_abonos_demo", Long.class));
    }

    @Test
    void fondosFicticiosPersistenIdentificadosYElWorkerRealNoAutorizaHttp() {
        abonos.registrar(usuarioE, cuentaA, "clave-marca-demo", "huella", new BigDecimal("25.00"),
                "Dinero ficticio", null, UUID.randomUUID());
        assertTrue(sql.queryForObject("SELECT saldo_demostracion FROM cuentas WHERE id=?", Boolean.class, cuentaA));
        UUID pago = insertarOperacion("PROCESSING");
        UUID owner = UUID.randomUUID();
        sql.update("UPDATE cuentas SET saldo_reservado=10 WHERE id=?", cuentaA);
        sql.update("INSERT INTO pago_outbox(pago_id,owner,lease_hasta) VALUES(?,?,?)", pago, owner,
                Timestamp.valueOf(LocalDateTime.now().plusMinutes(5)));
        // Nuevo repositorio: la marca no depende de memoria ni del flag de fondeo.
        var real = new PagoRepository(dataSource, transactionManager);
        assertFalse(real.comenzarHttp(new PagoRepository.Trabajo(pago, owner, false, "cifrado-no-utilizado", new BigDecimal("10.00"))));
        assertFalse(real.comenzarHttp(new PagoRepository.Trabajo(pago, owner, false, "cifrado-no-utilizado", new BigDecimal("10.00"))));
        assertNull(sql.queryForObject("SELECT enviado_en FROM pago_operaciones WHERE id=?", Timestamp.class, pago));
        assertEquals("FAILED", sql.queryForObject("SELECT estado FROM pago_operaciones WHERE id=?", String.class, pago));
        assertEquals(new BigDecimal("125.00"), saldoActual(cuentaA));
        assertEquals(new BigDecimal("0.00"), sql.queryForObject("SELECT saldo_reservado FROM cuentas WHERE id=?", BigDecimal.class, cuentaA));
        assertEquals(1L, sql.queryForObject("SELECT count(*) FROM pago_movimientos WHERE pago_id=? AND tipo='LIBERACION'", Long.class, pago));
    }

    @Test
    void noSeFondeaMientrasHayUnPagoRealPendiente() throws Exception {
        insertarOperacion("UNKNOWN");
        mvc.perform(post("/ejecutivo/abonos").header("Authorization", "Bearer " + tokenE)
                .header("Idempotency-Key", "clave-pago-pendiente").contentType("application/json")
                .content(cuerpo(cuentaA, "20.00", "No mezclar saldos", null)))
            .andExpect(status().isConflict());
        assertEquals(new BigDecimal("100.00"), saldoActual(cuentaA));
        assertFalse(sql.queryForObject("SELECT saldo_demostracion FROM cuentas WHERE id=?", Boolean.class, cuentaA));
    }

    private String permisos(long objetivo, String rol, boolean gestor) {
        return mapper.createObjectNode().put("usuarioId",objetivo).put("rol",rol)
            .put("permisoEdicionClientes",false).put("permisoHistorialAjeno",false)
            .put("permisoFondeoDemo",false).put("permisoRestablecimiento",false)
            .put("permisoGestionRoles",gestor).put("permisoConsultaClientes",false).toString();
    }

    @Test void administracionExigePermisoExplicitoYNoPermiteAutopromocion() throws Exception {
        mvc.perform(post("/ejecutivo/usuarios/permisos").header("Authorization","Bearer "+tokenA)
            .contentType("application/json").content(permisos(usuarioB,"EJECUTIVO",true))).andExpect(status().isForbidden());
        mvc.perform(post("/ejecutivo/usuarios/permisos").header("Authorization","Bearer "+tokenE)
            .contentType("application/json").content(permisos(usuarioB,"EJECUTIVO",true))).andExpect(status().isForbidden());
        sql.update("UPDATE usuarios SET permiso_gestion_roles=TRUE WHERE id=?",usuarioE);
        mvc.perform(post("/ejecutivo/usuarios/permisos").header("Authorization","Bearer "+tokenE)
            .contentType("application/json").content(permisos(usuarioE,"EJECUTIVO",true))).andExpect(status().isForbidden());
        assertEquals("CLIENTE",sql.queryForObject("SELECT rol FROM usuarios WHERE id=?",String.class,usuarioB));
    }

    @Test void cambiarRolRevocaSesionYRechazaPermisosAdministrativosEnCliente() throws Exception {
        sql.update("UPDATE usuarios SET permiso_gestion_roles=TRUE WHERE id=?",usuarioE);
        mvc.perform(post("/ejecutivo/usuarios/permisos").header("Authorization","Bearer "+tokenE)
            .contentType("application/json").content(permisos(usuarioB,"CLIENTE",true))).andExpect(status().isBadRequest());
        mvc.perform(post("/ejecutivo/usuarios/permisos").header("Authorization","Bearer "+tokenE)
            .contentType("application/json").content(permisos(usuarioB,"EJECUTIVO",true))).andExpect(status().isOk());
        mvc.perform(get("/auth/me").header("Authorization","Bearer "+tokenB)).andExpect(status().isUnauthorized());
        assertEquals(1L,sql.queryForObject("SELECT count(*) FROM auditoria_eventos WHERE accion='ASIGNAR_ROL_PERMISOS'",Long.class));
    }

    @Test void degradacionesCruzadasConcurrentesNoEliminanUltimoGestor() throws Exception {
        sql.update("UPDATE usuarios SET rol='EJECUTIVO',permiso_gestion_roles=TRUE WHERE id IN (?,?)",usuarioE,usuarioB);
        var servicio = new java.util.concurrent.atomic.AtomicReference<com.proyecto.servicios.service.gestion.GestionRolesService>();
        servicio.set(context.getBean(com.proyecto.servicios.service.gestion.GestionRolesService.class));
        var pool=Executors.newFixedThreadPool(2);
        var salida=new CountDownLatch(1);
        java.util.function.BiFunction<Long,Long,Callable<Boolean>> llamada=(actor,objetivo)->()->{
            salida.await();
            try { servicio.get().asignar(mapper.readValue(permisos(objetivo,"CLIENTE",false),com.proyecto.servicios.model.gestion.AsignarRolPermisosRequest.class),actor); return true; }
            catch(org.springframework.security.access.AccessDeniedException | com.proyecto.servicios.exception.GestionException ex) { return false; }
        };
        try {
            var a=pool.submit(llamada.apply(usuarioE,usuarioB));var b=pool.submit(llamada.apply(usuarioB,usuarioE));salida.countDown();
            assertNotEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
            assertEquals(1L,sql.queryForObject("SELECT count(*) FROM usuarios WHERE activo AND rol='EJECUTIVO' AND permiso_gestion_roles",Long.class));
        } finally { pool.shutdownNow(); }
    }

    @Autowired org.springframework.context.ApplicationContext context;

    @Test void recuperacionNoEnumeraUsuariosYGuardaSoloHash() throws Exception {
        for(String correo:new String[]{"ana.fondeo@example.com","inexistente@example.com"}) {
            mvc.perform(post("/auth/restablecimiento/solicitar").contentType("application/json")
                .content(mapper.createObjectNode().put("correo",correo).toString())).andExpect(status().isAccepted());
        }
        String secreto=otpCorreo.obtenerUltimoCodigoParaPruebas("reset:ana.fondeo@example.com");
        assertNotNull(secreto);
        assertNotEquals(secreto,sql.queryForObject("SELECT token_hash FROM restablecimientos_password",String.class));
        assertEquals(64,sql.queryForObject("SELECT token_hash FROM restablecimientos_password",String.class).length());
    }

    @Test void recuperacionUnSoloUsoCambiaPasswordYRevocaSesion() throws Exception {
        context.getBean(com.proyecto.servicios.service.gestion.RestablecimientoPasswordService.class).solicitarPublico("ana.fondeo@example.com");
        String secreto=otpCorreo.obtenerUltimoCodigoParaPruebas("reset:ana.fondeo@example.com");
        String body=mapper.createObjectNode().put("token",secreto).put("passwordNueva","OtraSegura2026!").toString();
        mvc.perform(post("/auth/restablecimiento/completar").contentType("application/json").content(body)).andExpect(status().isNoContent());
        mvc.perform(post("/auth/restablecimiento/completar").contentType("application/json").content(body)).andExpect(status().isConflict());
        mvc.perform(get("/auth/me").header("Authorization","Bearer "+tokenA)).andExpect(status().isUnauthorized());
        assertTrue(passwordEncoder.matches("OtraSegura2026!",sql.queryForObject("SELECT password_hash FROM usuarios WHERE id=?",String.class,usuarioA)));
        assertFalse(sql.queryForObject("SELECT activa FROM usuario_sesiones_activas WHERE usuario_id=?",Boolean.class,usuarioA));
    }

    @Test void recuperacionExpiradaConservaIntentoSinCambiarPassword() throws Exception {
        context.getBean(com.proyecto.servicios.service.gestion.RestablecimientoPasswordService.class).solicitarPublico("bruno.fondeo@example.com");
        String secreto=otpCorreo.obtenerUltimoCodigoParaPruebas("reset:bruno.fondeo@example.com");
        sql.update("UPDATE restablecimientos_password SET expira_en=?",Timestamp.valueOf(LocalDateTime.now().minusMinutes(1)));
        mvc.perform(post("/auth/restablecimiento/completar").contentType("application/json")
            .content(mapper.createObjectNode().put("token",secreto).put("passwordNueva","OtraSegura2026!").toString())).andExpect(status().isGone());
        assertEquals(1,sql.queryForObject("SELECT intentos FROM restablecimientos_password",Integer.class));
        assertTrue(passwordEncoder.matches("SoloPrueba2026!",sql.queryForObject("SELECT password_hash FROM usuarios WHERE id=?",String.class,usuarioB)));
    }

    @Test void recuperacionConcurrenteSoloPermiteUnCambio() throws Exception {
        var servicio=context.getBean(com.proyecto.servicios.service.gestion.RestablecimientoPasswordService.class);
        servicio.solicitarPublico("eva.ejecutivo@example.com");
        String secreto=otpCorreo.obtenerUltimoCodigoParaPruebas("reset:eva.ejecutivo@example.com");
        var pool=Executors.newFixedThreadPool(2);var inicio=new CountDownLatch(1);
        Callable<Boolean> tarea=()->{inicio.await();try{
            servicio.completarPublico(new com.proyecto.servicios.model.gestion.CompletarRestablecimientoRequest(secreto,"OtraSegura2026!"));return true;
        }catch(com.proyecto.servicios.exception.GestionException ex){return false;}};
        try {var a=pool.submit(tarea);var b=pool.submit(tarea);inicio.countDown();
            assertNotEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
            assertEquals(1,sql.queryForObject("SELECT version_token FROM usuarios WHERE id=?",Integer.class,usuarioE));
        } finally{pool.shutdownNow();}
    }

    @Test void reversionNoUsaReservasNiPermiteRepetirConOtraClave() {
        var abono=abonos.registrar(usuarioE,cuentaA,"abono-reserva","huella",new BigDecimal("200.00"),"Demostracion",null,UUID.randomUUID());
        sql.update("UPDATE cuentas SET saldo_reservado=250 WHERE id=?",cuentaA);
        assertThrows(com.proyecto.servicios.exception.FondeoDemoException.class,()->abonos.revertir(usuarioE,abono.folio(),"r1","h1","Correccion",UUID.randomUUID()));
        assertEquals(new BigDecimal("300.00"),saldoActual(cuentaA));
        assertEquals(new BigDecimal("250.00"),sql.queryForObject("SELECT saldo_reservado FROM cuentas WHERE id=?",BigDecimal.class,cuentaA));
        sql.update("UPDATE cuentas SET saldo_reservado=0 WHERE id=?",cuentaA);
        abonos.revertir(usuarioE,abono.folio(),"r1","h1","Correccion",UUID.randomUUID());
        assertThrows(com.proyecto.servicios.exception.FondeoDemoException.class,()->abonos.revertir(usuarioE,abono.folio(),"r2","h2","Correccion",UUID.randomUUID()));
        assertEquals(new BigDecimal("100.00"),saldoActual(cuentaA));
        assertEquals(1L,sql.queryForObject("SELECT count(*) FROM auditoria_eventos WHERE accion='REVERTIR_ABONO_DEMO'",Long.class));
    }

    @Test void reversionConcurrenteDevuelveMismoFolioSinDescontarDosVeces() throws Exception {
        var abono=abonos.registrar(usuarioE,cuentaA,"abono-reversion","huella",new BigDecimal("200.00"),"Demostracion",null,UUID.randomUUID());
        sql.update("UPDATE cuentas SET saldo=200 WHERE id=?",cuentaA);
        var pool=Executors.newFixedThreadPool(2);var inicio=new CountDownLatch(1);
        Callable<UUID> tarea=()->{inicio.await();return abonos.revertir(usuarioE,abono.folio(),"misma-reversion","misma-huella","Correccion",UUID.randomUUID()).folio();};
        try {
            var a=pool.submit(tarea);var b=pool.submit(tarea);inicio.countDown();
            assertEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
            assertEquals(new BigDecimal("0.00"),saldoActual(cuentaA));
            assertEquals(1L,sql.queryForObject("SELECT count(*) FROM pago_abonos_demo_reversiones",Long.class));
            assertTrue(sql.queryForObject("SELECT saldo_demostracion FROM cuentas WHERE id=?",Boolean.class,cuentaA));
        } finally { pool.shutdownNow(); }
    }

    @Test void capturaConfirmadaEncolaUnSoloTicketAunqueLaRespuestaSeRepita() {
        UUID id=insertarOperacion("PROCESSING"),owner=UUID.randomUUID();
        sql.update("UPDATE cuentas SET saldo_reservado=10 WHERE id=?",cuentaA);
        sql.update("UPDATE pago_operaciones SET legend_producto='Conserva tu comprobante' WHERE id=?",id);
        var repo=new PagoRepository(dataSource,transactionManager);
        var tarea=new PagoRepository.Trabajo(id,owner,false,"cifrado-no-utilizado",new BigDecimal("10.00"));
        repo.finalizar(tarea,com.proyecto.servicios.model.gestopago.pago.PagoDtos.Estado.CAPTURED,"01","99",null);
        repo.finalizar(tarea,com.proyecto.servicios.model.gestopago.pago.PagoDtos.Estado.CAPTURED,"01","99",null);
        assertEquals(new BigDecimal("90.00"),saldoActual(cuentaA));
        assertEquals(1L,sql.queryForObject("SELECT count(*) FROM pago_correos_ticket WHERE pago_id=?",Long.class,id));
        var ticket=new com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository(dataSource).leer(id);
        assertEquals("Conserva tu comprobante",ticket.leyenda());assertEquals("ana.fondeo@example.com",ticket.correo());
    }

    private UUID insertarOperacion(String estado) {
        UUID id = UUID.randomUUID();
        sql.update("""
            INSERT INTO pago_operaciones(id,cliente_id,usuario_id,cuenta_id,idempotencia,huella,monto,estado,
                upc,id_servicio,id_producto,catalogo_version,payload_cifrado)
            VALUES(?,?,?,?,?,'huella',10,?,'000000000000001',1,1,CURRENT_TIMESTAMP,'prueba')
            """, id, clienteA, usuarioA, cuentaA, "operacion-controlada", estado);
        return id;
    }
}
