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

function createInteractiveFormDoc(controller, viewFondeo) {
  let activeElement = null;
  let nodes = {};
  const app = {
    _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = v;
      nodes = buildNodes(v);
    },
  };
  function makeEl(id, attrsStr = '', inner = '') {
    const attrs = new Map();
    for (const m of attrsStr.matchAll(/([a-z0-9-]+)="([^"]*)"/gi)) attrs.set(m[1], m[2]);
    const listeners = new Map();
    const classes = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
    return {
      id,
      value: attrs.get('value') || '',
      selectionStart: 0,
      selectionEnd: 0,
      _innerHTML: inner,
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) { this._innerHTML = v; },
      classList: {
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : force ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
      hasAttribute: (k) => attrs.has(k),
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, extra = {}) {
        const event = { preventDefault() { }, ...extra };
        for (const fn of listeners.get(ev) || []) fn(event);
      },
      focus() { activeElement = this; },
    };
  }
  function buildNodes(html) {
    const map = {};
    for (const m of html.matchAll(/<(input|form)\b([^>]*)>/gi)) {
      const attrsStr = m[2];
      const idMatch = attrsStr.match(/\bid="([^"]+)"/);
      if (idMatch) map[idMatch[1]] = makeEl(idMatch[1], attrsStr);
    }
    for (const m of html.matchAll(/<p\b([^>]*\bid="([^"]+-error|[^"]+-hint)"[^>]*)>([\s\S]*?)<\/p>/gi)) {
      map[m[2]] = makeEl(m[2], m[1], m[3]);
    }
    return map;
  }
  const doc = {
    get activeElement() { return activeElement; },
    getElementById: (id) => (id === 'gpago-app' ? app : nodes[id] || null),
    querySelectorAll: () => [],
  };
  const render = () => viewFondeo({ controller, doc });
  controller.subscribe(render);
  render();
  return { doc, app };
}

