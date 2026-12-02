import test from 'node:test';
import assert from 'node:assert/strict';
import { mensajeCliente } from '../mensajes-cliente.mjs';

test('Saldo insuficiente: mensaje claro sin código interno', () => {
  const m = mensajeCliente({ codigo: 'SALDO_SIMULADO_INSUFICIENTE', statusCode: 422 });
  assert.equal(m.title, 'Saldo insuficiente');
  assert.doesNotMatch(m.description, /SALDO_|422|simulad/i);
});
test('Rutas inexistentes y errores 5xx no exponen texto técnico', () => {
  for (const status of [404, 405, 500, 503]) {
    const m = mensajeCliente({ statusCode: status, mensaje: 'La ruta solicitada no está disponible; consulta el contrato en Swagger' });
    assert.doesNotMatch(m.description, /swagger|ruta|contrato/i);
  }
});
test('Un mensaje técnico en un 422 desconocido se reemplaza; uno entendible se conserva', () => {
  assert.match(mensajeCliente({ statusCode: 422, mensaje: 'El método HTTP no está permitido' }).description, /Revisa los datos/);
  assert.equal(mensajeCliente({ statusCode: 422, mensaje: 'La fecha no es válida' }), null);
});

import { GpagoWebApiClient } from '../api-client.mjs';
import { GpagoWebController } from '../controller.mjs';
import { SIMULACION_BASE_URL } from '../environments.mjs';

test('El aviso de error de un servicio no aparece al abrir otro servicio ni en otra pestaña', () => {
  const api = new GpagoWebApiClient({ baseUrl: SIMULACION_BASE_URL, fetchImpl: async () => { throw new Error('sin red'); } });
  const c = new GpagoWebController({ apiClient: api });
  c.stage = 'home'; c.activeTab = 'catalog'; c.catalog.detailId = 403;
  c.feedback = { tone: 'rejected', title: 'No pudimos confirmar tu pago', description: 'x' };
  assert.ok(c.feedback);                 // visible en el servicio donde ocurrió
  c.catalog.detailId = 407;
  assert.equal(c.feedback, null);        // otro servicio: no se arrastra
  c.catalog.detailId = 403;
  c.activeTab = 'history';
  assert.equal(c.feedback, null);        // otra sección: tampoco
});

test('Sesión vencida: un solo aviso (diálogo) con el mensaje del contexto y sin banner duplicado', async () => {
  const api = new GpagoWebApiClient({ baseUrl: SIMULACION_BASE_URL, fetchImpl: async () => { throw new Error('no debe llamarse'); } });
  const c = new GpagoWebController({ apiClient: api });
  c.stage = 'home'; c.session = { accessToken: 't', expiresAt: '2000-01-01T00:00:00Z' };
  const ok = await c.verificarVigenciaLocal('Tu sesión venció antes de confirmar el abono, por eso no se aplicó ningún abono.');
  assert.equal(ok, false);
  assert.equal(c.stage, 'login');
  assert.equal(c.sessionExpiredNotice, true);
  assert.match(c.avisoSesion.description, /no se aplicó ningún abono/);
  assert.equal(c.feedback, null);        // sin banner duplicado
  c.descartarAvisoSesionExpirada();
  assert.equal(c.sessionExpiredNotice, false);
  assert.equal(c.avisoSesion, null);
});

test('Fondeo: la sesión vencida se detecta antes de enviar y no se llama a la API', async () => {
  let llamadas = 0;
  const api = new GpagoWebApiClient({ baseUrl: SIMULACION_BASE_URL, fetchImpl: async () => { llamadas += 1; throw new Error('x'); } });
  const c = new GpagoWebController({ apiClient: api });
  c.stage = 'home'; c.session = { accessToken: 't', expiresAt: '2000-01-01T00:00:00Z' };
  await c.confirmarYEnviarAbono();
  assert.equal(llamadas, 0);
  assert.equal(c.stage, 'login');
  assert.match(c.avisoSesion.description, /repite la operación/);
});
