/**
 * Entornos conocidos de GPago Web.
 *
 * - `principal`: backend público (pagos reales deshabilitados por política del proyecto
 *   mientras no exista un escenario sin cargo autorizado por el proveedor).
 * - `simulacion`: servicio Render y base Neon independientes, perfil `simulacion`.
 *   Sus pagos ficticios viven bajo `/api/simulacion` con un flujo distinto (crear →
 *   procesar → conciliar). La Web NO envía nunca operaciones al contrato `/api/gestopago/*`
 *   cuando el entorno es simulación (ver `GpagoWebApiClient`).
 * - `local`: solo para desarrollo en loopback.
 */
export const PRINCIPAL_BASE_URL = 'https://ambientar-proyecto.onrender.com';
export const SIMULACION_BASE_URL = 'https://gpago-simulacion.onrender.com';

export const ENTORNOS = Object.freeze({
  principal: Object.freeze({
    id: 'principal',
    etiqueta: 'Principal',
    descripcion: 'Servicio principal de GPago.',
    baseUrl: PRINCIPAL_BASE_URL,
    simulado: false,
  }),
  simulacion: Object.freeze({
    id: 'simulacion',
    etiqueta: 'Simulación',
    descripcion: 'Entorno de práctica con dinero ficticio, separado del servicio principal.',
    baseUrl: SIMULACION_BASE_URL,
    simulado: true,
  }),
});

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function origenNormalizado(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

/** Devuelve 'principal' | 'simulacion' | 'local' | 'desconocido' para una URL base. */
export function entornoDeBaseUrl(baseUrl) {
  const origen = origenNormalizado(baseUrl);
  if (!origen) return 'desconocido';
  if (origen === origenNormalizado(ENTORNOS.principal.baseUrl)) return 'principal';
  if (origen === origenNormalizado(ENTORNOS.simulacion.baseUrl)) return 'simulacion';
  if (LOOPBACK.has(hostOf(baseUrl))) return 'local';
  return 'desconocido';
}

/**
 * Resuelve la URL base inicial.
 *  - El entorno lo fija el despliegue (`entornoConfigurado`, leído de la etiqueta
 *    `<meta name="gpago-entorno">` que `server.mjs` rellena con `GPAGO_ENTORNO`). El usuario ya no
 *    puede cambiarlo desde la interfaz ni con un parámetro de la URL.
 *    Sin valor o con uno desconocido se usa el principal.
 *  - `?apiBase=` solo se acepta si la página se sirve desde loopback Y la URL también es loopback
 *    (desarrollo). Un enlace externo con `?apiBase=https://otro-sitio` se ignora: de otro modo
 *    podría redirigir credenciales y OTP a un servidor ajeno.
 */
export function resolverBaseUrlInicial({ search = '', hostname = '', entornoConfigurado = '' } = {}) {
  const params = new URLSearchParams(search);
  const apiBase = params.get('apiBase');
  if (apiBase && LOOPBACK.has(String(hostname).toLowerCase()) && LOOPBACK.has(hostOf(apiBase))) {
    return { baseUrl: apiBase, entorno: 'local', ignorada: null };
  }
  const entorno = entornoConfigurado === 'simulacion' ? 'simulacion' : 'principal';
  return {
    baseUrl: ENTORNOS[entorno].baseUrl,
    entorno,
    ignorada: apiBase ? 'apiBase' : null,
  };
}

export function etiquetaEntorno(id) {
  if (id === 'local') return 'Local (desarrollo)';
  return ENTORNOS[id]?.etiqueta ?? 'Desconocido';
}
