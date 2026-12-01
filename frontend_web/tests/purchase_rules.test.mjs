import test from 'node:test';
import assert from 'node:assert/strict';
import { GpagoWebController } from '../controller.mjs';

function compra(reglas) {
  const enviados = [];
  const c = new GpagoWebController({apiClient: {validarPagoLocal: async ({pago}) => { enviados.push(pago); return {contratoLocalValido: true}; }}});
  c.session = {accessToken: 'prueba', expiresAt: '2099-01-01T00:00:00Z'};
  c.cuentas = [{cuentaId: 1, estatus: 'ACTIVA'}];
  c.purchase.producto = {idProducto: 219, idServicio: 78, reglasCompra: reglas};
  c.purchase.selectedCuentaId = 1;
  return {c, enviados};
}
const base = {habilitado: true, destino: 'TELEFONO', requiereReferencia: false, montoMinimo: 40, montoMaximo: 40, montoFijo: 40};
test('El teléfono lo determina el servidor aunque el cliente intente seleccionar sin destino', async () => {
  const {c, enviados} = compra(base);
  await c.prevalidarYRevisar({montoRaw:'40', destinoModo:'none', destinoRaw:''});
  assert.equal(enviados.length, 0);
  await c.prevalidarYRevisar({montoRaw:'40', destinoModo:'referencia', telefonoRaw:'5512345678'});
  assert.equal(enviados[0].telefono, '5512345678');
  assert.equal(enviados[0].referencia, null);
});
test('Producto sin política o importe alterado: no se llama al servidor', async () => {
  for (const reglas of [null, {...base, habilitado:false}, base]) {
    const {c,enviados} = compra(reglas);
    await c.prevalidarYRevisar({montoRaw:'150', telefonoRaw:'5512345678'});
    assert.equal(enviados.length, 0);
  }
});
test('Referencia obligatoria se valida y viaja como referencia, no como teléfono', async () => {
  const {c,enviados} = compra({...base,destino:'REFERENCIA',requiereReferencia:true,referenciaMinima:5,referenciaMaxima:12});
  await c.prevalidarYRevisar({montoRaw:'40',referenciaRaw:'<xml>'});
  assert.equal(enviados.length,0);
  await c.prevalidarYRevisar({montoRaw:'40',referenciaRaw:'REC123'});
  assert.equal(enviados[0].referencia,'REC123');
  assert.equal(enviados[0].telefono,null);
});
test('Destino fijo omite datos arbitrarios del navegador', async () => {
  const {c,enviados} = compra({...base,destino:'FIJO'});
  await c.prevalidarYRevisar({montoRaw:'40',telefonoRaw:'5512345678',referenciaRaw:'REC123'});
  assert.equal(enviados[0].telefono,null);
  assert.equal(enviados[0].referencia,null);
});
