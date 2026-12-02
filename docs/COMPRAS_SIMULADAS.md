# Compras de demostración desde el catálogo guardado

El perfil `simulacion` compra todos los productos activos de `gestopago_productos` con identificadores de servicio y producto. No agrega productos fijos ni consulta GestoPago. Un catálogo vacío significa que se debe cargar el catálogo en la base usada por ese despliegue; no se copian datos de otra base automáticamente.

Reglas locales de la demostración:
- Categoría 13 o nombres que indiquen recarga, móvil o tiempo aire: teléfono de 10 dígitos.
- Los demás servicios: referencia del recibo/contrato de 1 a 100 letras, números o guiones; no pide teléfono ni cuenta bancaria destino.
- Precio positivo guardado: importe fijo. Precio cero/nulo: importe de $1 a $10,000 MXN, con hasta dos decimales.
- Estas reglas son de simulación; no acreditan el contrato comercial de ningún proveedor.

La web revisa los datos con POST `/api/simulacion/pagos/validar`. Al confirmar, se revalidan, se verifica propiedad y cuenta activa, y se reserva saldo mediante bloqueo en PostgreSQL. La clave de idempotencia recupera una compra repetida sin volver a reservar. El proceso captura una sola vez, descuenta `simulacion_saldos` y encola un ticket; ante rechazo libera la reserva. Los estados inciertos conservan la reserva hasta conciliación local. El worker está activo por defecto para completar reservas aunque se cierre el navegador.

El saldo usado es exclusivamente `simulacion_saldos`, separado del fondeo administrativo y `cuentas.saldo`. Para pruebas controladas existe POST `/api/simulacion/cuentas/{id}/fondear` sobre la cuenta propia. No se agrega autofondeo a la interfaz de clientes. No es un depósito real. El perfil de pagos reales sigue deshabilitado.

El historial y ticket se construyen con los datos guardados al comprar: folio, fecha, producto, servicio, monto, UPC interno, referencia enmascarada y `legend`. Cambiar el catálogo después no cambia el ticket. El envío SMTP usa Mailjet y una cola con reintentos; `estadoCorreo` refleja PENDIENTE, ENVIADO o REQUIERE_REVISION. Un fallo del correo nunca repite el cargo. La opción imprimir/guardar PDF conserva el ticket desde la web.

Configuración: `SPRING_PROFILES_ACTIVE=render,simulacion`, base con catálogo cargado, `SIMULACION_STORAGE_KEY_BASE64` válida y configuración SMTP existente. `simulacion.worker.enabled=true`. No se necesitan credenciales ni llamadas de GestoPago para comprar.

Validación local (1 de diciembre de 2026): 61 pruebas Node aprobadas; 31 pruebas Java aprobadas sin omisiones, incluidas 18 contra PostgreSQL 17 aislado (reservas, concurrencia, idempotencia, captura/liberación única, recuperación, acceso cruzado, historial y cola de correo). El catálogo parametrizado incluye 1,500 productos. La prueba SMTP usa un emisor controlado y comprueba MIME: no acredita entrega a un buzón real. La prueba `PagoSimuladoAplicacionTest` de arranque completo fue interrumpida al permanecer en la configuración de logging de Spring; no se reporta como aprobada. El contenedor de pruebas quedó detenido. No se modificaron bases desplegadas ni se publicó esta tarea.
