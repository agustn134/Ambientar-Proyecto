import test from 'node:test';
import assert from 'node:assert/strict';

import { GpagoWebApiClient } from '../api-client.mjs';
import { GpagoWebController } from '../controller.mjs';
import { WebSecureSessionStore } from '../session-store.mjs';
import { escapeHtml } from '../ui.mjs';

function jsonRes(status, datos, codigo = 'EXITO') {
  return {
    status,
    async text() {
      return JSON.stringify({ timestamp: '2026-11-30T10:00:00', status, codigo, mensaje: 'OK', path: '/api', datos, errores: [] });
    },
  };
}

function createFakeStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/** Construye un controlador ya autenticado como EJECUTIVO (o CLIENTE), sin pasar por la UI. */
async function autenticarComo({ rol }) {
  const peticiones = [];
  const mockFetch = async (url, opts) => {
    const route = `${opts.method} ${new URL(url).pathname}${new URL(url).search}`;
    peticiones.push({ route, headers: opts.headers, body: opts.body ? JSON.parse(opts.body) : null });
    if (route === 'POST /auth/login') return jsonRes(200, { desafioId: 'd1', intentosRestantes: 3 });
    if (route === 'POST /auth/otp/verificar') {
      return jsonRes(200, { accessToken: 'tok-1', refreshToken: 'r1', expiresAt: '2099-01-01T00:00:00Z' });
    }
    if (route === 'GET /auth/me') return jsonRes(200, { usuarioId: 1, clienteId: 1, correo: 'u@example.com', activo: true, rol });
    if (route === 'GET /clientes/me') return jsonRes(200, { cliente: { clienteId: 1, nombre: 'Uno' } });
    if (route === 'GET /cuentas/me') return jsonRes(200, []);
    if (route === 'POST /clientes/listar') {
      return jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', apellidoPaterno: 'Pérez', correo: 'ana@example.com', estatus: 'ACTIVO' }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      });
    }
    if (route === 'POST /clientes/cuentas') {
      return jsonRes(200, [
        { cuentaId: 900, numeroCuenta: '00000000000000000900', clienteId: 55, saldo: 100, estatus: 'ACTIVA' },
        { cuentaId: 901, numeroCuenta: '00000000000000000901', clienteId: 55, saldo: 10, estatus: 'INACTIVA' },
      ]);
    }
    if (route === 'POST /ejecutivo/abonos') {
      return jsonRes(200, {
        folio: '11111111-1111-1111-1111-111111111111',
        cuentaId: 900,
        monto: 50,
        motivo: opts.body ? JSON.parse(opts.body).motivo : '',
        referenciaEnmascarada: '••••7890',
        origen: 'DEMOSTRACION',
        creadoEnServidor: '2026-11-30T10:05:00',
        saldoDisponible: 150,
        leyenda: 'Abono de demostración — dinero ficticio de aula, no es un depósito bancario verificado',
      });
    }
    throw new Error(`Ruta inesperada en la prueba: ${route}`);
  };
  const controller = new GpagoWebController({
    apiClient: new GpagoWebApiClient({ baseUrl: 'https://api.gpago.local', fetchImpl: mockFetch }),
    sessionStore: new WebSecureSessionStore({ localStorage: createFakeStorage(), sessionStorage: createFakeStorage() }),
  });
  await controller.iniciarLogin({ correo: 'u@example.com', password: 'Password123!' });
  await controller.verificarOtp('123456');
  assert.equal(controller.stage, 'home');
  return { controller, peticiones };
}

test('Fondeo: la pestaña y la acción quedan bloqueadas para un CLIENTE (ocultar no es autorizar, pero tampoco se intenta)', async () => {
  const { controller } = await autenticarComo({ rol: 'CLIENTE' });
  assert.equal(controller.esEjecutivo, false);
  await controller.seleccionarTab('fondeo');
  assert.notEqual(controller.activeTab, 'fondeo');
});

