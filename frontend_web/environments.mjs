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
    descripcion: 'Backend principal de GPago.',
    baseUrl: PRINCIPAL_BASE_URL,
    simulado: false,
  }),
  simulacion: Object.freeze({
    id: 'simulacion',
    etiqueta: 'Simulación',
    descripcion: 'Pagos ficticios en un servicio y base de datos independientes.',
    baseUrl: SIMULACION_BASE_URL,
    swaggerUrl: `${SIMULACION_BASE_URL}/swagger-ui.html`,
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
 * Resuelve la URL base inicial a partir de la barra de direcciones.
 *  - `?entorno=simulacion` selecciona la simulación; cualquier otro valor deja el principal.
 *  - `?apiBase=` solo se acepta si la página se sirve desde loopback Y la URL también es loopback
 *    (desarrollo). Un enlace externo con `?apiBase=https://otro-sitio` se ignora: de otro modo
 *    podría redirigir credenciales y OTP a un servidor ajeno.
 */
export function resolverBaseUrlInicial({ search = '', hostname = '' } = {}) {
  const params = new URLSearchParams(search);
  const apiBase = params.get('apiBase');
  if (apiBase && LOOPBACK.has(String(hostname).toLowerCase()) && LOOPBACK.has(hostOf(apiBase))) {
    return { baseUrl: apiBase, entorno: 'local', ignorada: null };
  }
  const entorno = params.get('entorno') === 'simulacion' ? 'simulacion' : 'principal';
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
