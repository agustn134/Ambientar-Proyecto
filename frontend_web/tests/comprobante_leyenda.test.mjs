import test from 'node:test';
import assert from 'node:assert/strict';
import { leyendaComprobanteHtml } from '../views.mjs';

test('Comprobante: muestra la leyenda del producto escapada y con rótulo', () => {
  const html = leyendaComprobanteHtml('Recibe soporte 24h <b>ya</b>');
  assert.match(html, /Leyenda del producto/);
  assert.match(html, /Recibe soporte 24h &lt;b&gt;ya&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>ya/);
});
test('Comprobante: sin leyenda no inventa texto, lo indica', () => {
  assert.match(leyendaComprobanteHtml(''), /Sin leyenda registrada/);
  assert.match(leyendaComprobanteHtml(null), /Sin leyenda registrada/);
});
