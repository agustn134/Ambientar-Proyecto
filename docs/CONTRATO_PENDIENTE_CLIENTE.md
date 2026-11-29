# Dependencias de contrato detectadas por el cliente Flutter

Fecha: 2026-11-28. Se contrastó con `PagoController`, `PagoService`,
`GestoPagoContratoService` y `GlobalExceptionHandler`.

## 1. Recuperar un pago cuando el POST inicial agotó el tiempo y no hay UUID

- Documentado hoy: repetir `POST /api/gestopago/pagos` con la MISMA
  `Idempotency-Key` y el MISMO cuerpo devuelve la misma operación
  (OpenAPI de `PagoController.crear`; `PagoService.crear` busca por clave y
  huella antes de validar el contrato o llamar a nada externo; el envío al
  proveedor ocurre después por outbox).
- Limitación: no existe consulta por clave (`GET`). Si el primer envío nunca
  llegó, la repetición lo registra por primera vez (reserva fondos). Por eso la
  app no lo hace sola: solo por acción explícita, una a la vez, con el aviso
  correspondiente.
- Ampliación solicitada: `GET /api/gestopago/pagos?idempotencyKey=...` (solo
  lectura, 404 si no existe) para saber si la operación existe sin crearla.

## 2. Reglas de destino por producto

- Hoy `GET /api/gestopago/productos` y `POST /pagos/validar` no devuelven
  longitud mínima/máxima, obligatoriedad ni formato de referencia o teléfono.
  El único límite que conoce el cliente es el del DTO (`referencia` ≤ 100).
- El backend aplica reglas más estrictas (p. ej. referencia ≤ 20 en destino
  REFERENCIA) y responde solo con `codigo` (`REFERENCIA_INVALIDA`,
  `DESTINO_NO_SOPORTADO`, `TELEFONO_INVALIDO`, ...); el cliente las muestra
  junto al campo y conserva lo escrito.
- Ampliación solicitada: incluir en el producto (o en la respuesta de validar)
  `destino` (`TELEFONO|REFERENCIA|FIJO`), `referenciaMin`, `referenciaMax`,
  `referenciaObligatoria` y `habilitadoParaCompra`. El cliente ya acepta
  `ReglasDestinoProducto` en `PurchaseController`.

## 3. Catálogo

- Sin imagen, dominio del servicio ni nombre de categoría: los nombres salen del
  mapeo documentado del proveedor y los logos de Logo.dev con mapeo verificado
  (`docs/LOGOS_PROCEDENCIA.md`).
- Ampliación solicitada: `dominioOficial` por `idServicio`, aprobado por el
  proyecto.

## 4. Disponibilidad previa al login

- No hay endpoint de salud. La app usa `GET /catalogos/sexos` (público,
  solo lectura). Ampliación sugerida: `GET /actuator/health` o
  `/salud` público, sin base de datos.
