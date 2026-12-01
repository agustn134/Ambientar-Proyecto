/**
 * Enrutador por History API (rutas con ruta real, no hash) sin dependencias.
 * Las rutas protegidas solo se muestran con sesión; el JWT vive en memoria, así que un
 * refresco de página en una ruta protegida vuelve a /login conservando `?next=` (solo ruta
 * interna validada, jamás una URL externa).
 */
export const ROUTES = Object.freeze({
  landing: { path: '/', protegida: false, titulo: 'Inicio' },
  login: { path: '/login', protegida: false, titulo: 'Iniciar sesión' },
  otp: { path: '/verificacion', protegida: false, titulo: 'Verificación en dos pasos' },
  conflicto: { path: '/sesion-activa', protegida: false, titulo: 'Sesión activa en otra plataforma' },
  registro: { path: '/crear-cuenta', protegida: false, titulo: 'Crear cuenta' },
  restablecimiento: { path: '/restablecer', protegida: false, titulo: 'Restablecer contraseña' },
  inicio: { path: '/inicio', protegida: true, titulo: 'Inicio' },
  servicios: { path: '/servicios', protegida: true, titulo: 'Servicios' },
  detalle: { path: '/servicios/:id', protegida: true, titulo: 'Detalle del servicio' },
  pagar: { path: '/pagar', protegida: true, titulo: 'Pagar servicio' },
  historial: { path: '/historial', protegida: true, titulo: 'Historial' },
  comprobante: { path: '/historial/:id', protegida: true, titulo: 'Comprobante' },
  perfil: { path: '/perfil', protegida: true, titulo: 'Perfil' },
  fondeo: { path: '/fondeo', protegida: true, titulo: 'Fondeo de demostración' },
  gestion: { path: '/gestion', protegida: true, titulo: 'Gestión de clientes y usuarios' },
  noEncontrada: { path: '/404', protegida: false, titulo: 'Página no encontrada' },
});

/** Pestaña de navegación asociada a cada ruta (para `aria-current`). */
export const NAV_ITEMS = Object.freeze([
  { name: 'inicio', tab: 'home', etiqueta: 'Inicio', icono: 'home', path: '/inicio' },
  { name: 'servicios', tab: 'catalog', etiqueta: 'Servicios', icono: 'grid', path: '/servicios' },
  { name: 'historial', tab: 'history', etiqueta: 'Historial', icono: 'history', path: '/historial' },
  { name: 'perfil', tab: 'profile', etiqueta: 'Perfil', icono: 'person', path: '/perfil' },
  { name: 'fondeo', tab: 'fondeo', etiqueta: 'Fondeo', icono: 'wallet', path: '/fondeo', soloEjecutivo: true },
  { name: 'gestion', tab: 'gestion', etiqueta: 'Gestión', icono: 'shield', path: '/gestion', soloEjecutivo: true },
]);

const TAB_TO_ROUTE = { home: 'inicio', catalog: 'servicios', purchase: 'pagar', history: 'historial', profile: 'perfil', fondeo: 'fondeo', gestion: 'gestion' };
const ROUTE_TO_TAB = {
  inicio: 'home', servicios: 'catalog', detalle: 'catalog', pagar: 'purchase', historial: 'history',
  comprobante: 'history', perfil: 'profile', fondeo: 'fondeo', gestion: 'gestion',
};

export function tabParaRuta(name) {
  return ROUTE_TO_TAB[name] ?? null;
}

export function rutaParaTab(tab) {
  return TAB_TO_ROUTE[tab] ?? 'inicio';
}

function normalizar(pathname) {
  const raw = String(pathname || '/').split('?')[0].split('#')[0];
  const sinBarraFinal = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  return sinBarraFinal || '/';
}

/** Interpreta un pathname; '/' corresponde a la landing pública (si hay sesión, el guardián redirige a /inicio). */
export function parseRoute(pathname) {
  const p = normalizar(pathname);
  if (p === '/' || p === '/index.html') return { name: 'landing', params: {} };
  for (const [name, def] of Object.entries(ROUTES)) {
    if (!def.path.includes(':')) {
      if (def.path === p) return { name, params: {} };
      continue;
    }
    const base = def.path.split('/:')[0];
    if (p.startsWith(`${base}/`)) {
      const id = decodeURIComponent(p.slice(base.length + 1));
      if (id && !id.includes('/') && id.length <= 80 && /^[A-Za-z0-9._-]+$/.test(id)) {
        return { name, params: { id } };
      }
    }
  }
  return { name: 'noEncontrada', params: {} };
}

export function pathFor(name, params = {}) {
  const def = ROUTES[name];
  if (!def) return ROUTES.inicio.path;
  if (!def.path.includes(':')) return def.path;
  const id = params.id;
  if (id === undefined || id === null || id === '') return def.path.split('/:')[0];
  return def.path.replace(':id', encodeURIComponent(String(id)));
}

export function esRutaProtegida(name) {
  return Boolean(ROUTES[name]?.protegida);
}

/** `next` solo puede ser una ruta interna conocida y protegida; nunca una URL externa. */
export function sanitizarNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return null;
  }
  const parsed = parseRoute(next);
  if (!esRutaProtegida(parsed.name)) return null;
  return pathFor(parsed.name, parsed.params);
}

/**
 * Guardián de rutas. `stage` es el estado del controlador ('login'|'otp'|'conflict'|'register'|'home').
 * Devuelve la ruta efectiva y si debe reemplazarse la entrada del historial.
 */
export function resolverRuta({ name, params = {} }, { stage, tieneDesafio = false, tieneConflicto = false }) {
  const autenticado = stage === 'home';
  if (esRutaProtegida(name)) {
    if (!autenticado) return { name: 'login', params: {}, replace: true, next: pathFor(name, params) };
    return { name, params, replace: false };
  }
  if (name === 'noEncontrada') return { name, params: {}, replace: false };
  if (autenticado) return { name: 'inicio', params: {}, replace: true };
  if (name === 'otp' && !tieneDesafio) return { name: 'login', params: {}, replace: true };
  if (name === 'conflicto' && !tieneConflicto) return { name: 'login', params: {}, replace: true };
  return { name, params, replace: false };
}

/** Ruta que corresponde a un `stage` de autenticación. */
export function rutaDeStage(stage) {
  if (stage === 'landing') return 'landing';
  if (stage === 'otp') return 'otp';
  if (stage === 'conflict') return 'conflicto';
  if (stage === 'register') return 'registro';
  if (stage === 'home') return 'inicio';
  return 'login';
}
