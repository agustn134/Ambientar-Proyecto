import test from 'node:test';
import assert from 'node:assert/strict';
import {GpagoWebApiClient} from '../api-client.mjs';
import {GpagoWebController} from '../controller.mjs';
import {SIMULACION_BASE_URL} from '../environments.mjs';

test('Compra simulada: catálogo, reserva única, procesamiento, saldo y ticket persistido sin rutas reales', async () => {
  const calls=[]; let saldo=200; let creado=false;
  const id='11111111-1111-4111-8111-111111111111';
  const detalle=()=>({id,estado:saldo===50?'CAPTURED':'RESERVED',monto:150,cuentaId:13,simulado:true,producto:'Recarga 150',referenciaInternaUpc:'12345',leyendaProducto:'Conserva tu ticket',creadoEn:'2026-12-01T12:00:00'});
  const api=new GpagoWebApiClient({baseUrl:SIMULACION_BASE_URL,fetchImpl:async(url,options)=>{
    const p=new URL(url).pathname; calls.push([options.method,p,options.body]); let datos;
    if(p==='/api/simulacion/productos')datos=[{idProducto:225,idServicio:78,producto:'Recarga 150',servicio:'Oui',minimo:150,maximo:150,requiereReferencia:false}];
    else if(p==='/api/simulacion/pagos/validar')datos={contratoLocalValido:true,simulado:true};
    else if(p==='/api/simulacion/cuentas/13/saldo')datos={cuentaId:13,contabilizado:saldo,disponible:saldo,reservado:0,simulado:true};
    else if(p==='/api/simulacion/pagos' && options.method==='POST'){assert.equal(JSON.parse(options.body).escenario,'EXITO');creado=true;datos=detalle();}
    else if(p.endsWith('/procesar')){assert.ok(creado);saldo=50;datos=detalle();}
    else if(p.includes('/historial/') || p.endsWith('/por-clave'))datos=detalle();
    else if(p.endsWith('/historial'))datos={contenido:[detalle()],page:0,size:10,totalElementos:1,totalPaginas:1};
    else throw new Error('Ruta inesperada: '+p);
    return new Response(JSON.stringify({status:200,codigo:'EXITO',datos}),{status:200});
  }});
  const c=new GpagoWebController({apiClient:api}); c.stage='home'; c.session={accessToken:'test',expiresAt:'2099-01-01T00:00:00Z'};
  c.cuentas=[{cuentaId:13,estatus:'ACTIVA'}];
  await c.cargarCatalogo(); assert.equal(c.catalog.productos.length,1);
  await c.iniciarCompra(c.catalog.productos[0]);
  await c.prevalidarYRevisar({montoRaw:'150',telefonoRaw:'5512345678'});
  assert.equal(c.purchase.stage,'review');
  await Promise.all([c.confirmarYEnviarPago(),c.confirmarYEnviarPago()]);
  assert.equal(c.purchase.outcomeKind,'captured'); assert.equal(c.purchase.saldoFinanciero.contabilizado,50);
  assert.equal(calls.filter(([m,p])=>m==='POST' && p==='/api/simulacion/pagos').length,1);
  await c.cargarHistorial(); assert.equal(c.history.items[0].simulado,true);
  await c.abrirDetalleHistorial(id);assert.equal(c.history.selectedDetail.referenciaInternaUpc,'12345');
  c.purchase.operacion=null;await c.consultarEstadoORecuperarCompra();
  assert.ok(calls.some(([m,p])=>m==='GET' && p.endsWith('/por-clave')));
  assert.ok(calls.every(([,p])=>!p.startsWith('/api/gestopago/')));
});

 test('Servicios con referencia conservan categoría y política del servidor, sin exigir teléfono', async () => {
  let enviado;
  const reglasCompra={habilitado:true,destino:'REFERENCIA',requiereReferencia:true,referenciaMinima:1,referenciaMaxima:100,montoMinimo:1,montoMaximo:10000,montoFijo:null};
  const api=new GpagoWebApiClient({baseUrl:SIMULACION_BASE_URL,fetchImpl:async(url,options)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/productos'))return new Response(JSON.stringify({datos:[{idProducto:900,idServicio:50,idCatTipoServicio:4,producto:'Electricidad',minimo:1,maximo:10000,reglasCompra}]}));
    enviado=JSON.parse(options.body);return new Response(JSON.stringify({datos:{contratoLocalValido:true}}));
  }});
  const [p]=await api.consultarCatalogoProductos({accessToken:'test'});
  assert.equal(p.idCatTipoServicio,4);assert.deepEqual(p.reglasCompra,reglasCompra);
  await api.validarPagoLocal({accessToken:'test',pago:{idProducto:900,idServicio:50,montoPago:123,referencia:'AB-123',telefono:null}});
  assert.equal(enviado.telefono,null);assert.equal(enviado.referencia,'AB-123');
 });

