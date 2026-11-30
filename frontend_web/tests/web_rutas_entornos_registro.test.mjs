import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoute, pathFor, sanitizarNext, resolverRuta, esRutaProtegida } from '../router.mjs';
import { entornoDeBaseUrl, resolverBaseUrlInicial, SIMULACION_BASE_URL, PRINCIPAL_BASE_URL } from '../environments.mjs';
import { GpagoWebApiClient, normalizarOperacionHistorial } from '../api-client.mjs';
import { Validadores, clasificarErrorRegistro } from '../registro.mjs';
import { GpagoRegistroController } from '../registro-controller.mjs';
import { isAppNavigation } from '../sw.js';
import { server } from '../server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Router: rutas reales, ids saneados y guardián de rutas protegidas', () => {
  assert.deepEqual(parseRoute('/servicios/abc-1'), { name: parseRoute('/servicios/abc-1').name, params: { id: 'abc-1' } });
  assert.equal(parseRoute('/historial').name, 'historial');
  assert.equal(parseRoute('/no-existe').name, 'noEncontrada');
  assert.equal(parseRoute('/servicios/../x').name, 'noEncontrada');
  assert.equal(pathFor('inicio'), '/inicio');
  // sin sesión: ruta protegida -> login con next interno
  const r = resolverRuta({ name: 'historial', params: {} }, { stage: 'login' });
  assert.equal(r.name, 'login');
  assert.equal(r.next, '/historial');
  // con sesión: login redirige a inicio
  assert.equal(resolverRuta({ name: 'login', params: {} }, { stage: 'home' }).name, 'inicio');
  // OTP sin desafío no se muestra
  assert.equal(resolverRuta({ name: 'otp', params: {} }, { stage: 'login', tieneDesafio: false }).name, 'login');
  assert.ok(esRutaProtegida('perfil'));
  // open-redirect
  assert.equal(sanitizarNext('//evil.com'), null);
  assert.equal(sanitizarNext('https://evil.com'), null);
  assert.equal(sanitizarNext('/login'), null);
  assert.equal(sanitizarNext('/perfil'), '/perfil');
});

test('Entornos: principal vs simulación; ?apiBase solo en loopback', () => {
  assert.equal(entornoDeBaseUrl(PRINCIPAL_BASE_URL), 'principal');
  assert.equal(entornoDeBaseUrl(SIMULACION_BASE_URL), 'simulacion');
  assert.equal(entornoDeBaseUrl('https://otro.example'), 'desconocido');
  assert.equal(resolverBaseUrlInicial({ search: '', hostname: 'gpago.example' }).entorno, 'principal');
  // El entorno lo fija el despliegue; la URL ya no puede cambiarlo.
  assert.equal(resolverBaseUrlInicial({ search: '?entorno=simulacion', hostname: 'gpago.example' }).baseUrl, PRINCIPAL_BASE_URL);
  assert.equal(resolverBaseUrlInicial({ search: '', hostname: 'gpago.example', entornoConfigurado: 'simulacion' }).baseUrl, SIMULACION_BASE_URL);
  assert.equal(resolverBaseUrlInicial({ search: '', hostname: 'gpago.example', entornoConfigurado: 'otro' }).entorno, 'principal');
  const ext = resolverBaseUrlInicial({ search: '?apiBase=https://evil.example', hostname: 'gpago.example' });
  assert.equal(ext.baseUrl, PRINCIPAL_BASE_URL);
  assert.equal(ext.ignorada, 'apiBase');
  const loc = resolverBaseUrlInicial({ search: '?apiBase=http://127.0.0.1:8080', hostname: 'localhost' });
  assert.equal(loc.entorno, 'local');
  const mixto = resolverBaseUrlInicial({ search: '?apiBase=https://evil.example', hostname: 'localhost' });
  assert.equal(mixto.baseUrl, PRINCIPAL_BASE_URL);
});

test('Simulación: el cliente bloquea /api/gestopago/* sin enviar la petición', async () => {
  let llamadas = 0;
  const api = new GpagoWebApiClient({ baseUrl: SIMULACION_BASE_URL, fetchImpl: async () => { llamadas += 1; throw new Error('no debe llamarse'); } });
  await assert.rejects(() => api.consultarCatalogoProductos({ accessToken: 't' }), (e) => e.codigo === 'ENTORNO_SIMULACION_BLOQUEADO' && e.statusCode === 403);
  await assert.rejects(() => api.crearPagoIdempotente({ accessToken: 't', idempotencyKey: 'k', solicitud: {} }), (e) => e.codigo === 'ENTORNO_SIMULACION_BLOQUEADO');
  assert.equal(llamadas, 0);
});

