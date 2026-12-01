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
  r.setValor('nombre','Ana1');assert.ok(r.errores.nombre);assert.equal(r.errores.password,undefined);
  r.setValor('nombre','Ana');assert.equal(r.errores.nombre,undefined);
  r.paso=4;r.setValor('correoElectronico','ocupado@example.com');
  assert.equal(await r.avanzar(),'correoElectronico');assert.equal(r.paso,4);assert.match(r.errores.correoElectronico,/ya está registrado/);
});
test('Logo oficial usa el ID del servicio, sin token ni dominio inferido',()=>{
  const html=serviceVisual({idServicio:79,idCatTipoServicio:15,servicio:'Ejemplo'});
  assert.match(html,/https:\/\/gestopago.portalventas.net\/sistema\/images\/gestopago\/servicios\/79.png/);
  assert.doesNotMatch(html,/token=|logo.dev/);assert.match(html,/data-logo-fallback/);
});