test('Fondeo: flujo feliz de un EJECUTIVO registra el abono con clave de idempotencia y muestra la referencia enmascarada del servidor', async () => {
  const { controller, peticiones } = await autenticarComo({ rol: 'EJECUTIVO' });
  assert.equal(controller.esEjecutivo, true);

  await controller.seleccionarTab('fondeo');
  assert.equal(controller.activeTab, 'fondeo');

  controller.actualizarFiltroFondeo('correo', 'ana@example.com');
  await controller.buscarClientesFondeo();
  assert.equal(controller.fondeo.resultados.length, 1);

  await controller.seleccionarClienteFondeo(controller.fondeo.resultados[0]);
  assert.equal(controller.fondeo.stage, 'cuentas');
  // Solo se ofrecen cuentas activas: la cuenta 901 (INACTIVA) se filtra en el cliente,
  // aunque el servidor es quien realmente rechaza cualquier intento sobre ella.
  assert.deepEqual(controller.fondeo.cuentas.map((c) => c.cuentaId), [900]);

  controller.seleccionarCuentaFondeo(900);
  assert.equal(controller.fondeo.stage, 'formulario');

  const motivoConMarcado = '<script>alert(1)</script>';
  controller.actualizarCampoAbono('monto', '50.00');
  controller.actualizarCampoAbono('motivo', motivoConMarcado);
  controller.actualizarCampoAbono('referencia', 'COMPROBANTE-7890');
  controller.revisarAbono();
  assert.equal(controller.fondeo.stage, 'confirmar');
  assert.ok(controller.fondeo.idempotencyKey, 'debe generarse una clave de idempotencia antes de enviar');
  const clave = controller.fondeo.idempotencyKey;

  await controller.confirmarYEnviarAbono();
  assert.equal(controller.fondeo.stage, 'constancia');

  const envio = peticiones.find((p) => p.route === 'POST /ejecutivo/abonos');
  assert.equal(envio.headers['Idempotency-Key'], clave);
  assert.equal(envio.body.motivo, motivoConMarcado);

  // El motivo se guarda tal cual (dato), y solo se neutraliza al pintarlo en HTML —
  // nunca se ejecuta ni se interpreta como marcado.
  assert.equal(controller.fondeo.abono.motivo, motivoConMarcado);
  assert.equal(escapeHtml(controller.fondeo.abono.motivo), '&lt;script&gt;alert(1)&lt;/script&gt;');

  // La constancia solo expone la referencia enmascarada que entregó el servidor; el cliente
  // nunca vuelve a mostrar la referencia completa que el ejecutivo tecleó.
  assert.equal(controller.fondeo.abono.referenciaEnmascarada, '••••7890');
  assert.ok(!JSON.stringify(controller.fondeo.abono).includes('COMPROBANTE-7890'));
});

test('Fondeo: un importe con tres decimales se rechaza en el cliente sin llegar a tocar la red', async () => {
  const { controller, peticiones } = await autenticarComo({ rol: 'EJECUTIVO' });
  await controller.seleccionarTab('fondeo');
  controller.actualizarFiltroFondeo('correo', 'ana@example.com');
  await controller.buscarClientesFondeo();
  await controller.seleccionarClienteFondeo(controller.fondeo.resultados[0]);
  controller.seleccionarCuentaFondeo(900);

  controller.actualizarCampoAbono('monto', '10.123');
  controller.actualizarCampoAbono('motivo', 'Prueba');
  controller.revisarAbono();

  assert.equal(controller.fondeo.stage, 'formulario');
  assert.ok(controller.fondeo.erroresForm.monto);
  assert.equal(peticiones.some((p) => p.route === 'POST /ejecutivo/abonos'), false);
});

