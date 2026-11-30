# Registro de Ejecución · Unidad II (GestoPago Web y Android)

Registro local de artefactos no sensibles, decisiones técnicas, verificaciones y pendientes por paso.

## Checklist de tareas (Unidad II)

- [x] **Paso 1 — Preparar proyecto y sistema Stitch** (`feat/unidad2-ecosistema-gestopago`)
- [x] **M1 — Identidad compartida** (`feat/auth-2fa-sesion-unica`)
- [x] **M2 — Catálogo** (`feat/catalogo-productos`)
- [x] **M3 — Compra** (`feat/flujo-compra`)
- [x] **M4 — Historial** (`feat/historial-exitosas`)
- [x] **M5 — Seguridad y accesibilidad** (`feat/ui-stitch-flutter`)
- [x] **Paso 7 — Web responsive y PWA** (`feat/ui-stitch-flutter`)

---

## Paso 1 · Preparar proyecto y sistema Stitch

- **Rama**: `feat/unidad2-ecosistema-gestopago`
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Proyecto (`create_project`) | `13257116909146166559` (`projects/13257116909146166559`) | `title: "gpago_app"`, `projectType: "PROJECT_DESIGN"`, `visibility: "PRIVATE"`, `origin: "MCP"` |
| Documento `DESIGN.md` (`upload_design_md`) | `6068490995783785941` (`projects/13257116909146166559/screens/6068490995783785941`) | `screenType: "DOCUMENT"`, instancia `390x884` (`MOBILE`), archivo `projects/13257116909146166559/files/6068490995783784784` |
| Sistema de diseño (`create_design_system_from_design_md`) | `eddf451ce6d448f6b71732cacd8cb8c3` (`assets/eddf451ce6d448f6b71732cacd8cb8c3`) | `displayName: "GPago"`, `version: "1"`, `colorMode: "LIGHT"`, `deviceType: "MOBILE"`, `colorVariant: "FIDELITY"` |

### Saldo y control de créditos Stitch

- **Referencia inicial**: `0/400` créditos consumidos (indicado en `docs/GRAVITY_TASKS.md`).
- **Operaciones ejecutadas**: `list_projects`, `create_project`, `upload_design_md`, `create_design_system_from_design_md`, `get_project`, `list_screens`, `list_design_systems`.
- **Pantallas generadas**: `0` (`generate_screen_from_text` y `generate_variants` no fueron invocados; todos los créditos de generación quedan reservados para M1–M5).
- **Observación de herramienta**: el servidor MCP de Stitch no expone un endpoint de consulta numérica de saldo/cuota de créditos; confirmar visualmente en la UI de Stitch antes de generar pantallas en M1/M2.

### Validación de tokens y cuatro estados (`gpago_app/DESIGN.md` → `assets/eddf451ce6d448f6b71732cacd8cb8c3`)

Validado en la respuesta de `stitch:list_design_systems` (`namedColors`, `theme.typography`, `manifestJson`):

| Categoría | Token en Stitch | Valor verificado | Uso |
|---|---|---|---|
| Base | `canvas` | `#F4F7FB` | Fondo |
| Base | `surface` | `#FFFFFF` | Tarjetas y diálogo |
| Base | `primary` | `#17449E` | CTA y enlaces con texto blanco |
| Base | `primary-pressed` | `#103378` | CTA presionado |
| Base | `ink` | `#14233B` | Texto principal |
| Base | `muted` | `#45566E` | Texto secundario |
| Base | `outline` | `#62738C` | Límites funcionales y foco visible |
| Estado 1 (Exitosa / `CAPTURED`) | `success-ink` / `success-bg` | `#166534` / `#DCFCE7` | Capturada; icono check |
| Estado 2 (Rechazada / `FAILED`) | `rejected-ink` / `rejected-bg` | `#991B1B` / `#FEE2E2` | Rechazada; icono prohibición |
| Estado 3 (Pendiente / `RESERVED`, `PROCESSING`, `UNKNOWN`) | `pending-ink` / `pending-bg` | `#854D0E` / `#FEF3C7` | Pendiente; icono reloj |
| Estado 4 (Error de comunicación / Timeout-Red) | `network-ink` / `network-bg` | `#5B21B6` / `#EDE9FE` | Error de comunicación; icono red desconectada |

Tipografía y métricas verificadas en el sistema:
- `headline-lg` (28px/36px, 600, Roboto), `headline-md` (20px/28px, 600, Roboto), `body-md` (16px/24px, 400, Roboto), `help` (14px/20px, 400, Roboto), `amount` (32px/40px, 700, Roboto), `folio` (14px/20px, 400, JetBrains Mono).
- Espaciado base 4 (`space-xs` 0.25rem a `space-2xl` 2rem, `gutter`/`margin` 1rem) y radios (`DEFAULT` 0.5rem, `md` 0.75rem, `lg` 1rem).

### Decisiones técnicas

1. **Creación e inspección previa**: `list_projects` mostró únicamente 2 proyectos existentes (`Aura Café App` y `Aroma del Bajío App`); al no existir `gpago_app`, se creó con `create_project` y se vinculó con `gpago_app/DESIGN.md` codificado en UTF-8 Base64 sin datos sensibles.
2. **Reserva estricta de créditos**: no se generaron pantallas ni variantes en este paso, dejando solo el artefacto documental `DESIGN.md` (`screenType: DOCUMENT`) y el sistema de diseño `GPago`.
3. **Protección de secretos e higiene Git**: se incorpora el cambio en `.gitignore` raíz (`.env`, `.env.*`, `!.env.example`). Se verificó con `git status --ignored -s` que `gpago_app/.env`, `.dart_tool/`, `build/`, `.gradle/` y artefactos de IDE quedan ignorados.
4. **Incorporación de `gpago_app`**: el prototipo base de Flutter (`gpago_app/`) permanece sin seguimiento en esta rama para ser incorporado explícitamente en el inicio de M1 (`feat/auth-2fa-sesion-unica`) conforme a `docs/GRAVITY_TASKS.md`.

### Pruebas y comprobaciones realizadas

