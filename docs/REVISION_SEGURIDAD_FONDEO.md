# Revisión de seguridad (OWASP) — fondeo administrativo de demostración

## Verificación posterior en el equipo del proyecto — 30/11/2026

- Gradle/JDK 21: BUILD SUCCESSFUL. 236 casos descubiertos, 167 ejecutados sin fallos y
  69 omitidos por condiciones de entorno. Los omitidos no se consideran aprobados.
- Los 16 casos de FondeoDemoIntegrationTest pasaron sobre H2, incluidos doble envío,
  carrera entre cuentas, rollback del saldo y de la marca, bloqueo del primer HTTP real,
  liberación única y rechazo de fondeo con operaciones pendientes.
- Pruebas web: 21/21 aprobadas. Flutter analyze: sin incidencias tras retirar un import
  sin uso. No se ejecutó en esta revisión la suite Flutter del nuevo panel de fondeo.
- No se ejecutó esta corrección contra PostgreSQL ni contra GestoPago real. La prueba
  H2 no acredita por sí sola el comportamiento operativo de PostgreSQL en producción.
- Se corrigieron también los fixtures V16, el contrato de logout (204), la paginación
  portable y la conversión de AccessDeniedException del servicio a HTTP 403.
- No se hicieron commits, push, despliegues, cambios de permisos reales ni movimientos
  sobre las bases desplegadas. Las notas originales que siguen describen el alcance
  inicial de la revisión; esta sección actualiza sus limitaciones de ejecución.

Revisión de código enfocada en los flujos tocados por esta tarea. **No es una prueba de
penetración ni certifica cumplimiento de OWASP**; es una lectura dirigida con controles
básicos verificados o añadidos. No se hizo ninguna prueba ofensiva contra Render, GestoPago
ni otro servicio externo; todo lo de abajo se revisó/probó en local.

## Autorización (OWASP A01 — Broken Access Control)

- **Rol + permiso, no solo rol.** `/ejecutivo/abonos*` exige `hasRole("EJECUTIVO")` en
  `SecurityConfig` (gate de ruta) y además `FondeoDemoService` relee en cada petición, desde
  la base de datos, el permiso explícito `permiso_fondeo_demo` y que el usuario y su cliente
  sigan activos (`existsByIdAndActivoTrueAndRolAndPermisoFondeoDemoTrueAndClienteEstatus`).
  Revocar el permiso surte efecto en la siguiente petición, sin esperar a que expire el token.
- **Ocultar el botón no es autorización.** La interfaz (web/Flutter) solo muestra las
  pantallas de ejecutivo si el rol efectivo de la sesión es EJECUTIVO, pero la fuente de
  verdad es siempre la respuesta del servidor (403/404), nunca un valor local.
- **Acceso cruzado por ID manipulado.** `GET /abonos/{folio}` (vista cliente) verifica que el
  folio pertenezca a una cuenta del cliente del usuario autenticado vía JOIN con `usuarios`;
  si no, devuelve 404 (no 403) para no revelar que el folio existe, igual que el resto de
  endpoints de consulta del proyecto (`RECURSO_NO_ENCONTRADO`). `GET /ejecutivo/abonos/{folio}`
  exige el rol a nivel de ruta.
- **Reutilización, no duplicación.** La búsqueda de clientes y cuentas del ejecutivo reutiliza
  `/clientes/listar`, `/clientes/buscar` y `/clientes/cuentas`, que ya exigían
  `hasRole("EJECUTIVO")` antes de esta tarea; no se crearon endpoints paralelos para eso.

## Asignación masiva (OWASP A04/A08)

- `RegistroClienteRequest` (registro público) no tiene campos `rol`, `permisoFondeoDemo`,
  `estatus`, `saldo` ni `clienteId`: no hay nada que ignorar porque el DTO nunca los acepta.
  Revisado de nuevo para esta tarea; no se modificó.
- El nuevo permiso (`permiso_fondeo_demo`) no se puede fijar desde ningún DTO de entrada: solo
  existe en la entidad `Usuario` y se concede con un `UPDATE` directo documentado en
  `docs/FONDEO_DEMOSTRACION.md`. No hay endpoint que lo exponga en escritura.
- `SolicitudAbono` (cuerpo de `POST /ejecutivo/abonos`) solo acepta `cuentaId`, `monto`,
  `motivo` y `referencia`. El ejecutivo que autoriza sale de `jwt.getSubject()` y la fecha de
  `CURRENT_TIMESTAMP` del servidor; ningún campo del cliente puede suplantarlos.

## Inyección y datos (OWASP A03)

- Todo el acceso a `pago_abonos_demo`/`cuentas` usa `JdbcTemplate` con parámetros
  posicionales (`?`), igual que `PagoRepository`; no hay concatenación de SQL en ningún punto
  nuevo.
- `BigDecimal` en todo el cálculo monetario (importe, saldo, tope máximo); nunca `double`.
  Se valida escala ≤ 2 decimales y positivo antes de tocar la base.