test('Fondeo: reiniciar el flujo no conserva datos del cliente u operación anterior', async () => {
  const { controller } = await autenticarComo({ rol: 'EJECUTIVO' });
  await controller.seleccionarTab('fondeo');
  controller.actualizarFiltroFondeo('correo', 'ana@example.com');
  await controller.buscarClientesFondeo();
  await controller.seleccionarClienteFondeo(controller.fondeo.resultados[0]);
  controller.seleccionarCuentaFondeo(900);
  controller.actualizarCampoAbono('monto', '50.00');
  controller.actualizarCampoAbono('motivo', 'Algo');

  controller.volverABusquedaFondeo();

  assert.equal(controller.fondeo.stage, 'buscar');
  assert.equal(controller.fondeo.clienteSeleccionado, null);
  assert.deepEqual(controller.fondeo.cuentas, []);
  assert.equal(controller.fondeo.form.monto, '');
  assert.equal(controller.fondeo.idempotencyKey, null);
});

test('Fondeo: cerrar sesión limpia también el estado del flujo de fondeo', async () => {
  const { controller } = await autenticarComo({ rol: 'EJECUTIVO' });
  await controller.seleccionarTab('fondeo');
  controller.actualizarFiltroFondeo('correo', 'ana@example.com');
  await controller.buscarClientesFondeo();
  await controller.seleccionarClienteFondeo(controller.fondeo.resultados[0]);

  await controller.cerrarSesion();

  assert.equal(controller.fondeo.stage, 'buscar');
  assert.equal(controller.fondeo.clienteSeleccionado, null);
  assert.equal(controller.fondeo.busquedaHecha, false);
});

test('Fondeo: tablero con filtros en acordeón y tabla de clientes con acción por fila, escapando datos', async () => {
  const { controller } = await autenticarComo({ rol: 'EJECUTIVO' });
  controller.fondeo.busquedaHecha = true;
  controller.fondeo.resultados = [{ clienteId: 7, nombre: '<i>Ana</i>', apellidoPaterno: 'Pérez', correo: 'ana@example.com', estatus: 'ACTIVO' }];
  const app = { innerHTML: '' };
  const doc = { getElementById: (id) => (id === 'gpago-app' ? app : null), querySelectorAll: () => [] };
  const { viewFondeo } = await import('../views-fondeo.mjs');
  viewFondeo({ controller, doc });
  assert.match(app.innerHTML, /data-acc="fondeo-filtros" open/);
  assert.match(app.innerHTML, /<table class="gestion-table">/);
  assert.match(app.innerHTML, /data-cliente-id="7"/);
  assert.match(app.innerHTML, /&lt;i&gt;Ana/);
  assert.doesNotMatch(app.innerHTML, /<i>Ana/);
});

test('Fondeo en simulación: usa /api/simulacion (propia o de ejecutivo) y no la ruta /ejecutivo/abonos', async () => {
  const llamadas = [];
  const { SIMULACION_BASE_URL } = await import('../environments.mjs');
  const api = new GpagoWebApiClient({ baseUrl: SIMULACION_BASE_URL, fetchImpl: async (url, opts) => {
    llamadas.push(`${opts.method} ${new URL(url).pathname} ${opts.body}`);
    const datos = new URL(url).pathname.includes('/ejecutivo/')
      ? { folio: 77, saldo: { cuentaId: 2, contabilizado: 500, reservado: 0, disponible: 500, simulado: true } }
      : { cuentaId: 1, contabilizado: 200, reservado: 0, disponible: 200, simulado: true };
    return new Response(JSON.stringify({ status: 200, codigo: 'EXITO', datos }), { status: 200 });
  } });
  const propia = await api.registrarAbonoDemo({ accessToken: 't', idempotencyKey: 'k', cuentaId: 1, monto: '200', motivo: 'Demo', referencia: null, cuentaPropia: true });
  const ajena = await api.registrarAbonoDemo({ accessToken: 't', idempotencyKey: 'k', cuentaId: 2, monto: '500', motivo: 'Demo', referencia: null, cuentaPropia: false });
  assert.deepEqual(llamadas, ['POST /api/simulacion/cuentas/1/fondear {"monto":200}', 'POST /api/simulacion/ejecutivo/cuentas/2/fondear {"monto":500}']);
  assert.equal(propia.saldoDisponible, 200); assert.equal(propia.folio, 'No aplica (simulación)');
  assert.equal(ajena.folio, '77'); assert.equal(ajena.saldoDisponible, 500);
});
