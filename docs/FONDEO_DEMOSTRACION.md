# Fondeo administrativo de demostración

Abonos ficticios de aula que acreditan `cuentas.saldo` (el mismo saldo que consulta y
reserva el flujo de compra en `PagoController`/`PagoService`). **No representan depósitos
bancarios verificados y no fondean llamadas reales a GestoPago**: `gestopago.payment.enabled`
y `gestopago.reference.enabled` no se modifican con este módulo. La protección no depende
solo de esos flags: las cuentas fondeadas quedan marcadas persistentemente y el motor real
rechaza utilizarlas, aunque posteriormente se activen perfiles o pagos reales.

## 1. Asignar el rol/permiso de EJECUTIVO (procedimiento controlado, no un endpoint)

No existe ni existirá un endpoint público para esto. Se ejecuta directamente en la base de
datos del entorno donde se hará la demostración, nunca en producción salvo que lo pidas
expresamente:

```sql
-- Conceder (el profesor/ejecutivo ya debe tener una cuenta CLIENTE registrada normalmente)
UPDATE usuarios
   SET rol = 'EJECUTIVO', permiso_fondeo_demo = TRUE,
       permiso_consulta_clientes = TRUE, version_token = version_token + 1
 WHERE correo = 'correo-del-ejecutivo@dominio.com';
```

`version_token + 1` invalida de inmediato cualquier token emitido antes del cambio
(`UsuarioJwtValidator` lo revalida en cada petición): el ejecutivo debe volver a iniciar
sesión para que el nuevo rol surta efecto. Esto es automático, no requiere pasos extra.

Para revocar el permiso sin quitar el rol (por ejemplo, al terminar la demostración):

```sql
UPDATE usuarios
   SET permiso_fondeo_demo = FALSE, version_token = version_token + 1
 WHERE correo = 'correo-del-ejecutivo@dominio.com';
```

El rol EJECUTIVO por sí solo **no** basta para fondear: `FondeoDemoService` revalida
`permiso_fondeo_demo` contra la base de datos en cada petición, no solo el rol del token.
Ocultar el botón en la interfaz nunca sustituye esto.

## 2. Habilitar exclusivamente el fondeo de demostración

Deshabilitado por defecto en todos los perfiles (`fondeo.demo.habilitado=false`). Para la
sesión de demostración, exporta antes de arrancar el backend (o en las variables de entorno
del servicio, solo mientras dure la demo):

```
FONDEO_DEMO_HABILITADO=true
FONDEO_DEMO_MONTO_MAXIMO=500.00   # opcional; tope por abono, por defecto 500.00 MXN
```

Revierte esta variable al terminar la demostración. No activa ni modifica
`gestopago.payment.enabled`, `gestopago.reference.enabled` ni ningún secreto de Render.

## 3. Registrar un abono y comprobarlo

1. El profesor se registra normalmente como CLIENTE (`POST /clientes`, sin tocar nada).
2. El ejecutivo busca al cliente: `POST /clientes/listar` o `POST /clientes/buscar` (por
   correo, CURP, RFC o número de cuenta), luego `POST /clientes/cuentas` para ver sus
   cuentas activas. Estos endpoints ya existían y ya exigían `hasRole("EJECUTIVO")`; no se
   duplicaron.
3. El ejecutivo confirma y envía `POST /ejecutivo/abonos` con `Idempotency-Key`:
   ```json
   {"cuentaId": 45, "monto": 150.00, "motivo": "Fondeo de demostración en clase", "referencia": "DEMO-001"}
   ```
   Respuesta: folio, monto, motivo, referencia enmascarada, origen `DEMOSTRACION`, fecha del
   servidor y el saldo disponible recalculado en el servidor (nunca el que calculó el
   navegador).
4. El cliente comprueba el abono y su saldo actualizado con `GET /cuentas/me` (saldo) y
   `GET /abonos/me` (su propio movimiento, paginado) o `GET /abonos/{folio}` (detalle).

## 4. Qué saldo se modifica y qué lo consume

- Se modifica únicamente `cuentas.saldo` (columna real de la tabla `cuentas`).
- En la misma transacción se establece `cuentas.saldo_demostracion=true`. El saldo puede
  consultarse, pero no se puede reservar ni enviar una compra real con esa cuenta.
- La marca permanece al reiniciar o deshabilitar el fondeo. No existe una acción de interfaz
  para retirarla: apagar un flag no convierte dinero ficticio en fondos verificados.
- El worker vuelve a comprobar la marca inmediatamente antes de autorizar HTTP. Si encuentra
  una operación todavía no enviada sobre esa cuenta, la cierra como fallida y libera su reserva
  una sola vez, sin llamar al proveedor. La conciliación de operaciones ya enviadas se conserva.
- No se permite fondear una cuenta con operaciones RESERVED, PROCESSING o UNKNOWN. El bloqueo
  de cuenta es compartido con el motor real para evitar carreras entre fondeo y envío.
- **No** toca `simulacion_saldos`: ese saldo es exclusivo del perfil `simulacion`
  (`PagoSimuladoService`, servicio y base de Render independientes) y no se usa en esta
  demostración. El fondeo de demostración está deshabilitado bajo el perfil `simulacion`
  (`FondeoDemoRepository`/`Service`/`Controller` llevan `@Profile("!simulacion")`).
- El origen `DEMOSTRACION` queda grabado en cada fila de `pago_abonos_demo` y la constancia
  siempre incluye la leyenda «Abono de demostración — dinero ficticio de aula, no es un
  depósito bancario verificado».

### Concurrencia e idempotencia

La clave se vuelve a consultar dentro de la transacción después de bloquear la cuenta.
Las restricciones únicas son la última barrera entre cuentas e instancias. Si se produce
una colisión, se revierte primero toda la transacción (saldo y marca incluidos) y solo
después se recupera la operación ganadora en otra transacción. No se consulta dentro de una
transacción abortada de PostgreSQL ni se conserva un incremento de saldo del intento perdedor.

### Alcance de la demostración

Este fondeo demuestra administración y trazabilidad de saldo ficticio, no una compra real.
Para acreditar el intento de comunicación con GestoPago se necesita otro escenario y cuenta
con fondos verificados o un caso autorizado de pruebas del proveedor. No se sustituye una
llamada real por una respuesta simulada y un timeout se conserva como resultado incierto.

## 5. Riesgos y límites conocidos

- El límite de solicitudes de fondeo (`FondeoDemoRateLimiter`) es en memoria del proceso: con
  varias instancias del backend, cada una lleva su propio conteo. Aceptable para una
  demostración de una sola instancia; no es una defensa robusta en producción con múltiples
  réplicas.
- No hay reversión implementada. Un abono erróneo no se borra ni se corrige con otro abono
  positivo: requiere un movimiento compensatorio de débito, autorizado, idempotente y
  trazable, que respete las reservas. Tampoco debe retirar la marca de demostración.
