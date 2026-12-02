import test from 'node:test';
import assert from 'node:assert/strict';

import { GpagoWebApiClient } from '../api-client.mjs';
import { GpagoWebController } from '../controller.mjs';
import { WebSecureSessionStore } from '../session-store.mjs';
import { GpagoRegistroController } from '../registro-controller.mjs';
import {viewGestion} from '../views-gestion.mjs';
import {clasificarErrorRegistro} from '../registro.mjs';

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

const PERMISOS_COMPLETOS = {
  permisoConsultaClientes: true,
  usuarioId: 1, clienteId: 1, correo: 'u@example.com', activo: true, rol: 'EJECUTIVO',
  permisoEdicionClientes: true, permisoHistorialAjeno: true, permisoFondeoDemo: true,
  permisoRestablecimiento: true, permisoGestionRoles: true,
};

/** Construye un controlador ya autenticado, con un `routes` extra para las peticiones de Gestión. */
async function autenticarComo({ rol, routes = {} }) {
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
    if (routes[route]) return routes[route](opts);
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

test('Recuperación: HTTP 202 sin cuerpo es válido y no requiere autorización', async () => {
  const api=new GpagoWebApiClient({baseUrl:'https://api.gpago.local',fetchImpl:async (url,opts)=>{
    assert.equal(new URL(url).pathname,'/auth/restablecimiento/solicitar');
    assert.equal(opts.headers.Authorization,undefined);
    return {status:202,async text(){return '';}};
  }});
  await api.solicitarRestablecimientoPublico({correo:'cliente@example.com'});
});

test('Edición: reutiliza valores del expediente y conserva versión sin aceptar campos financieros', () => {
  const reg=new GpagoRegistroController({api:{},edicion:{accessToken:'temporal',detalle:{
    cliente:{clienteId:8,nombre:'María',correo:'maria@example.com',version:7,curp:'CURP',rfc:'RFC'},
    fechaNacimiento:'1990-01-01',sexoId:2,domicilio:{codigoPostal:'37000'},informacionLaboral:{empresa:'Ejemplo'},
  }}});
  assert.equal(reg.valores.nombre,'María');
  assert.equal(reg.valores.correoElectronico,'maria@example.com');
  assert.equal(reg.edicion.detalle.cliente.version,7);
  assert.equal(reg.valores.password,'');
  assert.equal(clasificarErrorRegistro({statusCode:409,codigo:'CONFLICTO_VERSION'},{edicion:true}).title,'El expediente cambió');
});

test('Gestión: la pestaña queda bloqueada para un CLIENTE (ocultar no es autorizar)', async () => {
  const { controller } = await autenticarComo({ rol: 'CLIENTE' });
  assert.equal(controller.esEjecutivo, false);
  await controller.seleccionarTab('gestion');
  assert.notEqual(controller.activeTab, 'gestion');
});

test('Cuentas: filtro paginado autorizado, sin modificar importes desde el cliente', async () => {
  const {controller,peticiones}=await autenticarComo({rol:'EJECUTIVO',routes:{
    'POST /cuentas/listar':()=>jsonRes(200,{contenido:[{cuentaId:9,clienteId:55,saldo:200,estatus:'ACTIVA'}],page:1,totalPaginas:3}),
  }});
  await controller.buscarCuentasGestion(1,'55');
  assert.equal(controller.gestion.cuentas.items[0].saldo,200);
  const r=peticiones.find(p=>p.route==='POST /cuentas/listar');
  assert.deepEqual(r.body,{page:1,size:10,clienteId:55});
});

test('Gestión: una respuesta tardía no repuebla datos después de cerrar sesión', async () => {
  let terminar;
  const pendiente=new Promise(resolve=>{terminar=resolve;});
  const {controller}=await autenticarComo({rol:'EJECUTIVO',routes:{
    'POST /clientes/listar':()=>pendiente,
    'POST /auth/logout':()=>({status:204,async text(){return '';}}),
  }});
  const consulta=controller.buscarClientesGestion();
  await controller.cerrarSesion();
  terminar(jsonRes(200,{contenido:[{clienteId:55,correo:'privado@example.com'}],page:0,totalPaginas:1}));
  await consulta;
  assert.deepEqual(controller.gestion.clientesResultados,[]);
});

test('Gestión: datos de usuarios escapados y edición propia deshabilitada', async () => {
  const {controller}=await autenticarComo({rol:'EJECUTIVO'});
  controller.gestion.permisosPropios=PERMISOS_COMPLETOS;
  controller.seleccionarUsuarioGestion({...PERMISOS_COMPLETOS,correo:'<img src=x onerror=alert(1)>'});
  const app={innerHTML:''};
  const doc={getElementById:id=>id==='gpago-app'?app:null,querySelectorAll:()=>[]};
  viewGestion({controller,doc});
  assert.match(app.innerHTML,/&lt;img/);
  assert.doesNotMatch(app.innerHTML,/<img src=x/);
  assert.match(app.innerHTML,/<select id="gestion-rol"[^>]*disabled/);
});

test('Gestión: al entrar como EJECUTIVO se cargan los permisos propios desde /usuarios/me', async () => {
  const { controller } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: { 'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS) },
  });
  await controller.seleccionarTab('gestion');
  assert.equal(controller.activeTab, 'gestion');
  assert.equal(controller.gestion.stage, 'menu');
  assert.deepEqual(controller.gestion.permisosPropios, PERMISOS_COMPLETOS);
});

