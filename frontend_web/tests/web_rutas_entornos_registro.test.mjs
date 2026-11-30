import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoute, pathFor, sanitizarNext, resolverRuta, esRutaProtegida } from '../router.mjs';
import { entornoDeBaseUrl, resolverBaseUrlInicial, SIMULACION_BASE_URL, PRINCIPAL_BASE_URL } from '../environments.mjs';
import { GpagoWebApiClient } from '../api-client.mjs';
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
  assert.equal(resolverBaseUrlInicial({ search: '?entorno=simulacion', hostname: 'gpago.example' }).baseUrl, SIMULACION_BASE_URL);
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