- Lectura íntegra y conversión Base64 UTF-8 de `gpago_app/DESIGN.md`.
- Ejecución exitosa en Stitch de `create_project`, `upload_design_md` y `create_design_system_from_design_md` (`deviceType: MOBILE`).
- Verificación post-creación mediante `get_project`, `list_screens` y `list_design_systems`, confirmando tokens de color, tipografía, espaciado y los 4 estados de operación.
- Verificación mediante `git status --ignored -s` y `git diff .gitignore` de ausencia de secretos rastreados y exclusión de `.env` / compilados.
- Sin cambios ni envíos a `main` ni a `origin`.

### Pendientes para los siguientes pasos

- **M2 (`feat/catalogo-productos`)**: listado, agrupación por `idCatTipoServicio`, detalle y disponibilidad con `GET /api/gestopago/productos` sin invocar endpoints de sincronización con cuota.
- **M3 (`feat/flujo-compra`)**: revisar e integrar motor financiero desde `revision/revision-respuestas-gestopago` (`ffafd58`), validar Flyway en base descartable e implementar compra idempotente con los 4 estados.
- **M4 (`feat/historial-exitosas`)**: endpoint paginado filtrado en servidor por propietario y estado `CAPTURED`, actualización de `docs/API_CONTRACTS.md` y vistas en `gpago_app/lib/`.
- **M5 y Web/PWA (`feat/ui-stitch-flutter`)**: endurecimiento transversal, CORS explícito, almacenamiento seguro de JWT, accesibilidad y creación de `frontend_web/` responsive/PWA sin gastar créditos extra de Stitch.

---

## M1 · Autenticación, OTP y sesión única