test('Detalle /servicios/:id en simulación carga el catálogo y selecciona el producto; un id inexistente queda sin producto', async () => {
  const api=new GpagoWebApiClient({baseUrl:SIMULACION_BASE_URL,fetchImpl:async(url)=>{
    assert.equal(new URL(url).pathname,'/api/simulacion/productos');
    return new Response(JSON.stringify({datos:[{idProducto:407,idServicio:1,producto:'Recarga $20',servicio:'Telcel',minimo:20,maximo:20,requiereReferencia:false}]}));
  }});
  const c=new GpagoWebController({apiClient:api}); c.stage='home'; c.session={accessToken:'test',expiresAt:'2099-01-01T00:00:00Z'};
  await c.seleccionarProductoPorId(407);
  assert.equal(c.catalog.selectedProduct?.idProducto,407);
  assert.equal(c.catalog.detailNotFound,false);
  await c.seleccionarProductoPorId(999999);
  assert.equal(c.catalog.selectedProduct,null);
  assert.equal(c.catalog.detailNotFound,true);
});

test('Servicios e historial se cargan solos al entrar a la pestaña, también en simulación; cerrar sesión pide confirmación',async()=>{
  const calls=[];
  const api=new GpagoWebApiClient({baseUrl:SIMULACION_BASE_URL,fetchImpl:async(url,options)=>{
    const p=new URL(url).pathname;calls.push(`${options.method} ${p}`);let datos;
    if(p==='/api/simulacion/productos')datos=[{idProducto:1,idServicio:1,producto:'Recarga',servicio:'Telcel',minimo:20,maximo:20,requiereReferencia:false}];
    else if(p.endsWith('/historial'))datos={contenido:[],page:0,size:10,totalElementos:0,totalPaginas:0};
    else if(p.includes('/abonos'))datos={contenido:[],page:0,size:10,totalElementos:0,totalPaginas:0};
    else if(p==='/auth/logout')datos={};
    else datos={};
    return new Response(JSON.stringify({status:200,codigo:'EXITO',datos}),{status:200});
  }});
  const c=new GpagoWebController({apiClient:api});c.stage='home';c.session={accessToken:'test',expiresAt:'2099-01-01T00:00:00Z'};
  await c.seleccionarTab('catalog');
  assert.equal(c.catalog.productos.length,1);assert.equal(c.catalog.hasLoaded,true);
  await c.seleccionarTab('history');
  assert.ok(calls.some(x=>x.endsWith('/historial')));
  c.pedirCerrarSesion();
  assert.equal(c.confirmandoCierre,true);assert.ok(c.session);          // aún no se cerró nada
  c.cancelarCierreSesion();assert.equal(c.confirmandoCierre,false);assert.ok(c.session);
  c.pedirCerrarSesion();await c.cerrarSesion();
  assert.equal(c.confirmandoCierre,false);assert.equal(c.session,null);
});
