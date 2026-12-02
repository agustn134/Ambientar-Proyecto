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

test('Ingreso mensual: el tabulador depende de la ocupación y el monto debe caer en el rango elegido',async()=>{
  const {rangosDeIngreso,rangoPorId,rangoParaMonto,validarPaso}=await import('../registro.mjs');
  assert.notDeepEqual(rangosDeIngreso('Estudiante').map(r=>r.id+r.max),rangosDeIngreso('Comerciante').map(r=>r.id+r.max));
  assert.equal(rangosDeIngreso('Ocupación inventada'),(await import('../registro.mjs')).TABULADOR_GENERICO);
  const r=new GpagoRegistroController({api:{}});
  r.paso=5;r.setValor('ocupacion','Estudiante');r.setValor('rangoIngreso','r1');
  r.setValor('ingresoMensual','9000');
  assert.match(r.errores.ingresoMensual,/rango elegido/);
  r.setValor('ingresoMensual','3500');assert.equal(r.errores.ingresoMensual,undefined);
  assert.equal(rangoPorId('Estudiante','r1').max,5000);
  assert.equal(rangoParaMonto('Estudiante',3500).id,'r1');
  // Cambiar de ocupación invalida el rango elegido (no corresponde a otro tabulador)
  r.setValor('ocupacion','Docente');assert.equal(r.valores.rangoIngreso,'');
  const faltan=validarPaso(5,{...r.valores,empresa:'ACME'});
  assert.ok(faltan.rangoIngreso);
});

test('Errores en vivo: solo se ven en el campo que se escribe; los demás hasta intentar avanzar',()=>{
  const r=new GpagoRegistroController({api:{}});
  r.setValor('nombre','Ana1');
  assert.ok(r.errorVisible('nombre'));                 // lo escrito y mal queda marcado
  assert.equal(r.errorVisible('apellidoPaterno'),'');  // los demás no se marcan
  assert.deepEqual(Object.keys(r.erroresVisibles()),['nombre']);
  r.setValor('nombre','');                              // vaciar el campo quita la marca
  assert.equal(r.errorVisible('nombre'),'');
  r.siguiente();                                        // al pulsar Continuar sí se muestran los obligatorios
  assert.ok(r.errorVisible('apellidoPaterno'));
});