test('Gestión: un EJECUTIVO sin permiso de edición recibe el rechazo del servidor sin bloquear la UI por sí mismo', async () => {
  const { controller } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, { ...PERMISOS_COMPLETOS, permisoEdicionClientes: false }),
      'POST /clientes/listar': () => jsonRes(403, null, 'PERMISO_ADMINISTRATIVO_NO_CONCEDIDO'),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  assert.equal(controller.gestion.clientesResultados.length, 0);
  assert.ok(controller.gestion.error, 'se esperaba un error visible en el panel de Gestión');
  assert.equal(controller.gestion.error.tone, 'rejected');
});

test('Gestión: buscar cliente, consultarlo y reactivarlo', async () => {
  let reactivado = false;
  const { controller, peticiones } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /clientes/listar': () => jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', apellidoPaterno: 'Pérez', correo: 'ana@example.com', estatus: 'INACTIVO', version: 3 }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /clientes/consultar': () => jsonRes(200, {
        cliente: { clienteId: 55, nombre: 'Ana', apellidoPaterno: 'Pérez', correo: 'ana@example.com', curp: 'CURP123456HGTXXX01', rfc: 'RFC123456ABC', estatus: reactivado ? 'ACTIVO' : 'INACTIVO', version: reactivado ? 4 : 3 },
        cuentas: [{ cuentaId: 900, numeroCuenta: '00000000000000000900', clienteId: 55, saldo: 100, estatus: 'ACTIVA' }],
      }),
      'POST /clientes/reactivar': () => { reactivado = true; return { status: 204, async text() { return ''; } }; },
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  assert.equal(controller.gestion.clientesResultados.length, 1);

  await controller.seleccionarClienteGestion(controller.gestion.clientesResultados[0]);
  assert.equal(controller.gestion.stage, 'detalle-cliente');
  assert.equal(controller.gestion.clienteSeleccionado.cliente.estatus, 'INACTIVO');

  await controller.reactivarClienteSeleccionado();
  assert.equal(controller.gestion.clienteSeleccionado.cliente.estatus, 'ACTIVO');
  assert.equal(controller.gestion.mensaje?.tone, 'success');
  assert.ok(peticiones.some((p) => p.route === 'POST /clientes/reactivar' && p.body.id === 55));
});

test('Gestión: asignar rol y permisos — camino feliz reemplaza el estado completo', async () => {
  const usuarioActualizado = { ...PERMISOS_COMPLETOS, usuarioId: 7, correo: 'otro@example.com', permisoGestionRoles: false };
  const { controller, peticiones } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /usuarios/buscar': () => jsonRes(200, {
        contenido: [{ usuarioId: 7, clienteId: 7, correo: 'otro@example.com', activo: true, rol: 'CLIENTE',
          permisoEdicionClientes: false, permisoHistorialAjeno: false, permisoFondeoDemo: false,
          permisoRestablecimiento: false, permisoGestionRoles: false }],
        page: 0, size: 20, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /ejecutivo/usuarios/permisos': () => jsonRes(200, usuarioActualizado),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirUsuariosGestion();
  await controller.buscarUsuariosGestion();
  controller.seleccionarUsuarioGestion(controller.gestion.usuariosResultados[0]);
  controller.actualizarCampoPermiso('rol', 'EJECUTIVO');
  controller.actualizarCampoPermiso('permisoFondeoDemo', true);
  await controller.confirmarAsignarPermisos();

  assert.deepEqual(controller.gestion.usuarioSeleccionado, usuarioActualizado);
  assert.equal(controller.gestion.mensaje?.tone, 'success');
  const envio = peticiones.find((p) => p.route === 'POST /ejecutivo/usuarios/permisos');
  assert.equal(envio.body.usuarioId, 7);
  assert.equal(envio.body.permisoFondeoDemo, true);
});