test('Fondeo formulario: campo Motivo sin tocar no muestra error; vacío o espacios marcan al salir o revisar; corregir limpia el error y conserva foco/cursor', async () => {
  const { controller, peticiones } = await autenticarComo({ rol: 'EJECUTIVO' });
  const { viewFondeo } = await import('../views-fondeo.mjs');

  await controller.seleccionarTab('fondeo');
  controller.actualizarFiltroFondeo('correo', 'ana@example.com');
  await controller.buscarClientesFondeo();
  await controller.seleccionarClienteFondeo(controller.fondeo.resultados[0]);
  controller.seleccionarCuentaFondeo(900);

  const { doc } = createInteractiveFormDoc(controller, viewFondeo);

  // 1. Campo inicialmente sin tocar
  const motivoInicial = doc.getElementById('fondeo-motivo');
  const motivoErrorInicial = doc.getElementById('fondeo-motivo-error');
  assert.equal(motivoInicial.hasAttribute('aria-invalid'), false);
  assert.equal(motivoInicial.getAttribute('aria-describedby'), null);
  assert.equal(motivoErrorInicial.classList.contains('hidden'), true);
  assert.equal(motivoErrorInicial.innerHTML, '');

  // 2. Campo con solo espacios al salir (blur) marca obligatorio
  motivoInicial.focus();
  motivoInicial.value = '   ';
  motivoInicial.dispatch('input');
  motivoInicial.dispatch('blur');
  assert.equal(controller.fondeo.erroresForm.motivo, 'El motivo es obligatorio.');
  assert.equal(motivoInicial.getAttribute('aria-invalid'), 'true');
  assert.equal(motivoInicial.getAttribute('aria-describedby'), 'fondeo-motivo-error');
  assert.equal(motivoErrorInicial.classList.contains('hidden'), false);
  assert.match(motivoErrorInicial.innerHTML, /El motivo es obligatorio\./);

  // 3. Corrección después de mostrar el error limpia inmediatamente el mensaje y atributos sin re-renderizar
  const textoEspanol = 'Abono de nómina — año 2026, ¡listo!';
  motivoInicial.value = textoEspanol;
  motivoInicial.selectionStart = textoEspanol.length;
  motivoInicial.selectionEnd = textoEspanol.length;
  motivoInicial.dispatch('input');
  assert.equal(doc.getElementById('fondeo-motivo'), motivoInicial, 'no debe reemplazar el nodo input durante input');
  assert.equal(doc.activeElement, motivoInicial, 'debe conservar el foco');
  assert.equal(motivoInicial.selectionStart, textoEspanol.length, 'debe conservar la posición del cursor');
  assert.equal(controller.fondeo.form.motivo, textoEspanol, 'no debe alterar ni recortar caracteres válidos');
  assert.equal(controller.fondeo.erroresForm.motivo, null);
  assert.equal(motivoInicial.hasAttribute('aria-invalid'), false);
  assert.equal(motivoInicial.getAttribute('aria-describedby'), null);
  assert.equal(motivoErrorInicial.classList.contains('hidden'), true);
  assert.equal(motivoErrorInicial.innerHTML, '');

  // 4. Límite de 140 caracteres: el filtro acota a 140 en captura y la validación completa sigue rechazando si llega sin filtrar
  motivoInicial.value = 'a'.repeat(141);
  motivoInicial.dispatch('input');
  assert.equal(motivoInicial.value.length, 140);
  assert.equal(controller.fondeo.erroresForm.motivo, null);
  assert.equal(controller.validarCampoAbono('motivo', 'a'.repeat(141)), 'El motivo no puede exceder 140 caracteres.');
  assert.match(motivoErrorInicial.innerHTML === '' ? controller.fondeo.erroresForm.motivo : motivoErrorInicial.innerHTML, /140 caracteres/);

  // 5. Borrar un motivo previamente válido marca obligatorio al salir
  motivoInicial.value = 'Motivo válido';
  motivoInicial.dispatch('input');
  assert.equal(controller.fondeo.erroresForm.motivo, null);
  motivoInicial.value = '';
  motivoInicial.dispatch('input');
  assert.equal(controller.fondeo.erroresForm.motivo, null, 'no marca obligatorio mientras borra activamente');
  motivoInicial.dispatch('blur');
  assert.equal(controller.fondeo.erroresForm.motivo, 'El motivo es obligatorio.');
  assert.equal(motivoInicial.getAttribute('aria-invalid'), 'true');

  // 6. Pulsar Revisar con vacío enfoca y marca; corregir y pulsar Revisar avanza con los datos actuales
  doc.getElementById('fondeo-monto').value = '50.00';
  doc.getElementById('fondeo-monto').dispatch('input');
  doc.getElementById('fondeo-form').dispatch('submit');
  assert.equal(controller.fondeo.stage, 'formulario');
  assert.equal(doc.activeElement, doc.getElementById('fondeo-motivo'));

  const motivoActual = doc.getElementById('fondeo-motivo');
  motivoActual.value = textoEspanol;
  motivoActual.dispatch('input');
  assert.equal(controller.fondeo.erroresForm.motivo, null);
  doc.getElementById('fondeo-form').dispatch('submit');

  assert.equal(controller.fondeo.stage, 'confirmar');
  assert.match(doc.getElementById('gpago-app').innerHTML, /Abono de nómina — año 2026, ¡listo!/);

  await controller.confirmarYEnviarAbono();
  const envio = peticiones.find((p) => p.route === 'POST /ejecutivo/abonos');
  assert.equal(envio.body.motivo, textoEspanol);
});

test('Fondeo en simulación: usa /api/simulacion (propia o de ejecutivo) y no la ruta /ejecutivo/abonos', async () => {
  const llamadas = [];
  const { SIMULACION_BASE_URL } = await import('../environments.mjs');
  const api = new GpagoWebApiClient({
    baseUrl: SIMULACION_BASE_URL, fetchImpl: async (url, opts) => {
      llamadas.push(`${opts.method} ${new URL(url).pathname} ${opts.body}`);
      const datos = new URL(url).pathname.includes('/ejecutivo/')
        ? { folio: 77, saldo: { cuentaId: 2, contabilizado: 500, reservado: 0, disponible: 500, simulado: true } }
        : { cuentaId: 1, contabilizado: 200, reservado: 0, disponible: 200, simulado: true };
      return new Response(JSON.stringify({ status: 200, codigo: 'EXITO', datos }), { status: 200 });
    }
  });
  const propia = await api.registrarAbonoDemo({ accessToken: 't', idempotencyKey: 'k', cuentaId: 1, monto: '200', motivo: 'Demo', referencia: null, cuentaPropia: true });
  const ajena = await api.registrarAbonoDemo({ accessToken: 't', idempotencyKey: 'k', cuentaId: 2, monto: '500', motivo: 'Demo', referencia: null, cuentaPropia: false });
  assert.deepEqual(llamadas, ['POST /api/simulacion/cuentas/1/fondear {"monto":200}', 'POST /api/simulacion/ejecutivo/cuentas/2/fondear {"monto":500}']);
  assert.equal(propia.saldoDisponible, 200); assert.equal(propia.folio, 'No aplica (simulación)');
  assert.equal(ajena.folio, '77'); assert.equal(ajena.saldoDisponible, 500);
});
