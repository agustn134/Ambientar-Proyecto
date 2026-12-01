# Despliegue de la Web PWA de GPago

Estado verificado: **el frontend no tiene alojamiento público configurado** (el `Dockerfile` de la raíz es solo del backend). Nada de lo siguiente se ha ejecutado ni publicado.

## Qué se preparó (local)
- `frontend_web/Dockerfile` y `.dockerignore`: Node 22 alpine que sirve el shell con `server.mjs` (`HOST=0.0.0.0`, `PORT=8080`), sin `tests/`.
- `frontend_web/render.yaml`: blueprint de referencia (servicio web Docker, `rootDir: frontend_web`, sin autodeploy).
- `server.mjs`: fallback SPA (refresco en `/servicios/abc`, `/historial`…), `Cache-Control: no-cache` en HTML/JS/CSS, CSP, 405 en métodos no GET/HEAD, 404 en archivos inexistentes y `/tests`.
- `sw.js`: caché versionada (`CACHE_VERSION`); **al publicar una versión nueva, cambia `CACHE_VERSION`** para que los clientes actualicen.

## Pasos exactos para publicar (los ejecuta el usuario)
1. Publica tus cambios en GitHub tú mismo (ver comando al final del informe).
2. Render → New → Web Service → repo `agustn134/Ambientar-Proyecto`, rama de trabajo.
   Runtime **Docker**, Root Directory `frontend_web`, Dockerfile `./Dockerfile`, Health check `/`. Auto-deploy desactivado.
3. Cuando tenga URL (p. ej. `https://gpago-web.onrender.com`), en el servicio del **backend** (Render → Environment) añade ese origen a `CORS_ALLOWED_ORIGINS` (lista separada por comas; conserva los orígenes existentes) y redespliega el backend. Sin esto el navegador bloqueará las llamadas.
4. Si la URL no es `*.onrender.com`, agrega ese origen también al `connect-src`/`frame` de la CSP solo si cambia el backend (el `connect-src` ya permite los dos backends actuales).
5. Verifica: abre la URL por HTTPS, refresca en `/servicios`, instala la PWA, publica un cambio y confirma que aparece el aviso de actualización.

## Entornos
- Principal: `https://ambientar-proyecto.onrender.com` (por defecto).
- Simulación: `?entorno=simulacion` o selector en el login; la Web bloquea `/api/gestopago/*` en simulación. Los pagos ficticios se hacen en `https://gpago-simulacion.onrender.com/swagger-ui.html`.

## Límites
- JWT solo en memoria: al refrescar hay que iniciar sesión de nuevo (decisión de seguridad).
- Instalabilidad y flujo de actualización del SW requieren navegador + HTTPS; no verificados aquí.

## Entorno (principal o simulación)

La interfaz pública ya no ofrece selector de entorno, campo de URL ni enlaces a Swagger. El entorno lo fija cada despliegue:

- `GPAGO_ENTORNO=principal` (predeterminado) apunta al backend principal.
- `GPAGO_ENTORNO=simulacion` apunta al backend de simulación y muestra el aviso de dinero ficticio.

Es una variable del **servidor** (`server.mjs`): al servir `index.html` rellena `<meta name="gpago-entorno">`. Un hosting puramente estático no puede leer variables de entorno en ejecución; allí el valor queda en `principal`. Para la simulación, crea un servicio web aparte con `GPAGO_ENTORNO=simulacion`. En desarrollo local, `?apiBase=` sigue aceptándose solo desde loopback.

## Recargas en el Static Site público (corrección aplicada)

El 1 de diciembre de 2026 se configuró en el panel de gpago-web, Static Site
srv-dc6t03vavr4c73fpipug, Redirects/Rewrites:

| Source | Destination | Action |
|---|---|---|
| /* | /index.html | Rewrite |

Esta regla hace que los enlaces directos y recargas de /inicio, /login y
/crear-cuenta carguen el shell y después el router de la aplicación. No es una
redirección 301/302 ni modifica las reglas del backend. Render conserva los
archivos existentes (CSS, JS, imágenes) al aplicar la regla comodín.

Se verificaron en navegador la navegación directa a /inicio (redirige al login
cuando no hay sesión), la recarga de ese login y el enlace directo al registro.
El ajuste se guardó directamente en Render; no requiere nuevo commit ni deploy.
Al recrear el Static Site debe conservarse esta regla. La configuración Docker
anterior es una alternativa: el sitio público actual es estático y no ejecuta
server.mjs ni su fallback de rutas.

Fuente: https://render.com/docs/redirects-rewrites

## Compra web en el entorno simulado

La web conecta catálogo, saldo, compra, procesamiento, recuperación por clave,
historial paginado y detalle a `/api/simulacion`. Nunca usa `/api/gestopago`
para una operación ficticia. La confirmación usa el escenario EXITO; el importe
se descuenta exclusivamente de `simulacion_saldos`. El resultado se conserva
antes de procesar para poder consultarlo si se pierde la respuesta.

El HTML estático y el servidor Node seleccionan simulación por defecto.
`GPAGO_ENTORNO=principal` permite publicar la integración principal separadamente.
Reinicia `node frontend_web/server.mjs` después de actualizarlo. En un Static Site,
la etiqueta meta de index.html fija el entorno; una variable de runtime no cambia HTML estático.

Antes de usarlo en Render: desplegar este backend en el servicio con perfil
`simulacion`, aplicar V19 y configurar SMTP/Mailjet y SIMULACION_STORAGE_KEY_BASE64
allí. Son usuarios, cuentas y saldo del entorno aislado; no se trasladan los del
principal. El catálogo extendido requiere productos activos en su base local.
El endpoint de fondeo ficticio existente es POST /api/simulacion/cuentas/{id}/fondear.

El ticket se obtiene de la operación persistida y el correo se encola únicamente
tras CAPTURED. Su envío requiere el worker y Mailjet configurados; una compra
exitosa no prueba la entrega del correo. Los tickets identifican la simulación
explícitamente. No se hicieron transacciones externas ni envíos de correo en las pruebas.
