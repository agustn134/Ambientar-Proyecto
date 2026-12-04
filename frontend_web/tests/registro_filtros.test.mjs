import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarFiltroInput, filtrarCaptura } from '../registro.mjs';

test('Nombres y apellidos: solo letras y espacios (acentos y ñ permitidos)', () => {
  assert.equal(filtrarCaptura('nombre', '454343243253'), '');
  assert.equal(filtrarCaptura('nombre', 'José  Ángel_3!#'), 'José Ángel');
  assert.equal(filtrarCaptura('apellidoMaterno', ' Nuñez-Pérez1'), 'NuñezPérez');
});
test('Numéricos: teléfono, código postal e ingreso', () => {
  assert.equal(filtrarCaptura('telefonoMovil', '55 1234-5678 99'), '5512345678');
  assert.equal(filtrarCaptura('codigoPostal', 'ab37-8801'), '37880');
  assert.equal(filtrarCaptura('ingresoMensual', '12a,345.678.9'), '12.34');
  assert.equal(filtrarCaptura('ingresoMensual', '1,5'), '1.5');
});
test('CURP/RFC: mayúsculas y solo alfanuméricos; correo sin espacios ni acentos', () => {
  assert.equal(filtrarCaptura('curp', 'abcd-12 34ñ'), 'ABCD1234');
  assert.equal(filtrarCaptura('rfc', 'ab&c 12ñ-3'), 'AB&C12Ñ3');
  assert.equal(filtrarCaptura('correoElectronico', 'a b@ñx.com'), 'ab@x.com');
});
test('Domicilio y empresa: letras, números y signos propios; sin símbolos ajenos', () => {
  assert.equal(filtrarCaptura('calle', 'Av. 5 de Mayo #12 <b>'), 'Av. 5 de Mayo #12 b');
  assert.equal(filtrarCaptura('numeroExterior', '843a'), '843A');
  assert.equal(filtrarCaptura('numeroExterior', '843AB', '843A'), '843A');
  assert.equal(filtrarCaptura('numeroExterior', '84A3'), '84A3');
  assert.equal(filtrarCaptura('numeroInterior', '12'), '12');
  assert.equal(filtrarCaptura('empresa', 'Café & Co. S.A. ;'), 'Café & Co. S.A. ');
  assert.equal(filtrarCaptura('password', 'a b\tc'), 'abc');
  assert.equal(filtrarCaptura('sexoId', '3'), '3');
});

test('Filtros globales: login, OTP, compra, fondeo y gestión depuran texto y conservan cursor', () => {
  assert.equal(filtrarCaptura('correo', ' ana@gpago.mx '), 'ana@gpago.mx');
  assert.equal(filtrarCaptura('codigoOtp', '12-34a567'), '123456');
  assert.equal(filtrarCaptura('telefonoRecarga', '(55) 1234-56789'), '5512345678');
  assert.equal(filtrarCaptura('montoPago', '100,509'), '100.50');
  assert.equal(filtrarCaptura('referenciaPago', 'REF-01/$!* 2026'), 'REF-01/ 2026');
  assert.equal(filtrarCaptura('nombreFiltro', 'Ana 123!'), 'Ana ');
  assert.equal(filtrarCaptura('idCliente', 'abc900z'), '900');
  assert.equal(filtrarCaptura('folioUuid', '11111111-1111-XXXX-1111'), '11111111-1111--1111');
  assert.equal(filtrarCaptura('motivo', 'Abono año 2026\u0007!'), 'Abono año 2026!');

  const el = {
    value: '55ab12',
    selectionStart: 4,
    setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; },
  };
  assert.equal(aplicarFiltroInput(el, 'telefonoRecarga'), '5512');
  assert.equal(el.value, '5512');
  assert.equal(el.selectionStart, 2);
  assert.equal(el.selectionEnd, 2);
});

test('Ningún campo acepta emojis, ni siquiera contraseñas o texto libre', async () => {
  const { filtrarCaptura, quitarEmojis } = await import('../registro.mjs');
  assert.equal(quitarEmojis('A🙁b👍🏽c❤️d'), 'Abcd');
  assert.equal(filtrarCaptura('nombre', '@🙁fis kids'), 'fis kids');
  assert.equal(filtrarCaptura('password', 'Ab1🙂cd'), 'Ab1cd');
  assert.equal(filtrarCaptura('motivo', 'Ajuste 🎉'), 'Ajuste ');
  assert.equal(filtrarCaptura('busquedaCatalogo', 'luz 💡'), 'luz ');
  assert.equal(filtrarCaptura('campoSinRegla', 'hola 😀'), 'hola ');
});

test('Catálogos del registro: reintenta solos ante fallos de red antes de mostrar error', async () => {
  const { GpagoRegistroController: RegistroController } = await import('../registro-controller.mjs');
  let llamadas = 0;
  const api = { consultarOpcionesCatalogo: async () => { llamadas += 1; if (llamadas < 3) { const e = new Error('red'); e.isNetworkError = true; e.statusCode = 0; throw e; } return [{ id: 1, descripcion: 'Mexicana' }]; } };
  const r = new RegistroController({ api, esperasReintentoMs: [1, 1] });
  await r.cargarCatalogos();
  assert.equal(r.catalogos.nacionalidades.loaded, true);
  assert.equal(r.catalogos.nacionalidades.error, null);
});