test('Gestión: el servidor rechaza la autopromoción y el panel muestra un mensaje claro, no un error genérico', async () => {
  const { controller } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /usuarios/buscar': () => jsonRes(200, {
        contenido: [{ usuarioId: 1, clienteId: 1, correo: 'u@example.com', activo: true, rol: 'EJECUTIVO',
          permisoEdicionClientes: true, permisoHistorialAjeno: true, permisoFondeoDemo: true,
          permisoRestablecimiento: true, permisoGestionRoles: true }],
        page: 0, size: 20, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /ejecutivo/usuarios/permisos': () => jsonRes(403, null, 'AUTOPROMOCION_NO_PERMITIDA'),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirUsuariosGestion();
  await controller.buscarUsuariosGestion();
  controller.seleccionarUsuarioGestion(controller.gestion.usuariosResultados[0]);
  await controller.confirmarAsignarPermisos();

  assert.equal(controller.gestion.error.tone, 'rejected');
  assert.match(controller.gestion.error.title, /no puedes modificarte/i);
});

test('Gestión: revertir un abono de demostración envía clave de idempotencia y descuenta el saldo ficticio', async () => {
  const { controller, peticiones } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /clientes/listar': () => jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /clientes/consultar': () => jsonRes(200, {
        cliente: { clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 },
        cuentas: [{ cuentaId: 900, numeroCuenta: '00000000000000000900', clienteId: 55, saldo: 50, estatus: 'ACTIVA' }],
      }),
      'POST /ejecutivo/abonos/revertir': () => jsonRes(200, {
        folio: '22222222-2222-2222-2222-222222222222',
        abonoFolio: '11111111-1111-1111-1111-111111111111',
        cuentaId: 900, monto: 50, motivo: 'Corrección de captura', saldoDisponible: 0,
      }),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  await controller.seleccionarClienteGestion(controller.gestion.clientesResultados[0]);

  controller.actualizarCampoReversion('folio', '11111111-1111-1111-1111-111111111111');
  controller.actualizarCampoReversion('motivo', 'Corrección de captura');
  await controller.confirmarRevertirAbono();

  assert.equal(controller.gestion.mensaje?.tone, 'success');
  assert.equal(controller.gestion.reversionFolio, '');
  const envio = peticiones.find((p) => p.route === 'POST /ejecutivo/abonos/revertir');
  assert.ok(envio.headers['Idempotency-Key'], 'se esperaba la cabecera Idempotency-Key');
  assert.equal(envio.body.abonoFolio, '11111111-1111-1111-1111-111111111111');
});

test('Gestión: una reversión duplicada se reporta con un mensaje específico, no el genérico', async () => {
  const { controller } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /clientes/listar': () => jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /clientes/consultar': () => jsonRes(200, {
        cliente: { clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 },
        cuentas: [],
      }),
      'POST /ejecutivo/abonos/revertir': () => jsonRes(409, null, 'ABONO_YA_REVERTIDO'),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  await controller.seleccionarClienteGestion(controller.gestion.clientesResultados[0]);

  controller.actualizarCampoReversion('folio', '11111111-1111-1111-1111-111111111111');
  controller.actualizarCampoReversion('motivo', 'Intento repetido');
  await controller.confirmarRevertirAbono();

  assert.equal(controller.gestion.error.tone, 'rejected');
  assert.match(controller.gestion.error.title, /ya fue revertido/i);
});