## XSS (OWASP A03) — frontend_web

- El motivo y la referencia del abono se renderizan siempre con `escapeHtml` (misma función
  ya usada en todo `views.mjs`); ningún campo nuevo usa `innerHTML` con contenido sin escapar.
- Se añadió una prueba (`web_rutas_entornos_registro.test.mjs`) que pasa `motivo`/`referencia`
  con `<script>` y verifica que el HTML resultante los muestre como texto, no los ejecute.

## Concurrencia y duplicación (OWASP A04)

- **Transacción corta con bloqueo de fila:** `SELECT ... FOR UPDATE` sobre `cuentas` antes de
  sumar el importe e insertar el abono, en una sola transacción (`PROPAGATION_REQUIRES_NEW`),
  igual que el patrón ya usado en `PagoRepository`.
- **Idempotencia por ejecutivo+clave** (`ux_abono_demo_ejecutivo_idempotencia`, único):
  mismo contenido devuelve el mismo folio; contenido distinto con la misma clave da 409
  `IDEMPOTENCIA_CONFLICTO`. Doble clic o reintento con la misma clave no duplica el abono.
- **Referencia única globalmente** (índice `ux_abono_demo_referencia`, que permite múltiples
  valores NULL): impide acreditar dos veces el mismo comprobante de depósito aunque
  cambie la clave de idempotencia.
- Ambas restricciones son índices únicos de PostgreSQL, no solo una verificación en memoria:
  una condición de carrera entre dos peticiones concurrentes termina en `DuplicateKeyException`
  capturada fuera de la transacción fallida: primero se revierte el saldo y luego se consulta
  la operación ganadora. La clave se revalida después de bloquear la cuenta sin abrir una
  segunda transacción anidada. No se consulta sobre una transacción abortada de PostgreSQL.

## Separación persistente de fondos ficticios y pagos reales

- V16 añade `cuentas.saldo_demostracion`, inicialmente false. El abono establece true en la
  misma transacción que acredita el saldo. La marca no se acepta desde ningún DTO de entrada.
- `PagoRepository` comprueba la marca al prevalidar, reservar y autorizar el primer HTTP.
  El envío se bloquea aunque cambien los flags o se reinicie la aplicación. Una operación
  todavía no enviada se cierra y libera una sola vez; no se interrumpe la conciliación de
  operaciones ya enviadas.
- El fondeo rechaza cuentas con RESERVED/PROCESSING/UNKNOWN bajo el mismo bloqueo de fila
  usado por el motor financiero; evita añadir fondos ficticios entre la reserva y el envío.

## Límite de solicitudes / fuerza bruta

- `FondeoDemoRateLimiter`: ventana deslizante de 5 solicitudes por minuto **por ejecutivo
  autenticado**, no por IP ni global — no bloquea a otros usuarios por el tráfico de uno.
  Limitación conocida: el conteo vive en memoria del proceso (ver
  `docs/FONDEO_DEMOSTRACION.md`, sección 5).
- Login y OTP ya tenían su propio límite por cuenta/desafío (`LoginService`); no se tocó.

## Tokens y sesión

- No se cambió el esquema de JWT, su firma, expiración, issuer/audience ni la sesión única:
  se reutiliza `UsuarioJwtValidator` tal cual. El permiso de fondeo deliberadamente **no** se
  puso en el JWT para que una revocación no dependa de esperar a que expire o de forzar un
  nuevo login (aunque cambiar el rol sí fuerza relogin, vía `version_token`).
- Nada de esto toca `localStorage`/`sessionStorage` en la web: el token sigue solo en
  memoria (ver trabajo previo de la PWA).

## CORS y cabeceras

- No se modificaron: `SecurityConfig` ya exige orígenes explícitos sin comodines y las
  cabeceras de seguridad (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  HSTS) ya estaban activas; se revisó que sigan cubriendo las rutas nuevas (lo hacen, aplican
  a `/**`).

## Manejo de errores

- `FondeoDemoException` sigue el patrón del proyecto: código público controlado
  (`CUENTA_INACTIVA`, `IDEMPOTENCIA_CONFLICTO`, `REFERENCIA_DUPLICADA`,
  `IMPORTE_EXCEDE_LIMITE`, `FONDEO_DEMO_DESHABILITADO`, `LIMITE_SOLICITUDES_FONDEO`), nunca
  traza ni mensaje interno. `GlobalExceptionHandler` centraliza la respuesta.

## Lo que esta revisión NO cubre

- No se ejecutó ningún análisis de dependencias (`gradle dependencies`/OWASP Dependency-Check)
  en este entorno: no hay Gradle ni red de salida disponibles aquí. Pendiente de correr en tu
  máquina.
- No se probó con herramientas automatizadas de seguridad (ZAP, Burp); es lectura de código.
- No cubre el resto de la aplicación fuera de los flujos de esta tarea (ya revisados en
  tareas previas: OTP, sesión única, historial de pagos).
