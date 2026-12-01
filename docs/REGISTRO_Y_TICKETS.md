# Registro, logos y tickets

Registro web y Flutter en siete pasos: nombres; nacimiento y nacionalidad; CURP/RFC; domicilio; contacto; ocupación; seguridad y revisión. La validación en vivo afecta al campo editado, conserva errores previos y valida todo el paso al avanzar.

El domicilio reutiliza SEPOMEX mediante la API local del backend para completar colonia, municipio y estado. Las ocupaciones son sugerencias locales editables, no una taxonomía oficial. Los prefijos de CURP (16 caracteres) y RFC (10) son orientativos: los últimos 2 y 3 caracteres oficiales debe completarlos el usuario. No se consulta RENAPO/SAT ni se inventan homoclaves; los identificadores completados no se sobrescriben. La entidad de nacimiento es independiente del domicilio.

## Contratos nuevos

- GET /catalogos/entidades-nacimiento y /catalogos/ocupaciones.
- POST /clientes/correo-disponible, cuerpo con propiedad correo; devuelve datos.disponible. Formato inválido: 400; límite de consultas: 429. Solo booleano público, sin datos del usuario. Se comprueba antes de salir de contacto; la restricción única del registro sigue impidiendo duplicados concurrentes.
- El comprobante incorpora leyendaProducto y codigoProveedor; la operación también expone el código saneado cuando existe.

## Comprobantes y correo

Flyway V18 guarda legend al reservar y crea pago_correos_ticket. Para operaciones anteriores recupera la leyenda del catálogo vigente al migrar, sin acreditar su versión histórica. Se muestra UPC y leyenda cuando existen, sin inventarlos.

Solo CAPTURED encola el correo en la misma transacción de captura. Repetir la confirmación no duplica cargo ni tarea. FAILED y UNKNOWN conservan constancias sin afirmar pago confirmado. SMTP usa la configuración existente SPRING_MAIL_* y GPAGO_MAIL_FROM, HTML GPago con alternativa de texto; no reutiliza la plantilla OTP. Sin configuración, la cola espera. Worker cada 30 segundos, lease 5 minutos, máximo 5 intentos separados 15 minutos. Un fallo de correo no reenvía ni revierte pagos. No hay envío masivo de comprobantes históricos.

SMTP no garantiza entrega exactamente una vez: una caída después del envío y antes de marcar entrega puede duplicar el correo, nunca el cargo.

Si el proveedor devuelve código -1, se muestra indisponibilidad. Un timeout sin respuesta no inventa ese código: conserva UNKNOWN y reserva hasta conciliación.

## Despliegue y verificación

Estos cambios son locales. Falta publicar y desplegar backend/web y compilar la aplicación móvil. Flyway aplicará V18 al desplegar el backend. No se cambiaron Render, Neon, credenciales ni flags. No se ejecutaron pagos ni correos reales. Las pruebas controladas no acreditan disponibilidad de GestoPago ni entrega SMTP real.
