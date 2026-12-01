# Administración de clientes y usuarios (Unidad II, Tarea 3)

Permisos administrativos ampliados, edición de clientes con concurrencia optimista,
reversión de abonos de demostración, restablecimiento de contraseña y auditoría. Construido
sobre el fondeo administrativo de la Tarea 2 (`docs/FONDEO_DEMOSTRACION.md`), conservando
las reservas, la idempotencia y el bloqueo del uso real de fondos ficticios.

## 1. El rol EJECUTIVO ya no basta por sí solo

Desde V17, cada capacidad administrativa es un permiso independiente que se concede por
separado y se revalida contra la base de datos en cada petición (nunca solo el rol del
token). Un EJECUTIVO sin el permiso explícito recibe 403, aunque su token sea válido.

| Permiso | Columna en `usuarios` | Habilita |
|---|---|---|
| Consulta administrativa | `permiso_consulta_clientes` | Listado de clientes/cuentas/usuarios y consulta de expedientes ajenos |
| Edición de clientes | `permiso_edicion_clientes` | `PUT/DELETE/POST /clientes*` (y `/clientes/reactivar`) sobre OTRO cliente |
| Historial ajeno | `permiso_historial_ajeno` | `POST /ejecutivo/clientes/historial` |
| Fondeo de demostración | `permiso_fondeo_demo` | `POST /ejecutivo/abonos`, `POST /ejecutivo/abonos/revertir` (ya existía, Tarea 2) |
| Restablecimiento | `permiso_restablecimiento` | `POST /ejecutivo/usuarios/restablecimiento` |
| Gestión de roles | `permiso_gestion_roles` | `POST /ejecutivo/usuarios/permisos` |

## 2. Asignación inicial y controlada (no hay endpoint público para esto)

El primer usuario con `permiso_gestion_roles` se concede directamente en base de datos,
nunca por HTTP. A partir de ahí, ese usuario puede usar `POST /ejecutivo/usuarios/permisos`
para conceder o revocar permisos a otros (nunca a sí mismo: ver salvaguardas abajo).

```sql
BEGIN;
UPDATE usuarios
   SET rol = 'EJECUTIVO', permiso_gestion_roles = TRUE,
       permiso_consulta_clientes = TRUE, version_token = version_token + 1
 WHERE correo = 'correo-del-administrador@dominio.com' AND activo = TRUE;
UPDATE usuario_sesiones_activas SET activa = FALSE
 WHERE usuario_id IN (SELECT id FROM usuarios WHERE correo = 'correo-del-administrador@dominio.com');
COMMIT;
```

`version_token + 1` invalida de inmediato cualquier token emitido antes del cambio: hay que
volver a iniciar sesión.

### Salvaguardas de `POST /ejecutivo/usuarios/permisos`

- **Sin autopromoción**: un usuario nunca puede modificarse a sí mismo (403
  `AUTOPROMOCION_NO_PERMITIDA`), aunque tenga `permiso_gestion_roles`.
- **Nunca te quedas sin administrador**: si el usuario objetivo es el único activo con
  `permiso_gestion_roles`, la petición que se lo quitaría (o que le cambia el rol a
  CLIENTE) se rechaza con 409 `ULTIMO_GESTOR_DE_ROLES`.
- Cada asignación reemplaza el estado completo (rol + los 6 permisos): no hay parches
  parciales, para que la auditoría registre exactamente qué quedó concedido.
- Todo cambio revoca de inmediato las sesiones ya emitidas del usuario afectado
  (`version_token + 1`).

## 3. Edición de clientes con concurrencia optimista

`ActualizarClienteRequest.version` debe coincidir con `cliente.version` (devuelto en todo
`ResumenCliente`/`DetalleCliente`). Si otro ejecutivo ya editó al cliente mientras tanto, la
petición se rechaza con 409 `CONFLICTO_VERSION` en vez de sobrescribir en silencio. El
cliente/ejecutivo debe volver a consultar y reintentar con la versión nueva.

Editar o desactivar/reactivar el expediente de **otro** cliente exige `permiso_edicion_clientes`
además del rol EJECUTIVO. Un cliente editando sus propios datos (`sesion.clienteId() == id`)
no necesita este permiso: sigue siendo autoservicio normal.

`POST /clientes/reactivar` reactiva cliente, usuario y cuentas; siempre exige el permiso
(un cliente inactivo no puede autenticarse, así que nunca llega a este flujo por sí mismo).

CURP, RFC, saldo, propietario y permisos no son editables. El correo de acceso también
es de solo lectura: cambiarlo se rechaza con 422 `CAMBIO_CORREO_REQUIERE_VERIFICACION`.
No se implementa una transición de correo sin verificar al nuevo destinatario.
Para editar y consultar el resultado de un expediente ajeno se conceden tanto consulta
administrativa como edición. El permiso de fondeo no concede consulta por sí mismo.

## 4. Reversión de abonos de demostración

