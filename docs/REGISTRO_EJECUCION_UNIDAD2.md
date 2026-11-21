# Registro de Ejecución · Unidad II (GestoPago Web y Android)

Registro local de artefactos no sensibles, decisiones técnicas, verificaciones y pendientes por paso.

## Checklist de tareas (Unidad II)

- [x] **Paso 1 — Preparar proyecto y sistema Stitch** (`feat/unidad2-ecosistema-gestopago`)
- [x] **M1 — Identidad compartida** (`feat/auth-2fa-sesion-unica`)
- [x] **M2 — Catálogo** (`feat/catalogo-productos`)
- [ ] **M3 — Compra** (`feat/flujo-compra`)
- [ ] **M4 — Historial** (`feat/historial-exitosas`)
- [ ] **M5 — Seguridad, sistema visual y Web/PWA** (`feat/ui-stitch-flutter`)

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
