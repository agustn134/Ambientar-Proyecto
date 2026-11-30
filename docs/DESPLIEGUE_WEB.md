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