test('Gestión: consultar historial ajeno de un cliente distinto, con permiso', async () => {
  const { controller, peticiones } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /clientes/listar': () => jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /clientes/consultar': () => jsonRes(200, {
        cliente: { clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 },
        cuentas: [],
      }),
      'POST /ejecutivo/clientes/historial': () => jsonRes(200, {
        contenido: [{ id: 300, estado: 'CAPTURED', producto: 'Luz', monto: 250, creadoEn: '2026-11-20T10:00:00', capturadoEn: '2026-11-20T10:00:05' }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  await controller.seleccionarClienteGestion(controller.gestion.clientesResultados[0]);
  await controller.verHistorialAjenoDelSeleccionado(0);

  assert.equal(controller.gestion.historial.items.length, 1);
  assert.equal(controller.gestion.historial.items[0].estado, 'CAPTURED');
  const envio = peticiones.find((p) => p.route === 'POST /ejecutivo/clientes/historial');
  assert.equal(envio.body.clienteId, 55);
});

test('Gestión: cerrar sesión limpia el estado del panel (stage, resultados y selección)', async () => {
  const { controller } = await autenticarComo({
    rol: 'EJECUTIVO',
    routes: {
      'GET /usuarios/me': () => jsonRes(200, PERMISOS_COMPLETOS),
      'POST /clientes/listar': () => jsonRes(200, {
        contenido: [{ clienteId: 55, nombre: 'Ana', correo: 'ana@example.com', estatus: 'ACTIVO', version: 1 }],
        page: 0, size: 10, totalElementos: 1, totalPaginas: 1,
      }),
      'POST /auth/logout': () => ({ status: 204, async text() { return ''; } }),
    },
  });
  await controller.seleccionarTab('gestion');
  controller.abrirClientesGestion();
  await controller.buscarClientesGestion();
  assert.equal(controller.gestion.clientesResultados.length, 1);

  await controller.cerrarSesion();

  assert.equal(controller.gestion.stage, 'menu');
  assert.equal(controller.gestion.clientesResultados.length, 0);
  assert.equal(controller.gestion.permisosPropios, null);
});

test('Gestión: el tablero muestra acordeones de búsqueda y la tabla de usuarios con acciones, escapando datos', async () => {
  const {controller}=await autenticarComo({rol:'EJECUTIVO'});
  controller.gestion.permisosPropios=PERMISOS_COMPLETOS;
  controller.gestion.usuariosBusquedaHecha=true;
  controller.gestion.usuariosResultados=[
    {...PERMISOS_COMPLETOS},
    {usuarioId:2,clienteId:9,correo:'<b>otro</b>@example.com',activo:true,rol:'CLIENTE',permisoEdicionClientes:false},
    {usuarioId:3,clienteId:10,correo:'baja@example.com',activo:false,rol:'CLIENTE'},
  ];
  const app={innerHTML:''};
  const doc={getElementById:id=>id==='gpago-app'?app:null,querySelectorAll:()=>[]};
  viewGestion({controller,doc});
  assert.match(app.innerHTML,/<details class="gestion-acc card" data-acc="clientes" open>/);
  assert.match(app.innerHTML,/data-acc="usuarios"/);
  assert.match(app.innerHTML,/<table class="gestion-table">/);
  assert.match(app.innerHTML,/&lt;b&gt;otro/);
  assert.doesNotMatch(app.innerHTML,/<b>otro/);
  assert.match(app.innerHTML,/data-act="baja" data-cid="9"/);
  assert.match(app.innerHTML,/data-act="alta" data-cid="10"/);
  assert.match(app.innerHTML,/data-act="baja" data-cid="1" data-uid="1" disabled/); // no puedes desactivarte a ti mismo
  assert.match(app.innerHTML,/id="gestion-alta-cliente"/);
});

test('Gestión: desactivar desde la tabla usa DELETE /clientes y recarga la lista; los acordeones recuerdan su estado', async () => {
  let usuarios=[{usuarioId:2,clienteId:9,correo:'a@example.com',activo:true,rol:'CLIENTE'}];
  const {controller,peticiones}=await autenticarComo({rol:'EJECUTIVO',routes:{
    'DELETE /clientes':()=>{usuarios=[{...usuarios[0],activo:false}];return jsonRes(200,{});},
    'POST /usuarios/buscar':()=>jsonRes(200,{contenido:usuarios,page:0,totalPaginas:1}),
  }});
  controller.gestion.permisosPropios=PERMISOS_COMPLETOS;
  await controller.cambiarEstadoClientePorId(9,false);
  const del=peticiones.find(p=>p.route==='DELETE /clientes');
  assert.deepEqual(del.body,{id:9});
  assert.equal(controller.gestion.usuariosResultados[0].activo,false);
  assert.equal(controller.gestion.mensaje.title,'Cliente desactivado');
  controller.alternarAcordeonGestion('cuentas',true);
  assert.equal(controller.gestion.acordeones.cuentas,true);
});

test('Gestión: detalle de cliente usa gestion-shell sin form-shell, distribuye cuentas y omite el banner de aula', async () => {
  const {controller}=await autenticarComo({rol:'EJECUTIVO'});
  controller.gestion.permisosPropios=PERMISOS_COMPLETOS;
  controller.gestion.stage='detalle-cliente';
  controller.gestion.clienteSeleccionado={
    cliente:{clienteId:5,nombre:'Ana',apellidoPaterno:'López',correo:'correo.largo.prueba@gpago.example.com',curp:'LOPA900101HDF',rfc:'LOPA900101',estatus:'ACTIVO'},
    cuentas:[{cuentaId:12,saldo:250.5,estatus:'ACTIVA'}],
  };
  const app={innerHTML:''};
  const doc={getElementById:id=>id==='gpago-app'?app:null,querySelectorAll:()=>[]};
  const {viewGestion}=await import('../views-gestion.mjs');
  viewGestion({controller,doc,state:{},rerender:()=>{}});
  assert.match(app.innerHTML,/class="gestion-shell gestion-detalle-shell stack-lg"/);
  assert.doesNotMatch(app.innerHTML,/class="form-shell/);
  assert.match(app.innerHTML,/class="card stack-lg gestion-detalle-card"/);
  assert.match(app.innerHTML,/class="gestion-cuenta-datos"/);
  assert.match(app.innerHTML,/class="gestion-cuenta-saldo"/);
  assert.doesNotMatch(app.innerHTML,/Saldo ficticio de aula/);
  assert.match(app.innerHTML,/id="gestion-reversion-form"/);
});