`POST /ejecutivo/abonos/revertir` (mismo permiso `permiso_fondeo_demo`, mismo límite de
tasa que el fondeo) descuenta exactamente el monto original del abono de `cuentas.saldo`.
**Nunca** sobrescribe el saldo con un valor fijo, nunca toca `saldo_reservado`, nunca borra
ni modifica el abono original, y nunca permite dejar el saldo disponible en negativo. Un
abono solo puede revertirse una vez (`abono_folio` es `UNIQUE` en
`pago_abonos_demo_reversiones`). Se bloquea si la cuenta tiene operaciones de pago real en
`RESERVED`, `PROCESSING` o `UNKNOWN` (mismo candado que el fondeo original).

## 5. Restablecimiento de contraseña

- **Autoservicio público** (`POST /auth/restablecimiento/solicitar` con `{correo}`):
  responde 202 exista o no la cuenta, para no permitir enumeración. Limitado a 3 solicitudes
  cada 5 minutos por correo.
- **Iniciado por un ejecutivo** (`POST /ejecutivo/usuarios/restablecimiento` con
  `{usuarioId}`, exige `permiso_restablecimiento`): el ejecutivo **nunca** ve el token ni la
  contraseña nueva; solo se envía al correo que el titular ya tiene registrado.
- **Completar** (`POST /auth/restablecimiento/completar` con `{token, passwordNueva}`,
  público): token aleatorio de 256 bits, un solo uso, expira a los 30 minutos, máximo 5
  intentos. Solo se persiste su hash SHA-256, nunca el valor en claro. Al completarse se
  revoca toda sesión previa del usuario (`version_token + 1`).
- El cambio de contraseña voluntario del propio titular (`PUT /usuarios/password`, ya
  existente desde antes de esta tarea) sigue exigiendo la contraseña actual y ahora
  desactiva también la sesión persistida, además de incrementar `version_token`.

## 6. Auditoría

`auditoria_eventos` registra quién hizo qué, sobre quién, cuándo y con qué resultado
(`actor_usuario_id`, `accion`, `objetivo_tipo`, `objetivo_id`, `resultado`, `folio`,
`creado_en`) para: editar cliente ajeno, (re)activar/desactivar cliente ajeno, consultar
historial ajeno, asignar rol/permisos, iniciar y completar restablecimiento. Nunca
contraseñas, tokens, OTP ni datos personales adicionales. No hay endpoint que la exponga
(es un rastro para revisión interna/entrega, no un reporte de producto).

La reversión registra su folio, actor y cuenta en la misma transacción que el débito.
Los rechazos HTTP administrativos autenticados se auditan después de que el servicio
termina, incluso si la transacción fue revertida. Estos rechazos genéricos registran
objetivo `HTTP` sin extraer identificadores de cuerpos no validados.

## 7. Variables de entorno

Ninguna nueva. Reutiliza `spring.mail.*` / `gpago.mail.from` ya configurados para el OTP de
inicio de sesión (Mailjet en Render, buzón local en pruebas).

## 8. Limitaciones conocidas

- Los límites de tasa son por proceso (en memoria): con varias instancias, cada una lleva
  su propio conteo.
- La recuperación se completa en `/restablecer` en la web o en «¿Olvidaste tu contraseña?»
  en Flutter. El titular pega el código del correo; no se incluye el secreto en la URL.
- Los límites de recuperación usan memoria acotada (10 000 claves por limitador), por
  correo y origen de red. El origen lo determina el servidor; no se confía en cabeceras
  arbitrarias. Tras un proxy puede agrupar varios usuarios. Para varias instancias hay
  que usar un limitador compartido y configurar los proxies de confianza.

## 9. Interfaz y procedimiento de revisión

Web y Flutter conservan Inicio, Servicios, Historial propio y Perfil. Un ejecutivo ve
Gestión con clientes, cuentas y usuarios paginados; desde ahí puede crear un cliente,
editar el expediente, (re)activarlo, consultar su historial, administrar permisos,
iniciar recuperación o registrar una reversión, según autorización del servidor.
Flutter accede a Abonos desde Gestión. Ningún formulario sobrescribe `cuentas.saldo`.
Las cuentas marcadas por el servidor como `saldoDemostracion` muestran que su dinero es
ficticio y que no permite pagos reales. La marca es de solo lectura y no se limpia
al revertir. Refrescar saldo permite ver cambios registrados desde otro dispositivo.

1. Respaldar y revisar V16/V17 antes de desplegar; ambas migraciones están pendientes de
   aplicar en el entorno desplegado por este trabajo. No editar migraciones que ya se
   hubieran aplicado: en ese caso preparar una nueva migración incremental.
2. Aplicar Flyway con el backend actualizado; nunca crear tablas manuales en paralelo.
3. Ejecutar el procedimiento controlado anterior para el primer gestor, con el correo
   correcto, y volver a iniciar sesión. No se ha ejecutado aquí.
4. Conceder permisos explícitos a un segundo ejecutivo; no intentar editar los propios.
5. Revisar que CLIENTE recibe 403 al invocar administración, que un ejecutivo sin permiso
   recibe 403, y que cambios de rol, estado o contraseña invalidan una sesión abierta.
6. Fondear solo en demostración con el flag ya documentado, revertir el abono y verificar
   constancias, saldo, reserva y marca ficticia. Los pagos reales siguen bloqueados para
   esa cuenta. No activar flags de GestoPago para comprobar la interfaz.

No se realizaron despliegues, cambios en Neon/Render ni llamadas financieras externas.
La evidencia de intento real con GestoPago sigue siendo una verificación separada.
