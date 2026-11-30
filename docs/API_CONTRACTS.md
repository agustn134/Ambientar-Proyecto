# Contratos API para Web y Android

Fuente local: `src/main/java/com/proyecto/servicios/{controller,model,config,security,integration}`, migraciones Flyway y pruebas HTTP. Los contratos financieros marcados **referencia** se leyeron de `ffafd58`; requieren integración en la rama base `a21f958`. Verificar el checkout efectivo antes de generar clientes. Los ejemplos son esquemas, nunca datos de ejecución.

## Protocolo

Solicitar `Accept: application/json`, enviar `Content-Type: application/json` cuando haya cuerpo y `Authorization: Bearer <JWT_USUARIO>` en toda ruta protegida. Base HTTPS configurable. El JWT del backend y el token del proveedor tienen ámbitos distintos. Respuestas 2xx con cuerpo:

```json
{"timestamp":"<fecha ISO>","status":200,"codigo":"EXITO","mensaje":"<mensaje>","path":"<ruta>","datos":{},"errores":[]}
```

`datos` cambia de tipo según el DTO. 204 no trae cuerpo. Manejar errores por HTTP y código estable cuando exista; validar el esquema por ruta tomando como autoridad `GlobalExceptionHandler`, `SecurityErrorHandler` y las pruebas HTTP. 400 para entradas inválidas, 401 para autenticación inválida, 403 para acceso prohibido, 404 para recurso ausente/inaccesible, 409 para conflictos donde el servidor los declare, 422 para reglas de pago inválidas y 5xx para fallos del servidor/proveedor. Una respuesta no JSON o ausencia de respuesta es error de comunicación; nunca asumir rechazo.

## M1 · Identidad

| Método y ruta | Entrada | Éxito en datos |
|---|---|---|
| POST /auth/login | Público. JSON `{"correo":"<correo>","password":"<contraseña>","plataforma":"ANDROID\|WEB"}` (`plataforma` opcional, default `WEB`). Correo válido ≤100 caracteres; contraseña obligatoria ≤72 bytes UTF-8 | 200 `{"desafioId":"<UUID>","correoEnmascarado":"<c***@dom>","plataforma":"ANDROID","requiereOtp":true,"expiresIn":180,"expiresAt":"<instante ISO>","intentosRestantes":3,"reenviosRestantes":3}`. No emite JWT; envía código numérico de 6 dígitos por correo |
| POST /auth/otp/verificar | Público. JSON `{"desafioId":"<UUID>","codigoOtp":"000000","plataforma":"ANDROID\|WEB"}` (`plataforma` opcional; si se envía debe coincidir con el desafío) | 200 `{"accessToken":"<JWT>","tokenType":"Bearer","expiresIn":300,"expiresAt":"<instante ISO>","sesionId":"<UUID>","plataforma":"ANDROID"}` |
| POST /auth/otp/reenviar | Público. JSON `{"desafioId":"<UUID>"}` | 200 DTO `DesafioOtpResponse` actualizado; invalida el OTP anterior y descuenta `reenviosRestantes` (máximo 3 reenvíos; 429 `LIMITE_REENVIOS_OTP` al superarlo) |
| POST /auth/sesion/reemplazar | Público. JSON `{"desafioId":"<UUID>","tokenConfirmacion":"<token>","confirmarCierre":true}` (`confirmarCierre` debe ser `true`) | 200 DTO `LoginResponse` con nuevo JWT y `sesionId`, cerrando y revocando inmediatamente la sesión previa |
| POST /auth/logout | JWT; sin cuerpo | 204 sin cuerpo; marca la sesión activa como revocada e invalida el JWT en peticiones posteriores |
| GET /auth/me | JWT; sin cuerpo | 200 `{"usuarioId":0,"clienteId":0,"correo":"<correo>","activo":true,"rol":"CLIENTE"}` |
| GET /usuarios/me | JWT; sin cuerpo | 200 DTO `UsuarioResponse` (`usuarioId`, `clienteId`, `correo`, `activo`, `rol`, `fechaCreacion`, `fechaActualizacion`) |
| GET /clientes/me | JWT de cliente; sin cuerpo | 200 detalle propio `DetalleCliente` de `ConsultasResponse` incluyendo `cuentas` con `cuentaId` |
| GET /cuentas/me | JWT; sin cuerpo | 200 lista de `Cuenta`: `[{"cuentaId":0,"numeroCuenta":"<20 dígitos>","clienteId":0,"saldo":0.00,"estatus":"ACTIVA","fechaCreacion":"<fecha ISO>"}]` |
| PUT /usuarios/password | JWT y DTO `CambiarPasswordUsuarioRequest` | 204; cambio de contraseña e invalidación de tokens previos (`version_token`) |

