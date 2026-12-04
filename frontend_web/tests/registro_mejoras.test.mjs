import test from 'node:test';
import assert from 'node:assert/strict';
import {GpagoRegistroController} from '../registro-controller.mjs';
import {PASOS,CAMPOS} from '../registro.mjs';
import {sugerirIdentificadores} from '../identificadores.mjs';
import {serviceVisual} from '../ui.mjs';

test('Registro en siete pasos y domicilio antes de contacto',()=>{
  assert.equal(PASOS.length,7);assert.ok(CAMPOS.codigoPostal.paso<CAMPOS.correoElectronico.paso);
  assert.equal(CAMPOS.nombre.paso,0);assert.equal(CAMPOS.nacionalidadId.paso,1);
});
test('Prefijos parciales orientativos y conservación de los identificadores completados',()=>{
  const v={nombre:'Ana',apellidoPaterno:'López',apellidoMaterno:'Pérez',fechaNacimiento:'1990-01-01',sexoId:'2',estadoNacimiento:'11'};
  assert.deepEqual(sugerirIdentificadores(v),{rfc:'LOPA900101',curp:'LOPA900101MGTPRN'});
  const r=new GpagoRegistroController({api:{}});
  for(const [k,vv] of Object.entries(v))r.setValor(k,vv);
  r.setValor('rfc','LOPA900101AB1');r.setValor('apellidoPaterno','Sánchez');
  assert.equal(r.valores.rfc,'LOPA900101AB1');
});
test('Solo valida el campo en edición y bloquea el correo ocupado en su propio paso',async()=>{
  const r=new GpagoRegistroController({api:{consultarDisponibilidadCorreo:async()=>false}});
  r.setValor('nombre','A');assert.ok(r.errores.nombre);assert.equal(r.errores.password,undefined);
  r.setValor('nombre','Ana');assert.equal(r.errores.nombre,undefined);
  r.paso=4;r.setValor('correoElectronico','ocupado@example.com');
  assert.equal(await r.avanzar(),'correoElectronico');assert.equal(r.paso,4);assert.match(r.errores.correoElectronico,/ya está registrado/);
});
test('Logo oficial usa el ID del servicio, sin token ni dominio inferido',()=>{
  const html=serviceVisual({idServicio:79,idCatTipoServicio:15,servicio:'Ejemplo'});
  assert.match(html,/https:\/\/gestopago.portalventas.net\/sistema\/images\/gestopago\/servicios\/79.png/);
  assert.doesNotMatch(html,/token=|logo.dev/);assert.match(html,/data-logo-fallback/);
});

test('Domicilio: número exterior obligatorio e interior opcional (dígitos + máx una letra al final)', async () => {
  const { Validadores, validarPaso } = await import('../registro.mjs');
  const r = new GpagoRegistroController({ api: {} });
  r.paso = 3;
  // Exterior vacío es inválido, interior vacío es válido
  assert.ok(Validadores.numeroExterior(''));
  assert.equal(Validadores.numeroInterior(''), null);
  // Válidos y conversión a mayúscula
  r.setValor('numeroExterior', '843a');
  assert.equal(r.valores.numeroExterior, '843A');
  assert.equal(r.errores.numeroExterior, undefined);
  // Añadir letra a 843A conserva 843A
  r.setValor('numeroExterior', '843AB');
  assert.equal(r.valores.numeroExterior, '843A');
  // Pegar valor ambiguo como 84A3 avisa sin convertirlo silenciosamente
  r.setValor('numeroExterior', '84A3');
  assert.equal(r.valores.numeroExterior, '84A3');
  assert.ok(r.errores.numeroExterior);
  // Inválidos en validador completo
  for (const inv of ['A843', '843AB', '84A3', '843-A']) {
    assert.ok(Validadores.numeroExterior(inv), `debe rechazar ${inv}`);
    assert.ok(Validadores.numeroInterior(inv), `debe rechazar interior ${inv}`);
  }
  const pasoErr = validarPaso(3, { paisId: '1', codigoPostal: '37880', asentamientoId: '1', calle: 'Hidalgo', numeroExterior: '', numeroInterior: '' });
  assert.ok(pasoErr.numeroExterior);
  assert.equal(pasoErr.numeroInterior, undefined);
});

