# Dependencias de contrato detectadas por el cliente Flutter

Fecha: 2026-11-28. Se contrastó con `PagoController`, `PagoService`,
`GestoPagoContratoService` y `GlobalExceptionHandler`.

## 1. Recuperar un pago cuando el POST inicial agotó el tiempo y no hay UUID

- Documentado hoy: repetir `POST /api/gestopago/pagos` con la MISMA
  `Idempotency-Key` y el MISMO cuerpo devuelve la misma operación
  (OpenAPI de `PagoController.crear`; `PagoService.crear` busca por clave y
  huella antes de validar el contrato o llamar a nada externo; el envío al
  proveedor ocurre después por outbox).
- Resuelto localmente (2026-11-30): `GET /api/gestopago/pagos/por-clave` con la
  cabecera `Idempotency-Key` consulta la operación propia sin crearla ni
  reservar fondos (200 con el estado persistido, 404 si no existe para ese
  cliente). Web y Flutter lo usan en «Consultar estado» y para recuperar una
  respuesta perdida; ya no se reenvía el `POST`. Si responde 404, la operación
  no quedó registrada y solo entonces el usuario puede reintentar por acción
  explícita con la misma clave.
- Pendiente de acreditar con GestoPago real: el backend no consulta al
  proveedor por un folio propio; `UNKNOWN` se concilia con `confirmTx` dentro de
  la ventana documentada. Fuera de ella queda en revisión manual.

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

## Captura de datos según la regla del producto

El catálogo local incorpora `reglasCompra` en cada producto: habilitado, destino,
requiereReferencia, límites de referencia e importes mínimo, máximo y fijo.
Estos datos provienen de `gestopago.contrato.productos`, no de inferencias por
nombre, categoría o el código `tipoReferencia`. No contienen credenciales.

La web y Flutter no ofrecen un selector para cambiar el destino: solicitan el
número para TELEFONO, la referencia del recibo cuando corresponde, o ningún dato
adicional para un destino fijo. Teléfono y referencia pueden ser requeridos juntos.
La referencia identifica el recibo/contrato, no una transferencia bancaria.

Un producto activo en el catálogo no implica que tenga una política de compra
habilitada. Sin política o con datos de catálogo inconsistentes, la compra se
bloquea antes de prevalidar. El backend sigue revalidando la solicitud completa.
No se añadieron autorizaciones ni flags para habilitar nuevos productos o pagos.
El backend actualizado debe desplegarse junto con los clientes; un catálogo de
una versión anterior sin `reglasCompra` se bloquea de forma conservadora.