Errores específicos de M1 (además de `400 VALIDACION` / `JSON_INVALIDO` y `401 CREDENCIALES_INVALIDAS` / `NO_AUTENTICADO`):
- `401 OTP_INVALIDO`: código OTP incorrecto, ya utilizado o desafío cancelado/inexistente.
- `401 OTP_EXPIRADO`: desafío OTP vencido (TTL por defecto 180 s).
- `401 OTP_BLOQUEADO`: se agotaron los 3 intentos de verificación del desafío OTP.
- `401 CONFIRMACION_SESION_INVALIDA`: token de confirmación de reemplazo ausente, expirado o inválido.
- `409 CONFLICTO_SESION_ACTIVA`: detectado tras verificar credenciales + OTP cuando existe una sesión activa vigente en el usuario; devuelve `datos`: `{"conflictoSesion":true,"desafioId":"<UUID>","tokenConfirmacion":"<token>","plataformaActiva":"WEB","plataformaNueva":"ANDROID","sesionActivaDesde":"<instante ISO>","expiraConfirmacionEn":"<instante ISO>"}`.
- `429 LIMITE_REENVIOS_OTP`: se alcanzó el máximo de reenvíos permitidos para el desafío.
- `503 SERVICIO_CORREO_NO_DISPONIBLE`: servicio SMTP no configurado o indisponible para entregar el OTP.

Cada JWT emitido incluye el identificador de sesión único (`sid`) y versión de token (`ver`), validados contra `usuario_sesiones_activas` en cada petición protegida. No tratar el borrado local en cliente como cierre de sesión sin invocar `POST /auth/logout`.

## M2 · Catálogo

`GET /api/gestopago/productos` con JWT y sin parámetros devuelve 200 con `datos` array. Es catálogo real ya sincronizado, no requiere tráfico directo al proveedor desde los clientes.

```json
{"id":0,"idProducto":0,"idServicio":0,"servicio":"<servicio>","producto":"<nombre>","idCatTipoServicio":0,"tipoFront":"<valor>","hasDigitoVerificador":false,"precio":0.00,"showAyuda":false,"tipoReferencia":null,"legend":null,"fechaCreacion":"<fecha ISO>","fechaActualizacion":"<fecha ISO>","activo":true}
```

Preservar tipos de `ProductoResponse`. Agrupar por `idCatTipoServicio`; derivar detalle del registro leído. `legend` es ayuda, no descripción comercial garantizada. No hay campo imagen, descripción comercial, nombre de categoría ni endpoint dedicado de detalle; ampliar contrato con fuentes reales cuando estén disponibles. Mostrar vacío, indisponibilidad o icono genérico según corresponda. Excluir de UI `POST /api/gestopago/productos/sincronizar`, `POST /api/gestopago/productos/forzar-sincronizacion` y `GET /api/gestopago/productos/consultar-externo`, que son rutas operativas sujetas a cuota en la referencia.

## M3 · Compra (integrado en `feat/flujo-compra`)

