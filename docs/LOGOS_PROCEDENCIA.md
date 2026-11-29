# Procedencia de logos de servicios (app Flutter)

## Fuente: Logo.dev (endpoint de imágenes)

El contrato de `GET /api/gestopago/productos` no entrega imagen ni URL de logo.
La app resuelve logos con `https://img.logo.dev/{dominio}?token=pk_...` desde
`gpago_app/lib/widgets/gpago_service_visual.dart` (`GpagoServiceLogos`).

Condiciones consultadas el 2026-11-28 en
<https://www.logo.dev/docs/logo-images/introduction>:

- El endpoint de imágenes admite un dominio como identificador.
- La clave publicable (`pk_`) es la prevista para uso en cliente; la secreta
  (`sk_`) es solo para el JSON de `api.logo.dev/v2` en servidor. La app rechaza
  cualquier clave que no empiece por `pk_`.
- Parámetros usados: `size`, `format=png`, `fallback=404` (404 en lugar del
  monograma genérico, para mostrar el respaldo propio).
- Atribución: un proyecto comercial en el plan gratuito debe mostrar un enlace
  visible a Logo.dev en producción; proyectos personales y planes de pago no.
  GPago es un proyecto académico, pero la app muestra la atribución
  "Logos por Logo.dev" cuando la integración está activa (clave presente).
- Pendiente de confirmar por la persona responsable: plan contratado, límites
  de uso y restricción de dominios de la clave publicable. Las marcas
  pertenecen a sus titulares.

## Configuración

`gpago_app/.env` (fuera de Git): `LOGO_DEV_PUBLISHABLE_KEY=pk_...`. Sin clave
válida no se hace ninguna petición de imagen: se usa icono de categoría o
iniciales.

## Correspondencia `idServicio` → dominio oficial

Solo se agrega una fila cuando el dominio se verificó en el sitio oficial del
servicio **y** el `idServicio` se confirmó en el catálogo del proveedor. No se
generan dominios a partir del nombre.

| idServicio | Servicio (fuente del id) | Dominio oficial verificado | Evidencia (URL oficial, fecha) | Verificó |
|---|---|---|---|---|
| — | — | — | — | — |

Candidatos sin verificar (NO están en el mapeo):

| idServicio | Servicio | Estado |
|---|---|---|
| 78 | Oui Móvil (`docs/contrato-pagos-gestopago.md`, producto 219) | Dominio oficial sin verificar: las fuentes consultadas el 2026-11-28 eran notas de prensa y comparadores, no el sitio de la marca. |

Para el resto de servicios no hay lista `idServicio` ↔ nombre en el repositorio;
se necesita el catálogo real (`GET /api/gestopago/productos`) para armar la tabla.