test('Información laboral: tabulador desplegable mensual desde $5,000, precarga por ocupación y empresa opcional', async () => {
  const { INGRESOS_SUGERIDOS_OCUPACION, TABULADOR_SUELDOS_MENSUALES, validarPaso, construirSolicitudRegistro } = await import('../registro.mjs');
  assert.equal(TABULADOR_SUELDOS_MENSUALES[0].id, '5000');
  assert.equal(TABULADOR_SUELDOS_MENSUALES[0].etiqueta, 'Hasta $5,000');
  assert.equal(TABULADOR_SUELDOS_MENSUALES.at(-1).etiqueta, '$50,001 en adelante');
  const r = new GpagoRegistroController({ api: {} });
  r.paso = 5;
  r.setValor('ocupacion', 'Estudiante');
  assert.equal(r.valores.ingresoMensual, INGRESOS_SUGERIDOS_OCUPACION.Estudiante);
  // Al cambiar de ocupación mientras sigue automático, actualiza la sugerencia
  r.setValor('ocupacion', 'Docente');
  assert.equal(r.valores.ingresoMensual, INGRESOS_SUGERIDOS_OCUPACION.Docente);
  // Si la ocupación no tiene valor definido, queda vacío para captura manual
  r.setValor('ocupacion', 'Ocupación personalizada');
  assert.equal(r.valores.ingresoMensual, '');
  // Si el usuario modifica el ingreso, se conserva al cambiar de ocupación y navegar pasos
  r.setValor('ingresoMensual', '95000,75');
  assert.equal(r.valores.ingresoMensual, '95000.75');
  assert.equal(r.errores.ingresoMensual, undefined);
  r.setValor('ocupacion', 'Comerciante');
  assert.equal(r.valores.ingresoMensual, '95000.75');
  r.anterior();
  assert.equal(r.paso, 4);
  await r.avanzar();
  assert.equal(r.valores.ingresoMensual, '95000.75');
  // Empresa vacía o con espacios es válida y se serializa como null
  r.setValor('empresa', '   ');
  assert.deepEqual(validarPaso(5, r.valores), {});
  const payload = construirSolicitudRegistro({
    nombre: 'Ana', apellidoPaterno: 'López', apellidoMaterno: 'Pérez',
    fechaNacimiento: '1995-01-15', curp: 'LOPA950115MGTZRN01', rfc: 'LOPA950115ABC',
    sexoId: '1', nacionalidadId: '1', estadoCivilId: '1', correoElectronico: 'ana@example.com',
    telefonoMovil: '4771234567', paisId: '1', codigoPostal: '37880', asentamientoId: '1',
    calle: 'Hidalgo', numeroExterior: '843A', numeroInterior: '',
    ocupacion: 'Comerciante', empresa: '   ', ingresoMensual: '95000.75', password: 'Password1!',
  });
  assert.equal(payload.informacionLaboral.empresa, null);
  assert.equal(payload.informacionLaboral.ingresoMensual, 95000.75);
});

test('Errores en vivo: solo se ven en el campo que se escribe; los demás hasta intentar avanzar',()=>{
  const r=new GpagoRegistroController({api:{}});
  r.setValor('nombre','A');
  assert.ok(r.errorVisible('nombre'));                 // lo escrito y mal queda marcado
  assert.equal(r.errorVisible('apellidoPaterno'),'');  // los demás no se marcan
  assert.deepEqual(Object.keys(r.erroresVisibles()),['nombre']);
  r.setValor('nombre','');                              // vaciar el campo quita la marca
  assert.equal(r.errorVisible('nombre'),'');
  r.siguiente();                                        // al pulsar Continuar sí se muestran los obligatorios
  assert.ok(r.errorVisible('apellidoPaterno'));
});