- `POST /api/gestopago/pagos/validar`, JWT y JSON `{"idServicio":0,"idProducto":0,"montoPago":0.00,"telefono":null,"referencia":null}`. 200 devuelve `{"contratoLocalValido":true,"idServicio":0,"idProducto":0,"montoPago":0.00,"requiereVerificacionReferencia":false,"pagoEnviado":false}`. Prevalidación local sin cargo (`422` por contrato inválido, e.g. `MONTO_NO_PERMITIDO`, `PRODUCTO_NO_HABILITADO`, `TELEFONO_INVALIDO`, `REFERENCIA_INVALIDA`).
- `POST /api/gestopago/pagos`, JWT, cabecera obligatoria `Idempotency-Key` (`[A-Za-z0-9_-]{8,128}`; ausente -> `400 ENCABEZADO_REQUERIDO`, inválida -> `400 IDEMPOTENCIA_INVALIDA`), JSON `{"cuentaId":0,"pago":{"idServicio":0,"idProducto":0,"montoPago":0.00,"telefono":null,"referencia":null}}`. Usar `cuentaId` propio entregado por `GET /cuentas/me` y monto ≥0.01 con ≤12 enteros y ≤2 decimales; omitir `telefono`/`referencia` como `null` según contrato del producto. Generar una clave por intención confirmada y mantener cuerpo y clave estables. 202 y `Location: /api/gestopago/pagos/{id}`; nunca contar como captura por HTTP 202. Reusar clave con datos distintos devuelve `409 IDEMPOTENCIA_CONFLICTO`; regla de duplicado por servicio+monto en 24h devuelve `409 POSIBLE_DUPLICADO_SERVICIO_MONTO`; saldo/cuenta/catálogo/política inválidos devuelven `422` (`SALDO_INSUFICIENTE`, `CUENTA_INACTIVA`, `PRODUCTO_NO_DISPONIBLE`, `INTEGRACION_PRODUCTO_NO_AUTORIZADA`, `CATALOGO_VENCIDO`, `CATALOGO_CAMBIO`, `CONTRATO_REFERENCIA_NO_SOPORTADO`, `REFERENCIA_INVALIDA`); verificación previa no concluyente devuelve `503 REFERENCIA_NO_CONCLUYENTE`.
- `GET /api/gestopago/pagos/{id}`, JWT, UUID propio, sin cuerpo. 200 devuelve en `datos`: `{"id":"<UUID>","cuentaId":0,"monto":0.00,"estado":"<estado>","revisionManual":false}` (sin folio de proveedor ni fecha adicional en `datos`; la marca temporal del sobre HTTP aparece en `timestamp`).
- `GET /api/gestopago/cuentas/{cuentaId}/saldo`, JWT, ID propio, sin cuerpo. 200 `{"cuentaId":0,"contabilizado":0.00,"reservado":0.00,"disponible":0.00}` en `datos`. No calcular saldo por diferencia de compras mostradas.
- `POST /api/gestopago/pagos/{id}/conciliar`, JWT, UUID propio, sin cuerpo. 200 DTO pago. Para `UNKNOWN`. El backend consulta `confirmTx` desde 62 segundos y antes de 24 h; nunca reenvía `sendTx`. Fuera de ventana conserva reserva y marca `revisionManual: true`.
- Las rutas de `PagoController` requieren perfil `(live | prod) & !simulacion` y configuración validada (`GestoPagoLiveGuard`). No apuntar a `/api/simulacion` como sustituto.

| UI | Evidencia | Conducta |
|---|---|---|
| Exitosa | CAPTURED | Comprobante con datos confirmados; única que cuenta |
| Rechazada | FAILED | Mostrar resultado final sin reenvío automático |
| Pendiente | RESERVED, PROCESSING, UNKNOWN | Consultar estado de forma acotada y mostrar revisión manual si se indica |
| Error de comunicación | Timeout, desconexión o respuesta ilegible | Resultado incierto; conservar intención/UUID y consultar. No crear otra compra ni interpretar el error como FAILED |

## M4 · Historial de operaciones (exitosas, rechazadas y pendientes)

- `GET /api/gestopago/pagos/historial?page=0&size=10&estado=TODAS&desde=&hasta=`, JWT, sin cuerpo.
  - `page >= 0`, `1 <= size <= 50`; `estado` ∈ `CAPTURED|FAILED|UNKNOWN|RESERVED|PROCESSING|PENDIENTE` (`PENDIENTE` = reservada, en proceso o incierta; sin `estado` devuelve todas); `desde`/`hasta` fechas ISO `yyyy-MM-dd`. Valores inválidos devuelven `400 VALIDACION`.
  - Filtra solo en servidor por propietario autenticado (usuario y cliente activos), ordenado por `actualizado_en DESC, id DESC`. Nunca devuelve operaciones de otros clientes.
  - Cada elemento de `contenido` incluye: `id` (folio interno), `cuentaId`, `idServicio`, `servicio`, `idProducto`, `producto`, `monto`, `estado`, `referenciaInternaUpc`, `referenciaEnmascarada` (solo últimos dígitos; se guarda al reservar, V15), `folioProveedorIdTx` (solo si existe), `creadoEn`, `capturadoEn`, `actualizadoEn`, `tipoDocumento`, `leyenda`, `requiereRevisionManual`.
  - Leyendas derivadas del estado persistido: `CAPTURED` → «Comprobante de pago»; `FAILED` → «Constancia de intento — no acredita un pago»; `RESERVED`/`PROCESSING`/`UNKNOWN` → «Operación pendiente de confirmación — no acredita un pago confirmado». «Comprobante de pago» se reserva a operaciones confirmadas.