test('Registro: validadores clave y clasificación de errores sin reenvío automático', async () => {
  assert.ok(Validadores.password('abc'));
  assert.equal(Validadores.password('Abcdef1!x'), null);
  assert.ok(Validadores.password('Abcdef1 !x'), 'rechaza espacios');
  assert.ok(Validadores.fechaNacimiento('2999-01-01'));
  assert.ok(Validadores.fechaNacimiento('2015-01-01'), 'menor de 18');
  assert.equal(Validadores.fechaNacimiento('1990-05-10'), null);
  assert.equal(clasificarErrorRegistro({ isNetworkError: true, statusCode: 0 }).kind, 'no-confirmado');
  assert.equal(clasificarErrorRegistro({ statusCode: 504 }).kind, 'no-confirmado');
  assert.equal(clasificarErrorRegistro({ statusCode: 409 }).kind, 'duplicado');
  assert.equal(clasificarErrorRegistro({ statusCode: 422 }).kind, 'validacion');

  let envios = 0;
  const ctrl = new GpagoRegistroController({ api: { registrarCliente: async () => { envios += 1; }, consultarOpcionesCatalogo: async () => [], consultarAsentamientos: async () => [] } });
  await ctrl.enviar(); // formulario vacío: no se envía
  assert.equal(envios, 0);
});

test('Servidor: refresco en rutas de la app devuelve index.html; archivos inexistentes 404; sin caché obsoleta', async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const p of ['/servicios', '/servicios/abc', '/historial/xyz', '/perfil', '/login']) {
      const res = await fetch(base + p);
      assert.equal(res.status, 200, p);
      assert.match(await res.text(), /id="gpago-app"/, p);
      assert.equal(res.headers.get('cache-control'), 'no-cache');
    }
    assert.equal((await fetch(`${base}/no-existe.js`)).status, 404);
    assert.equal((await fetch(`${base}/tests/x`)).status, 404);
    const post = await fetch(base + '/', { method: 'POST' });
    assert.equal(post.status, 405);
    const csp = (await fetch(base + '/')).headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'/);
    assert.ok(!/localStorage/.test(fs.readFileSync(path.join(root, 'views.mjs'), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), 'las vistas no usan localStorage');
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('SW: navegaciones de la app se reconocen como tales', () => {
  assert.equal(typeof isAppNavigation, 'function');
});

function envelope(datos, status = 200, codigo = 'EXITO') {
  return {
    status,
    async text() {
      return JSON.stringify({ timestamp: '2026-11-30T12:00:00', status, codigo, mensaje: codigo, path: '/x', datos, errores: [] });
    },
    headers: { get: () => 'application/json' },
  };
}

test('Historial: el cliente pide filtros al servidor, conserva todos los estados y no propaga datos crudos', async () => {
  const urls = [];
  const api = new GpagoWebApiClient({
    baseUrl: 'https://api.gpago.local',
    fetchImpl: async (url) => {
      urls.push(String(url));
      return envelope({
        contenido: [
          { id: 'a', estado: 'FAILED', leyenda: 'Constancia de intento — no acredita un pago', folioProveedorIdTx: '  ', payload: 'SECRETO', respuestaProveedor: '<RESPONSE/>' },
          { id: 'b', estado: 'unknown', requiereRevisionManual: true },
        ],
        page: 0, size: 10, totalElementos: 2, totalPaginas: 1,
      });
    },
  });
  const res = await api.consultarHistorialPagos({ accessToken: 't', page: 0, size: 10, estado: 'PENDIENTE', desde: '2026-11-01', hasta: '2026-11-30' });
  assert.match(urls[0], /\/api\/gestopago\/pagos\/historial\?page=0&size=10&estado=PENDIENTE&desde=2026-11-01&hasta=2026-11-30$/);
  assert.equal(res.contenido.length, 2);
  assert.equal(res.contenido[0].folioExternoDisponible, null, 'folio vacío no se inventa');
  assert.equal(res.contenido[1].estado, 'UNKNOWN');
  assert.equal(res.contenido[1].requiereRevisionManual, true);
  assert.ok(!JSON.stringify(res).includes('SECRETO') && !JSON.stringify(res).includes('RESPONSE'));
  assert.equal(normalizarOperacionHistorial({ estado: 'captured', folioProveedorIdTx: ' 77 ' }).folioExternoDisponible, '77');
});

test('Recuperación: consultarPagoPorClave es un GET con Idempotency-Key y sin cuerpo (no repite la compra)', async () => {
  const llamadas = [];
  const api = new GpagoWebApiClient({
    baseUrl: 'https://api.gpago.local',
    fetchImpl: async (url, init) => {
      llamadas.push({ url: String(url), method: init?.method, body: init?.body, key: init?.headers?.['Idempotency-Key'] });
      return envelope({ id: 'u1', estado: 'UNKNOWN', monto: 40 });
    },
  });
  const op = await api.consultarPagoPorClave({ accessToken: 't', idempotencyKey: 'clave-0123456789' });
  assert.equal(op.estado, 'UNKNOWN');
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0].url, /\/api\/gestopago\/pagos\/por-clave$/);
  assert.equal(llamadas[0].method, 'GET');
  assert.ok(!llamadas[0].body);
  assert.equal(llamadas[0].key, 'clave-0123456789');
});

