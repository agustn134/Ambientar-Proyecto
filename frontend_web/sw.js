/**
 * Service Worker de GPago Web.
 * - Versión de caché explícita: al cambiar CACHE_VERSION se descartan las cachés anteriores.
 * - Red primero (revalidando) para el shell; la caché solo sirve sin conexión.
 * - Nunca cachea auth, datos personales, saldos ni pagos (ni respuestas con Authorization).
 * - Navegaciones a rutas de la app sin conexión devuelven el shell (/index.html).
 * - La nueva versión espera a que el usuario la acepte (SKIP_WAITING): el JWT vive solo en memoria.
 */
export const CACHE_VERSION = '2026.12.02-32';
export const CACHE_NAME = `gpago-shell-${CACHE_VERSION}`;

export const SHELL_ASSETS = [
  '/', '/index.html', '/offline.html', '/styles.css', '/app.mjs', '/controller.mjs', '/purchase-rules.mjs',
  '/views.mjs', '/catalog-filtros.mjs', '/views-auth.mjs', '/registro.mjs', '/registro-controller.mjs',
  '/views-fondeo.mjs', '/views-gestion.mjs', '/views-restablecimiento.mjs',
  '/identificadores.mjs',
  '/landing-motion.mjs',
  '/landing-content.mjs',
  '/assets/gpago-access.png',
  '/router.mjs', '/environments.mjs', '/ui.mjs', '/api-client.mjs', '/session-store.mjs',
  '/manifest.json', '/icons/icon-192.png', '/assets/gpago-logo.svg', '/icons/icon-512.png',
];

const SHELL_PATH_SET = new Set(SHELL_ASSETS);

const SENSITIVE_PREFIXES = [
  '/auth/', '/usuarios/', '/clientes/', '/cuentas/', '/catalogos/',
  '/api/', '/actuator/', '/v3/', '/swagger-ui',
];

function hasAuthorizationHeader(headers) {
  if (!headers) return false;
  if (typeof headers.has === 'function') {
    return headers.has('Authorization') || headers.has('authorization');
  }
  return Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
}

/** Solo GET sin Authorization, mismo origen, ruta exacta del shell versionado. */
export function isCacheableShellRequest(urlStr, method = 'GET', headers = null, baseOrigin = 'https://gpago.local') {
  if (String(method || 'GET').toUpperCase() !== 'GET') return false;
  if (hasAuthorizationHeader(headers)) return false;
  let parsed;
  try {
    parsed = new URL(urlStr, baseOrigin);
  } catch {
    return false;
  }
  if (parsed.origin !== baseOrigin) return false;
  if (parsed.search && parsed.pathname !== '/') return false;
  if (SENSITIVE_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) return false;
  return SHELL_PATH_SET.has(parsed.pathname);
}

/** Navegación a una ruta de la app (p. ej. /servicios): sin red se responde con el shell. */
export function isAppNavigation(urlStr, mode = 'navigate', method = 'GET', baseOrigin = 'https://gpago.local') {
  if (mode !== 'navigate' || String(method).toUpperCase() !== 'GET') return false;
  let parsed;
  try {
    parsed = new URL(urlStr, baseOrigin);
  } catch {
    return false;
  }
  if (parsed.origin !== baseOrigin) return false;
  if (SENSITIVE_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) return false;
  if (SHELL_PATH_SET.has(parsed.pathname)) return false;
  return !/\.[A-Za-z0-9]+$/.test(parsed.pathname);
}

const OFFLINE_503 = () => new Response('Sin conexión con GPago', {
  status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
});

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function' && typeof self.caches !== 'undefined') {
  self.addEventListener('install', (event) => {
    // Sin skipWaiting automático: la página ofrece "Actualizar ahora".
    event.waitUntil(
      self.caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS.map((p) => new Request(p, { cache: 'reload' })))),
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      self.caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => self.caches.delete(k))))
        .then(() => self.clients.claim()),
    );
  });

  self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  });

  self.addEventListener('fetch', (event) => {
    const req = event.request;
    const baseOrigin = self.location?.origin || 'https://gpago.local';

    if (isAppNavigation(req.url, req.mode, req.method, baseOrigin)) {
      event.respondWith(
        fetch(req).catch(async () => (await self.caches.match('/index.html')) || (await self.caches.match('/offline.html')) || OFFLINE_503()),
      );
      return;
    }
    if (!isCacheableShellRequest(req.url, req.method, req.headers, baseOrigin)) return;

    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkRes) => {
          if (networkRes && networkRes.ok && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            event.waitUntil(self.caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)));
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await self.caches.match(req);
          if (cached) return cached;
          if (req.mode === 'navigate') {
            const offline = await self.caches.match('/offline.html');
            if (offline) return offline;
          }
          return OFFLINE_503();
        }),
    );
  });
}