- `GET /api/gestopago/pagos/historial/{id}`, JWT, UUID propio. Devuelve el mismo DTO; si no existe o es de otro cliente, `404 RECURSO_NO_ENCONTRADO` sin revelar existencia.
- `GET /api/gestopago/pagos/por-clave` con cabecera `Idempotency-Key`: solo lectura. 200 con la operación propia (mismo DTO de estado de pago), 404 si esa clave no existe para el cliente. No crea, reserva ni envía nada al proveedor. Es la vía de «Consultar estado» tras un timeout.
- No se exponen `payload_cifrado`, `huella`, `idempotencia`, respuestas crudas del proveedor ni la referencia completa.

## M5 · Seguridad y accesibilidad (`feat/ui-stitch-flutter`)

- **CORS explícito y cabeceras HTTP de seguridad (`SecurityConfig.java`, `application.properties`)**:
  - `security.cors.allowed-origins` (`CORS_ALLOWED_ORIGINS`): lista explícita de orígenes permitidos sin comodines `*` (`IllegalArgumentException` al configurar `*` o lista vacía). Por defecto incluye orígenes Web locales (`http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:4173`, `http://127.0.0.1:4173`, `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:8081`) y productivo HTTPS (`https://ambientar-proyecto.onrender.com`).
  - Métodos permitidos: `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`; cabeceras permitidas: `Authorization`, `Content-Type`, `Accept`, `Idempotency-Key`, `X-Client-Platform`, `X-Requested-With`, `Cache-Control`; cabeceras expuestas: `Location`, `Retry-After`, `WWW-Authenticate`; `allowCredentials: false`; preflight `maxAge: 3600s`.
  - Cabeceras de respuesta HTTP: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-cache, no-store, max-age=0, must-revalidate` y `Strict-Transport-Security: max-age=31536000 ; includeSubDomains` en peticiones HTTPS.
- **Cliente `gpago_app` y resguardo nativo**:
  - `GpagoApiClient.validateSecureBaseUri`: exige `https://` para destinos remotos (permite `http://` solo en loopback local `localhost`, `127.0.0.1`, `10.0.2.2`, `::1`) y rechaza credenciales incrustadas en la URL.
  - Todas las peticiones incluyen `Accept: application/json`, `X-Client-Platform`, `X-Requested-With: GPago-Client`, `Cache-Control: no-store` y validan ausencia de saltos de línea en el JWT.
  - Validar expiración local (`verificarVigenciaLocal`) y revocación/expiración servidor (`401`/`403`); ante pérdida de sesión se cierran rutas apiladas (`popUntil`), se limpian memoria (`AuthController`, `CatalogController`, `HistoryController`) y almacenamiento seguro (`MethodChannel('mx.gpago.app/secure_session')` cifrado con `AndroidKeyStore` `AES/GCM/NoPadding`), mostrando estado explícito de sesión expirada/revocada.
  - `GpagoLogRedactor.redact` y `GpagoApiException.toString()` enmascaran Bearer, JWTs, contraseñas, OTP y secuencias numéricas de 10 a 20 dígitos.

## API externa · evidencia local

[Referencia Postman de GestoPago](https://documenter.getpostman.com/view/19876210/Uz5MFtdn#5eb05db8-9056-4006-ae99-37a9bafde394). Trabajo local: se usaron el extracto de seguridad aportado y el código/adaptadores y notas locales; la página externa no se consultó. Los formatos del proveedor se contrastan con pruebas de parsers antes de habilitar un perfil financiero, no se deducen de DTO públicos.

| Llamada backend → proveedor | Contrato observado |
|---|---|
| POST /sistema/app/jwt-gp/authenticate/ | Formulario y Authorization de proveedor según `GestoPagoAuthClient` y servicio de token; respuesta parseada por `GestoPagoAuthResponse`; JWT de proveedor con vigencia de 24 h según extracto |
| GET /sistema/service/getProductList.do | Bearer de proveedor; catálogo XML adaptado por `GestoPagoProductResponse` y mapper |
| POST /sistema/service/verifyReference.do | Bearer de proveedor y formulario cifrado según `GestoPagoReferenceClient`; normalización por `GestoPagoReferenceParser` |
| POST /sistema/service/sendTx.do y /sistema/service/confirmTx.do | Bearer de proveedor, X-API-Key si configurada, formulario `random` y `signed`; payload interno cifrado por `GestoPagoPayloadCipher`; respuesta interpretada por los parsers de pago y confirmación. HTTP 403 de expiración reconocido invalida token sin reenviar pago. HTTP 200 por sí solo no acredita captura. |

El cifrado AES256 y las claves/IV del proveedor se administran en backend; jamás copiar valores a Flutter, Web o Stitch. Usar los parsers como autoridad para la evidencia de negocio; los formatos externos quedan fuera del contrato público.