- **Rama**: `feat/auth-2fa-sesion-unica` (integrada en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch (M1)

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Pantalla secundaria representativa (`generate_screen_from_text`) | `8a6c751244c2493b9c5e16ab2b35077d` (`projects/13257116909146166559/screens/8a6c751244c2493b9c5e16ab2b35077d`) | `title: "Verificación en dos pasos"`, `deviceType: "MOBILE"`, `modelId: "GEMINI_3_8_FLASH"`, sistema `assets/eddf451ce6d448f6b71732cacd8cb8c3`, leído con `get_screen` |

### Decisiones técnicas (M1)

1. **Base `gpago_app` incorporada sin secretos ni compilados**: confirmada en `feat/auth-2fa-sesion-unica` manteniendo `gpago_app/.env`, `.dart_tool/` y `build/` ignorados.
2. **Desafío OTP de servidor (`V14__auth_otp_y_sesion_unica.sql`)**: `POST /auth/login` valida contraseña y genera un desafío efímero (TTL 180 s por defecto) con código numérico de 6 dígitos cifrado con BCrypt y enviado por `OtpCorreoService` (`JavaMailSender` cuando `spring.mail.host` está configurado, o buzón local únicamente en pruebas con `auth.otp.buzon-local-pruebas=true`; sin configuración SMTP devuelve `503 SERVICIO_CORREO_NO_DISPONIBLE`). Límite de 3 intentos de verificación y 3 reenvíos (`429 LIMITE_REENVIOS_OTP`).
3. **Sesión única transaccional Web/Android y revocación efectiva**: tabla `usuario_sesiones_activas` (`usuario_id` PK) con bloqueo pesimista (`Usuario` -> `UsuarioDesafioOtp` -> `UsuarioSesionActiva`). Al verificar el OTP, si existe sesión vigente, devuelve `409 CONFLICTO_SESION_ACTIVA` con `tokenConfirmacion` efímero sin cerrar la sesión previa hasta recibir `POST /auth/sesion/reemplazar` con `confirmarCierre: true`. Cada JWT incluye `sid` y `ver`, validados en cada petición por `UsuarioJwtValidator`; `POST /auth/logout` desactiva la sesión y revoca el token de inmediato.
4. **Compatibilidad Flyway e inventario de cuentas propias**: se usó `V14` y `outOfOrder(true)` en `FlywayConfig` para permitir integrar `V10`–`V13` en M3 sin colisiones. Se publicó `GET /cuentas/me` y se agregó `cuentaId` en `ConsultasResponse.Cuenta`.
5. **Cliente Flutter (`gpago_app/lib/`)**: tema con tokens de `DESIGN.md` (`gpago_theme.dart`), modelos DTO (`auth_models.dart`), almacenamiento seguro por canal nativo con respaldo únicamente en memoria volátil (`session_storage.dart`), cliente REST (`gpago_api_client.dart`), máquina de estados (`auth_controller.dart`) y vistas nativas accesibles de login, OTP con pegado y cuenta regresiva, conflicto Web/Android y ruta protegida (`auth_screens.dart`).

### Pruebas y verificaciones realizadas (M1)

- **Backend (`.\gradlew.bat test`)**: **BUILD SUCCESSFUL** — 83 pruebas activas aprobadas (0 fallos, 0 errores):
  - `Auth2faSesionUnicaIntegrationTest`: 4/4 aprobadas (OTP de un solo uso y hash BCrypt, expirado/bloqueo/límite de reenvíos, conflicto Web/Android con confirmación explícita + revocación de JWT + logout, e inicios concurrentes paralelos con `LOCK_TIMEOUT=15000` en H2).
  - `RegistroClienteIntegrationTest`: 46/46 aprobadas.
  - `ErroresHttpContratoTest`: 15/15 aprobadas.
  - `ContratoValidacionesTest`: 2/2 aprobadas.
  - `LoggingSecurityTest`: 4/4 aprobadas.
  - `GestoPagoCatalogoServiceTest`: 3/3 aprobadas.
  - `GestoPagoProductServiceTest`: 9/9 aprobadas.
  - Omitidas (`14` pruebas): `CatalogosPostgresTest` (4), `GestoPagoCatalogoPostgresTest` (3), `RolesPostgresTest` (3) y `ValidacionesPostgresTest` (4) por requerir `POSTGRES_TEST_URL` en el entorno.
- **Flutter (`flutter analyze` y `flutter test`)**: `No issues found!` y `3/3` pruebas aprobadas en `gpago_app/test/widget_test.dart` (flujo Login -> Pegar OTP -> Ruta protegida y Logout; rechazo de OTP expirado + conflicto Web/Android con confirmación explícita; restauración de sesión y expulsión ante `401` por token revocado).

### Pendientes detectados en M1

- Configurar variables SMTP reales (`spring.mail.*`) en despliegue para entrega real de OTP por correo y ejecutar las 14 pruebas PostgreSQL con `POSTGRES_TEST_URL` / `DB_PASSWORD` para validar `V14` contra PostgreSQL real (actualmente verificada en H2 `MODE=PostgreSQL`).
- En M5, implementar el receptor nativo Kotlin del `MethodChannel('mx.gpago.app/secure_session')` en Android (`EncryptedSharedPreferences`) para persistencia cifrada entre reinicios del dispositivo.

---

## M2 · Catálogo real

- **Rama**: `feat/catalogo-productos` (integrada en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch (M2)

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Pantalla principal de Catálogo (`generate_screen_from_text`) | `8a8b7714caa241eebb3202ffc4cbe3f8` (`projects/13257116909146166559/screens/8a8b7714caa241eebb3202ffc4cbe3f8`) | `title: "Catálogo de servicios y productos"`, `deviceType: "MOBILE"`, `agentType: "PRO_AGENT"`, `modelId: "MODEL_ID_UNSPECIFIED"`, sistema `assets/eddf451ce6d448f6b71732cacd8cb8c3`, leído con `get_screen` |

### Decisiones técnicas (M2)

1. **Consumo exclusivo del catálogo real (`GET /api/gestopago/productos`)**: implementado en `gpago_app/lib/services/gpago_api_client.dart` y `gpago_app/lib/models/catalog_models.dart` respetando los tipos exactos de `ProductoResponse`. No se invocan `/sincronizar`, `/forzar-sincronizacion`, `/consultar-externo` ni endpoints directos del proveedor.
2. **Sin metadatos inventados ni imágenes ficticias**: la agrupación utiliza `idCatTipoServicio` (`Categoría #<id>` / `Sin categoría`), el detalle deriva del DTO leído, las tarjetas muestran icono genérico (`Icons.receipt_long_outlined`) y cuando `legend` es `null` o vacío se muestra explícitamente `"Sin indicaciones adicionales registradas para este producto."`.
3. **Disponibilidad, carga, vacío y errores**: `CatalogController` (`gpago_app/lib/controllers/catalog_controller.dart`) y `CatalogView` (`gpago_app/lib/screens/catalog_screens.dart`) distinguen disponibilidad por producto (`activo == true` vs `No disponible` con botón deshabilitado), estado vacío (`Catálogo sin productos disponibles`), error de red (`GpagoBannerTone.network`), error HTTP/indisponibilidad (`GpagoBannerTone.rejected`) con reintento manual y expulsión inmediata ante `401`/`403` mediante `AuthController.manejarSesionNoAutorizada`.

### Pruebas y verificaciones realizadas (M2)

- **`flutter analyze`**: `No issues found!`.
- **`flutter test`**: `6/6` pruebas aprobadas en `gpago_app/test/widget_test.dart`:
  - 3 pruebas de M1 (Login + Pegar OTP + Ruta protegida + Logout; OTP expirado + conflicto Web/Android con confirmación explícita; restauración de sesión y expulsión ante `401`).
  - 3 pruebas de M2 (listado real, agrupación por `idCatTipoServicio`, detalle técnico, leyenda nula, producto no disponible y verificación de no invocación de rutas de sincronización; catálogo vacío sin datos ficticios; error de red + error `503` con recuperación al reintentar).

### Pendientes para M3–M5

- **M3 (`feat/flujo-compra`)**: revisar e integrar el motor financiero desde `revision/revision-respuestas-gestopago` (`ffafd58`), verificar Flyway (`V10`–`V14`) en esquema descartable y conectar el botón de detalle del catálogo hacia el flujo real de prevalidación, confirmación e idempotencia.
- **M4 (`feat/historial-exitosas`)**: endpoint paginado filtrado en servidor por propietario y estado `CAPTURED`.
- **M5 y Web/PWA (`feat/ui-stitch-flutter`)**: endurecimiento transversal, `EncryptedSharedPreferences` nativo en Android, CORS explícito y `frontend_web/` responsive/PWA.

---

## M3 · Compra y comprobante

- **Rama**: `feat/flujo-compra` (integrada en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado en alcance verificable localmente (con bloqueo ambiental documentado para pruebas PostgreSQL/Live)
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch (M3)

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Pantalla principal Compra y Comprobante (`generate_screen_from_text`) | `fca4610b44e34626b29f2838419a36d9` (`projects/13257116909146166559/screens/fca4610b44e34626b29f2838419a36d9`) | `title: "Confirmar y pagar servicio"`, `deviceType: "MOBILE"`, `agentType: "PRO_AGENT"`, `modelId: "MODEL_ID_UNSPECIFIED"`, sistema `assets/eddf451ce6d448f6b71732cacd8cb8c3`, leído con `get_screen` (sesión `6528154283818071033`) |

### Decisiones técnicas (M3)

1. **Integración del motor financiero de `revision/revision-respuestas-gestopago` (`ffafd58`)**: se fusionaron las migraciones `V10`–`V13`, `PagoController`, `GestoPagoValidacionController`, `PagoService`, `PagoReconciliator`, `PagoWorker`, `PagoRepository`, parsers XML/AES y pruebas asociadas. Se resolvieron tres puntos de traslape sin pérdida de funcionalidad de M1:
   - [OpenApi.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/config/OpenApi.java): conserva las rutas públicas/autenticadas de M1 (`/auth/otp/*`, `/auth/sesion/reemplazar`, `/auth/logout`, `/cuentas/me`) junto con las reglas Swagger de validación local (`/api/gestopago/pagos/validar`), endpoints financieros (`202`, `409 IDEMPOTENCIA_CONFLICTO`, `422 REGLA_FINANCIERA`, `503 REFERENCIA_NO_CONCLUYENTE`), simulación y cuota externa (`429`).
   - [RegistroClienteExceptionHandler.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/config/RegistroClienteExceptionHandler.java): conserva `OtpException` y `ConflictoSesionActivaException` e incorpora `MissingRequestHeaderException` (`400 ENCABEZADO_REQUERIDO`).
   - [ValidacionesPostgresTest.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/test/java/com/proyecto/servicios/service/ValidacionesPostgresTest.java): conserva `.outOfOrder(true)` en `Flyway.configure()` para coexistencia entre `V10`–`V13` y `V14`.
2. **Revisión estricta de folio y fecha contra DTO real (`PagoDtos.Pago`)**: el DTO real del backend entrega exclusivamente `id` (UUID), `cuentaId`, `monto`, `estado` y `revisionManual`, sin folio de proveedor externo ni campo de fecha propio en `datos`. En `gpago_app/lib/`, `OperacionPagoDto` mapea exactamente esos campos y extrae la fecha únicamente del sobre HTTP `timestamp` (`_ApiEnvelopeResult`) cuando está presente (`No incluida en el DTO actual` si falta), etiquetando explícitamente el UUID del servidor sin inventar folios externos ni fechas locales de cliente.
3. **Flujo Flutter de compra idempotente (`gpago_app/lib/`)**:
   - [purchase_models.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/models/purchase_models.dart), [purchase_controller.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/controllers/purchase_controller.dart) y [purchase_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/purchase_screens.dart), conectados desde [catalog_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/catalog_screens.dart) y [auth_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/auth_screens.dart) (`GpagoTokens.formatMxn` y `formatServerTimestamp` centralizados en [gpago_theme.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/theme/gpago_theme.dart)).
   - Selección obligatoria de `cuentaId` real proveniente de `GET /cuentas/me` y consulta en servidor `GET /api/gestopago/cuentas/{cuentaId}/saldo` (sin calcular saldos localmente ni invocar `/api/simulacion`). Si no existe cuenta activa con `cuentaId > 0`, el botón de compra en detalle permanece deshabilitado.
   - Prevalidación previa (`POST /api/gestopago/pagos/validar`) antes de pasar a la vista de revisión de importe y confirmación expresa; generación de una única clave `Idempotency-Key` (UUID v4) por intención confirmada y bloqueo inmediato (`_isSubmittingPayment`) contra doble toque antes de la petición HTTP.
   - Manejo diferenciado de los **cuatro estados operativos** de `DESIGN.md`: `CAPTURED` (`successInk`/`successBg`, único estado que presenta comprobante de éxito con UUID seleccionable, copia al portapapeles y actualización de saldo vía servidor); `FAILED` (`rejectedInk`/`rejectedBg`, resultado final sin reintento automático); `RESERVED`/`PROCESSING`/`UNKNOWN` (`pendingInk`/`pendingBg`, consulta acotada `GET /api/gestopago/pagos/{id}`, conciliación `POST /api/gestopago/pagos/{id}/conciliar` en `UNKNOWN` e insignia explícita cuando `revisionManual == true`); y **Comunicación incierta** (`networkInk`/`networkBg`, ante timeout, error de red, respuesta no legible o `5xx` distinto de `503 REFERENCIA_NO_CONCLUYENTE`, conservando intactos `Idempotency-Key`, cuerpo exacto y UUID si existe para consultar/recuperar sin generar una segunda compra).

### Pruebas y verificaciones realizadas (M3)

- **Backend completo tras resolver conflictos de fusión (`.\gradlew.bat test`)**: **BUILD SUCCESSFUL** — `141` pruebas activas aprobadas (`0` fallos, `0` errores) repartidas en `21` suites (`Auth2faSesionUnicaIntegrationTest` 4, `LoggingSecurityTest` 4, `ContratoValidacionesTest` 2, `ErroresHttpContratoTest` 17, `GestoPagoValidacionHttpTest` 4, `GestoPagoConfirmationParserTest` 4, `GestoPagoLiveGuardTest` 4, `GestoPagoOutcomeParserTest` 5, `GestoPagoPaymentClientTest` 2, `GestoPagoReferenceClientTest` 8, `GestoPagoTransportTest` 3, `TokenCacheCipherTest` 2, `ProveedorSimuladoTest` 3, `SimulacionAislamientoTest` 3, `PagoSimuladoHttpTest` 4, `RegistroClienteIntegrationTest` 46, `GestoPagoCatalogoServiceTest` 3, `GestoPagoContratoServiceTest` 6, `GestoPagoPayloadCipherTest` 2, `GestoPagoProductServiceTest` 11, `GestoPagoTokenManagerTest` 4).
- **Suite HTTP y migraciones M3 (`.\gradlew.bat test --tests com.proyecto.servicios.PagoHttpYMigracionesTest --tests com.proyecto.servicios.Auth2faSesionUnicaIntegrationTest`)**: **BUILD SUCCESSFUL** — `8/8` aprobadas (`PagoHttpYMigracionesTest` 4/4 y `Auth2faSesionUnicaIntegrationTest` 4/4):
  - Valida `@WebMvcTest(PagoController.class)` con perfil `live`: `401` sin JWT, `400 ENCABEZADO_REQUERIDO` sin `Idempotency-Key`, `202 Accepted` con `Location` y `RESERVED` sin exponer teléfono, `409 IDEMPOTENCIA_CONFLICTO`, `422 SALDO_INSUFICIENTE`, `GET /pagos/{id}` (`UNKNOWN` + `revisionManual`), `POST /pagos/{id}/conciliar` (`CAPTURED`) y `GET /cuentas/{cuentaId}/saldo`.
  - Valida catálogo `Flyway.info().all()` confirmando las `14` versiones `V1`..`V14` intactas sin colisiones, y ejecuta en esquema descartable H2 `MODE=PostgreSQL` la coexistencia DDL de `V1`–`V3`, `V5`–`V8`, `V10`–`V13` (adaptando en memoria únicamente el token `TIMESTAMPTZ` -> `TIMESTAMP WITH TIME ZONE` + alias `clock_timestamp` sin alterar los `.sql` reales) y `V14`.
- **Flutter (`flutter analyze` y `flutter test` en `gpago_app/`)**:
  - `flutter analyze`: **`No issues found!`**.
  - `flutter test`: **`8/8` pruebas aprobadas** en [widget_test.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/test/widget_test.dart) (`3` de M1 + `3` de M2 + `2` integrales de M3 cubriendo prevalidación, confirmación expresa con `cuentaId` real, protección anti-doble-toque, transición `202 RESERVED` sin comprobante -> `CAPTURED` con comprobante y actualización de saldo, timeout/incertidumbre conservando exactamente la misma `Idempotency-Key`, `UNKNOWN` -> conciliación `FAILED` sin comprobante, y rechazo `409 IDEMPOTENCIA_CONFLICTO`).
- **Higiene Git verificada (`git status --ignored -s`)**: `gpago_app/.env`, `.dart_tool/`, `gpago_app/build/` y `build/` permanecen excluidos; sin cambios en `main` ni `origin`.

### Bloqueos y pendientes documentados (M3 -> M4/M5)

- **Ejecución PostgreSQL 17 real (`68` pruebas omitidas en Gradle)**: en este equipo Windows no hay servicio PostgreSQL local, CLI `psql` ni demonio de Docker Desktop activo, y `POSTGRES_TEST_URL` no está definido, por lo que las suites anotadas con `@EnabledIfEnvironmentVariable` (`PagoRealAplicacionTest` 25, `PagoSimuladoPostgresTest` 18, `ValidacionesPostgresTest` 4, `GestoPagoCatalogoQuotaPostgresTest` 4, `CatalogosPostgresTest` 4, `GestoPagoCatalogoPostgresTest` 3, `RolesPostgresTest` 3, `GestoPagoTokenCachePostgresTest` 1, `PagoSimuladoAplicacionTest` 1, más sondas externas `GestoPagoLiveConnectionTest` 3 y `GestoPagoExternalReferenceProbeTest` 2) fueron omitidas por JUnit. Su ejecución nativa queda pendiente para el entorno CI o máquina con PostgreSQL 17 configurado (`V4` funcional `LOWER(...)`, `V9` triggers PL/pgSQL y `V10`–`V13` nativos), y las operaciones reales contra el proveedor requieren credenciales y entorno autorizado sin cargo (`GestoPagoLiveGuard`).
- **M4 (`feat/historial-exitosas`)**: pendiente publicar endpoint paginado de historial filtrado en servidor por propietario y estado `CAPTURED` con folio/fecha/producto trazables antes de construir la vista en `gpago_app/lib/`.

---

## M4 · Historial de compras exitosas

- **Rama**: `feat/historial-exitosas` (integrada en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch (M4)

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Pantalla secundaria Historial (`generate_screen_from_text`) | `26b234943cf949f2858a19e0d61f3b89` (`projects/13257116909146166559/screens/26b234943cf949f2858a19e0d61f3b89`) | `title: "Historial de compras exitosas"`, `deviceType: "MOBILE"`, `modelId: "GEMINI_3_8_FLASH"`, sistema `assets/eddf451ce6d448f6b71732cacd8cb8c3`, leído con `get_screen` (sesión `7479883203247688211`) |

### Decisiones técnicas (M4)

1. **Contrato Spring paginado y trazable publicado primero**:
   - Se incorporó `ComprobanteHistorial` en [PagoDtos.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/model/gestopago/pago/PagoDtos.java), [HistorialPagoRepository.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/repositorys/gestopago/HistorialPagoRepository.java) y [HistorialPagoController.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/controller/HistorialPagoController.java) (`GET /api/gestopago/pagos/historial?page=0&size=10` y `GET /api/gestopago/pagos/historial/{id}`), junto con ajuste en [OpenApi.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/config/OpenApi.java) y documentación en [API_CONTRACTS.md](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/docs/API_CONTRACTS.md).
   - El servidor filtra exclusivamente por usuario/cliente activo autenticado (`u.id`, `po.cliente_id = c.cliente_id`) y `estado = 'CAPTURED'`, ordenando por `po.actualizado_en DESC, po.id DESC`. No se exponen `payload_cifrado`, `huella` ni `idempotencia`, y el detalle devuelve `404 RECURSO_NO_ENCONTRADO` ante operaciones ajenas o en estado `FAILED`, `RESERVED`, `PROCESSING` o `UNKNOWN`.
   - Etiquetado explícito separado entre `id` (UUID interno), `referenciaInternaUpc` (`upc` interno de 15 dígitos) y `folioProveedorIdTx` (`id_tx` del proveedor cuando existe, `null` si falta, sin fabricar folios).
2. **Cliente Flutter (`gpago_app/lib/`)**:
   - Implementados [history_models.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/models/history_models.dart), [history_controller.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/controllers/history_controller.dart), [history_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/history_screens.dart) y métodos en [gpago_api_client.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/services/gpago_api_client.dart), integrados en la tercera pestaña (`Historial`) de [auth_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/auth_screens.dart).
   - Incluye paginación (`Anterior`/`Siguiente`), hoja de detalle (`HistoryDetailSheet`) con consulta al endpoint individual y copia de identificadores, estados carga/vacío/error con reintento, limpieza al cerrar sesión y filtro defensivo en DTO/controlador asegurando que nunca se muestren estados `FAILED`, `RESERVED`, `PROCESSING` ni `UNKNOWN` ni folios inventados.

### Pruebas y verificaciones realizadas (M4)

- **Backend Gradle (`.\gradlew.bat test --tests com.proyecto.servicios.HistorialPagosIntegrationTest --tests com.proyecto.servicios.ContratoValidacionesTest --tests com.proyecto.servicios.ErroresHttpContratoTest --tests com.proyecto.servicios.PagoHttpYMigracionesTest`)**: **BUILD SUCCESSFUL** — `24` pruebas aprobadas (`0` fallos, `0` errores):
  - `HistorialPagosIntegrationTest` (`1/1`): verifica filtro exclusivo `CAPTURED` en servidor sobre operaciones de los 5 estados, paginación (`page=0/1`), orden descendente, ausencia de `payload_cifrado`, `folioProveedorIdTx` nulo sin fabricación, rechazo `404 RECURSO_NO_ENCONTRADO` ante acceso cruzado a UUID ajeno o estados no capturados, validación `400 VALIDACION` de `page`/`size` y `401 NO_AUTENTICADO` tras `POST /auth/logout`.
  - `ContratoValidacionesTest` (`2/2`), `ErroresHttpContratoTest` (`17/17`), `PagoHttpYMigracionesTest` (`4/4`).
- **Flutter (`flutter analyze` y `flutter test` en `gpago_app/`)**:
  - `flutter analyze`: **`No issues found!`**.
  - `flutter test`: **`10/10` pruebas aprobadas** en [widget_test.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/test/widget_test.dart) (`3` de M1 + `3` de M2 + `2` de M3 + `2` de M4 cubriendo paginación, detalle trazable sin folios fabricados, filtro defensivo de `FAILED`, error de red con reintento y estado vacío).
- **Higiene Git verificada**: `.env` y artefactos compilados excluidos; sin cambios a `main` ni `origin`.

### Pendientes para M5 y Web/PWA

- **M5 y Web/PWA (`feat/ui-stitch-flutter`)**: centralización de seguridad y cabeceras HTTPS, receptor Kotlin nativo `EncryptedSharedPreferences` en Android, CORS explícito, revisión transversal de accesibilidad/teclado/escalado y creación de `frontend_web/` responsive/PWA sin créditos adicionales de Stitch.
- Mantener pendiente la ejecución de suites PostgreSQL 17 nativas (`POSTGRES_TEST_URL`) en entorno con PostgreSQL/Docker activo.

---

## M5 · Seguridad y accesibilidad

- **Rama**: `feat/ui-stitch-flutter` (integrada localmente en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch (M5)

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Pantalla secundaria de sesión expirada (`generate_screen_from_text`) | `45a28c055a6f4b7c909f05f9d6fc3037` (`projects/13257116909146166559/screens/45a28c055a6f4b7c909f05f9d6fc3037`) | `title: "Sesión expirada o revocada"`, `deviceType: "MOBILE"`, `modelId: "GEMINI_3_8_FLASH"`, sistema `assets/eddf451ce6d448f6b71732cacd8cb8c3`, leído con `get_screen` (sesión `10197319233305532389`) |

### Decisiones técnicas (M5)

1. **Backend Spring Boot · CORS explícito y cabeceras HTTP**:
   - En [application.properties](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/resources/application.properties) y [SecurityConfig.java](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/src/main/java/com/proyecto/servicios/config/SecurityConfig.java) se configura `corsConfigurationSource` a partir de `security.cors.allowed-origins` (`CORS_ALLOWED_ORIGINS`), rechazando en tiempo de arranque cualquier origen vacío o comodín `*` (`IllegalArgumentException`), sin credenciales cruzadas por cookie (`allowCredentials: false`) y exponiendo `Location`, `Retry-After` y `WWW-Authenticate`.
   - Se activan cabeceras HTTP de endurecimiento: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-cache, no-store, max-age=0, must-revalidate` y `Strict-Transport-Security: max-age=31536000 ; includeSubDomains` en tráfico HTTPS.
2. **Resguardo nativo de sesión en Android ([MainActivity.kt](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/android/app/src/main/kotlin/com/example/gpago_app/MainActivity.kt))**:
   - Se implementó el receptor Kotlin del canal `MethodChannel('mx.gpago.app/secure_session')` (`read`, `write`, `delete`) cifrando los tokens con clave AES-256 en **`AndroidKeyStore`** (`AES/GCM/NoPadding`) antes de persistirlos en `SharedPreferences` privado (`gpago_secure_session_prefs`). Ante datos corruptos o clave invalidada elimina la entrada sin exponer tokens en logs.
3. **Cliente Flutter (`gpago_app/lib/`) · HTTPS, cabeceras, redacción y expulsión**:
   - [gpago_api_client.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/services/gpago_api_client.dart): incorpora `validateSecureBaseUri` (exige `https://` fuera de loopback local `localhost`, `127.0.0.1`, `10.0.2.2`, `::1` y rechaza credenciales en la URL), centraliza cabeceras (`Accept`, `X-Client-Platform`, `X-Requested-With`, `Cache-Control: no-store`, `Content-Type` UTF-8) y valida que el token Bearer no contenga saltos de línea.
   - [auth_models.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/models/auth_models.dart): agrega `GpagoLogRedactor.redact` y redacta `GpagoApiException.toString()` para enmascarar tokens Bearer, JWTs (`eyJ...`), contraseñas, códigos OTP, teléfonos y cuentas de 10 a 20 dígitos.
   - [auth_controller.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/controllers/auth_controller.dart) y [auth_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/auth_screens.dart): agregan `verificarVigenciaLocal()` antes de navegar/consumir rutas protegidas, cierre de pila de navegación (`popUntil`), limpieza de `CatalogController`, `HistoryController` y almacenamiento seguro ante expiración local o HTTP `401`/`403`, y la tarjeta `_SessionExpiredNoticeCard` traducida de la pantalla Stitch M5.
4. **Accesibilidad, teclado, escalado y superficies táctiles**:
   - [gpago_theme.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/theme/gpago_theme.dart) fija `materialTapTargetSize: MaterialTapTargetSize.padded` e `IconButtonThemeData` con tamaño mínimo `48x48`.
   - En [auth_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/auth_screens.dart), [catalog_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/catalog_screens.dart), [purchase_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/purchase_screens.dart) y [history_screens.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/lib/screens/history_screens.dart) se añadieron `Semantics(header: true)` en encabezados principales, `FocusTraversalGroup(policy: OrderedTraversalPolicy())` y `TextInputAction.done` en OTP, acción adaptativa en `AppBar` para `320px` + escalado `1.6x` y filas flexibles (`Wrap`/`Flexible`) para evitar desbordamientos.

### Pruebas y verificaciones realizadas (M5)

- **Backend Gradle (`CorsYSeguridadHttpTest`, `LoggingSecurityTest`, `Auth2faSesionUnicaIntegrationTest`, `HistorialPagosIntegrationTest`, `ErroresHttpContratoTest`, `ContratoValidacionesTest`, `PagoHttpYMigracionesTest`)**: **`BUILD SUCCESSFUL`** — **`36` pruebas aprobadas** (`0` fallos, `0` errores, `0` omitidas en el filtro):
  - `CorsYSeguridadHttpTest` (`4/4`): preflight CORS para origen explícito, rechazo `403` para origen no autorizado, rechazo de comodines `*` con `IllegalArgumentException`, cabeceras `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control`, `Strict-Transport-Security` y sobres `401`/`403`.
  - `LoggingSecurityTest` (`4/4`), `Auth2faSesionUnicaIntegrationTest` (`4/4`), `HistorialPagosIntegrationTest` (`1/1`), `ErroresHttpContratoTest` (`17/17`), `ContratoValidacionesTest` (`2/2`), `PagoHttpYMigracionesTest` (`4/4`).
- **Compilación nativa Android (`gpago_app/android`: `.\gradlew.bat :app:compileDebugKotlin --no-daemon`)**: **`BUILD SUCCESSFUL`** (compilación Kotlin limpia de `MainActivity.kt` contra Android SDK).
- **Flutter (`flutter analyze` y `flutter test` en `gpago_app/`)**:
  - `flutter analyze`: **`No issues found!`**.
  - `flutter test`: **`13/13` pruebas aprobadas** en [widget_test.dart](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/test/widget_test.dart) (`3` M1 + `3` M2 + `2` M3 + `2` M4 + `3` M5: política HTTPS/cabeceras/redacción, canal nativo `MethodChannel('mx.gpago.app/secure_session')` + expulsión profunda desde `PurchaseFlowScreen` ante `401` y expiración local, y reflujo `320x640` con `textScaler: 1.6x` y objetivos táctiles `>= 48dp`).

### Pendientes tras M5 (Paso 7 · Web responsive y PWA)

- **Paso 7 (`feat/ui-stitch-flutter`)**: crear `frontend_web/` responsive/PWA consumiendo el contrato M1–M5 sin credenciales ni `localStorage` para el JWT, reutilizando `DESIGN.md` y artefactos locales sin consumo adicional de créditos Stitch, con `manifest.json`, iconos 192/512, Service Worker HTTPS para shell público y pruebas de flujo cruzado Web/Android.
- Mantener pendiente la ejecución de suites nativas en PostgreSQL 17 cuando exista instancia local/CI con `POSTGRES_TEST_URL`.

---

## Paso 7 · Web responsive y PWA

- **Rama**: `feat/ui-stitch-flutter` (integrada localmente en `feat/unidad2-ecosistema-gestopago`)
- **Estado**: Completado
- **Fecha**: 2026-11-21

### Uso de Stitch

- **Cero créditos consumidos**: no se invocó ninguna herramienta de generación de Stitch. Toda la interfaz Web/PWA replica los tokens, tipografías, cuadrícula y reglas de [DESIGN.md](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/gpago_app/DESIGN.md).

### Artefactos y decisiones técnicas (`frontend_web/`)

1. **Shell Web accesible y sistema visual (`DESIGN.md`)**:
   - [index.html](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/index.html) y [styles.css](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/styles.css): landmarks HTML5 (`header`, `nav`, `main`, `footer`, enlace `"Saltar al contenido principal"`, regiones `aria-live="polite"`), `:focus-visible`, objetivos interactivos `>= 48px`, formularios hasta `480px`, contenedor hasta `1200px` y cuadrícula responsive de 4 columnas (móvil desde `320px`), 8 columnas (tableta `>= 600px`) y 12 columnas (escritorio `>= 1024px`).
2. **Estrategia de sesión segura en navegador ([session-store.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/session-store.mjs))**:
   - Dado que el backend actual emite JWT Bearer de corta duración (`300s`) ligado a la sesión única (`sid`/`ver`) sin cookies `HttpOnly`, `WebSecureSessionStore` conserva el JWT exclusivamente en memoria volátil del contexto activo y purga cualquier clave previa sensible (`gpago_*`, `jwt`, `token`, `session`) en `localStorage` y `sessionStorage`, evitando persistir tokens en `localStorage`.
3. **Cliente REST y flujos M1–M5 ([api-client.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/api-client.mjs) y [app.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/app.mjs))**:
   - Exige HTTPS fuera de loopback local (`validateSecureBaseUri`), envía `X-Client-Platform: WEB`, `X-Requested-With: GPago-Web-PWA`, `Cache-Control: no-store`, `credentials: 'omit'` y redacta trazas/excepciones mediante `GpagoLogRedactor`.
   - Implementa M1 (Login, OTP, conflicto cruzado Android ↔ Web con confirmación explícita `"Cerrar sesión anterior y continuar"`, perfil y cuentas propias), M2 (catálogo agrupado por `idCatTipoServicio` sin rutas de cuota), M3 (compra idempotente con `Idempotency-Key`, bloqueo anti-doble-clic, bloqueo cuando `offline`, 4 estados y conciliación de `UNKNOWN`), M4 (historial paginado `CAPTURED` y detalle sin fabricar folios) y M5 (expulsión inmediata ante expiración o `401`/`403`).
4. **PWA, instalación y aislamiento de caché ([manifest.json](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/manifest.json), [sw.js](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/sw.js), [offline.html](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/offline.html), [generate-icons.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/icons/generate-icons.mjs), [server.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/server.mjs))**:
   - Manifest `standalone` con `start_url: "/"`, `scope: "/"`, colores `#F4F7FB` / `#17449E` e iconos PNG propios [icon-192.png](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/icons/icon-192.png) e [icon-512.png](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/icons/icon-512.png).
   - `sw.js` (`gpago-shell-v1`) cachea exclusivamente recursos del shell público versionado y nunca respuestas de `/auth/*`, `/usuarios/*`, `/clientes/*`, `/cuentas/*`, `/api/*`, `POST` o peticiones con `Authorization`; en navegaciones sin red sirve `offline.html` y el controlador bloquea cualquier acción financiera offline.

### Pruebas y verificaciones realizadas (Paso 7)

- **Suite Web/PWA (`node --test frontend_web/tests/pwa_and_flows.test.mjs`)**: **`5/5` pruebas aprobadas** (`0` fallos, `0` omitidas):
  1. Verificación binaria `IHDR` de `icon-192.png` (`192x192`) e `icon-512.png` (`512x512`), `manifest.json` (`standalone`) y presencia completa de tokens/landmarks/breakpoints responsive.
  2. Política estricta de `sw.js` (`isCacheableShellRequest`): permite shell público y bloquea auth/datos/pagos/cabecera `Authorization`.
  3. Auditoría de `WebSecureSessionStore` (cero escritura de JWT en `localStorage`/`sessionStorage`), política HTTPS y redacción de logs/secretos sin secretos en el bundle.
  4. Simulación integral de flujo cruzado Android ↔ Web (`409 CONFLICTO_SESION_ACTIVA` + reemplazo explícito + expulsión por `401` posterior), M2 catálogo, M3 bloqueo offline + incertidumbre conservando `Idempotency-Key` + `CAPTURED`, M4 historial paginado filtrando `FAILED` sin fabricar folios y M5 expiración local.
  5. Entrega HTTP del servidor estático [server.mjs](file:///z:/DOCUMENTOS/PROYECTO%20HASANI/prueba/frontend_web/server.mjs) (`manifest.json`, `sw.js` con `Service-Worker-Allowed: /`, `offline.html`, `icon-512.png`, `404` sobre `tests/`).
- **Backend Gradle (`CorsYSeguridadHttpTest` + `Auth2faSesionUnicaIntegrationTest`)**: **`BUILD SUCCESSFUL`** — **`8/8` pruebas aprobadas** (`4/4` CORS/cabeceras para orígenes Web y `4/4` arbitraje OTP/sesión única Web↔Android en H2 `MODE=PostgreSQL`).

### Pendientes de entorno para entrega productiva

- Desplegar `frontend_web/` tras origen HTTPS con certificado válido para comprobar el prompt nativo de instalación PWA en Chrome/Edge de escritorio y móvil (los navegadores bloquean `beforeinstallprompt` fuera de `https://` o `localhost`).
- Ejecutar las suites Gradle dependientes de PostgreSQL 17 real (`POSTGRES_TEST_URL`) y probar el flujo financiero live únicamente en ambiente autorizado sin cargo (`GestoPagoLiveGuard`).

## 2026-11-30 · Flujo de compra con comunicación real y historial completo

Alcance (solo local; sin push, PR, merge ni despliegue; flags y secretos desplegados intactos).

**Implementado**
- Migración `V15__historial_referencia_enmascarada.sql`; referencia enmascarada guardada al reservar.
- Historial con todos los estados, filtros (`estado`, `desde`, `hasta`), paginación, detalle y leyendas por estado (`HistorialPagoRepository`, `HistorialPagoController`, `PagoDtos`).
- `GET /api/gestopago/pagos/por-clave` (solo lectura) y su uso en Web y Flutter en lugar de reenviar el `POST`.
- Logs del worker sin datos sensibles: inicio, fin, duración y fallo previo al envío.
- Se reutilizó el motor existente (reserva, idempotencia por cliente+huella, outbox, `sendTx`/`confirmTx`, conciliación); no se duplicó.

**Verificado con pruebas controladas**
- Node: `node --test frontend_web/tests/*.test.mjs` (13 pruebas) pasan.
- Escritas pero NO ejecutadas en este entorno (sin Gradle, Java 21, PostgreSQL ni Flutter SDK): `HistorialPagosIntegrationTest`, `PagoHttpYMigracionesTest`, `PagoRealAplicacionTest` (requiere `POSTGRES_TEST_URL`) y `gpago_app/test/widget_test.dart`. Deben correrse antes de dar por aprobado el cambio.

**Pendiente de acreditar con GestoPago real**
- Respuestas reales de `sendTx`/`confirmTx`, comportamiento tras timeout y conciliación en la ventana 62 s–24 h. Ninguna llamada externa se ejecutó.

**Configuración necesaria para habilitarlo (no aplicada)**
- Perfil `live` o `prod` sin `simulacion`; `GESTOPAGO_PAYMENT_ENABLED=true` y `GESTOPAGO_REFERENCE_ENABLED=true`.
- Secretos distintos y válidos: `GESTOPAGO_CRYPTO_SECRET_BASE64` (32 bytes), `GESTOPAGO_CRYPTO_IV_BASE64` (16), `GESTOPAGO_PAYMENT_STORAGE_KEY_BASE64` (32), `GESTOPAGO_TOKEN_CACHE_KEY_BASE64` (32), `GESTOPAGO_PASSWORD` y `GESTOPAGO_UNIDAD` (3–25 caracteres).
- URLs `https://gestopago.portalventas.net` para auth y servicio (`GestoPagoLiveGuard` rechaza otras). `GESTOPAGO_WORKER_ENABLED` (por defecto true).
- Autorización del proveedor de un escenario sin cargo antes de cualquier prueba real.

### Verificación local posterior — 30 de noviembre de 2026

- `node --test frontend_web/tests/*.test.mjs`: 16 pruebas aprobadas.
- `flutter pub get`: dependencia `my_toastify` 2.0.0 resuelta y lockfile actualizado.
- `flutter analyze`: sin incidencias.
- Flutter: 99 casos verificados. La suite aprobó 98 y detectó un fixture de recuperación obsoleto; tras corregirlo, el caso M3 pasó en una ejecución específica. También se corrigieron la prueba unitaria que aún esperaba reenviar POST y el desplazamiento necesario para comprobar el intento fallido en el historial.
- Gradle con JDK 21: `test` terminó con BUILD SUCCESSFUL; 220 casos descubiertos, 151 ejecutados sin fallos y 69 omitidos. Se actualizó la expectativa de migraciones a V1–V15.
- Los casos omitidos no acreditan integración PostgreSQL ni comunicación externa. No se realizaron pagos ni llamadas reales a GestoPago.
- Esta verificación no implementa el nuevo fondeo administrativo del EJECUTIVO y no modifica servicios desplegados.