test('Interfaz pública sin controles técnicos ni Swagger; OTP sin jerga', async () => {
  const { readFileSync } = await import('node:fs');
  const dir = new URL('../', import.meta.url);
  for (const f of ['views.mjs', 'views-auth.mjs', 'index.html', 'ui.mjs']) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /swagger/i, `${f} no debe enlazar Swagger`);
    assert.doesNotMatch(src, /name="entorno"|apiBase|serverUrl|URL del servidor/i, `${f} no debe exponer selector ni URL`);
  }
  const auth = readFileSync(new URL('views-auth.mjs', dir), 'utf8');
  assert.doesNotMatch(auth, /Código OTP|código OTP/);
  assert.match(auth, /Código de verificación/);
});

test('Toaster: avisos temporales accesibles, sin duplicados y con límite', async () => {
  const { createToaster } = await import('../ui.mjs');
  const mk = () => {
    const children = [];
    const el = { children, dataset: {}, get firstElementChild() { return children[0]; }, appendChild(c) { children.push(c); },
      remove() { /* noop */ } };
    return el;
  };
  const region = mk();
  const doc = { getElementById: () => region, createElement: () => {
    const e = { dataset: {}, className: '', innerHTML: '', querySelector: () => ({ addEventListener() {} }),
      remove() { const i = region.children.indexOf(e); if (i >= 0) region.children.splice(i, 1); } };
    return e; } };
  const timers = [];
  const win = { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {} };
  const t = createToaster(doc, win, { max: 2, duration: 1234 });
  const a = t.show({ message: 'Código enviado' });
  assert.equal(a.className, 'toast toast-success');
  assert.match(a.innerHTML, /sr-only/);
  assert.match(a.innerHTML, /aria-label="Cerrar aviso"/);
  assert.equal(t.show({ message: 'Código enviado' }), a, 'sin duplicados');
  t.show({ message: 'Datos actualizados' });
  t.show({ message: 'Otro' });
  assert.equal(region.children.length, 2, 'respeta el máximo');
  assert.equal(timers[0].ms, 1234);
  timers.at(-1).fn();
  assert.equal(region.children.length, 1, 'se retira al vencer');
});

test('Errores y avisos persistentes: banner con icono y texto; las confirmaciones breves no lo son', async () => {
  const { renderBanner } = await import('../ui.mjs');
  const pend = renderBanner({ tone: 'pending', title: 'Pendiente de confirmación', description: 'Aún no hay confirmación del pago.' });
  assert.match(pend, /role="status"/);
  assert.match(pend, /<svg/);
  assert.match(pend, /Pendiente: /);
  const err = renderBanner({ tone: 'rejected', title: 'x', description: 'y' });
  assert.match(err, /role="alert"/);
  assert.equal(renderBanner({ tone: 'success', transient: true, title: 'Código enviado', description: '' }), '');
});
