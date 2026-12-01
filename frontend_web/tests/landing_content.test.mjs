import test from 'node:test';
import assert from 'node:assert/strict';
import { mountFeatureSwitcher, renderLandingContent } from '../landing-content.mjs';

test('El selector cambia panel con clic y teclado y elimina sus listeners', () => {
  const panels = [0, 1, 2].map(i => ({ hidden: i !== 0 }));
  const tabs = [0, 1, 2].map(() => ({ listeners: {},
    setAttribute(k, v) { this[k] = v; }, focus() { this.focused = true; },
    addEventListener(k, v) { this.listeners[k] = v; }, removeEventListener(k) { delete this.listeners[k]; },
  }));
  const root = { querySelectorAll: () => tabs, querySelector: s => panels[Number(s.slice(-1))] };
  const stop = mountFeatureSwitcher(root);
  tabs[1].listeners.click();
  assert.deepEqual(panels.map(p => p.hidden), [true, false, true]);
  let prevented = false;
  tabs[1].listeners.keydown({ key: 'ArrowDown', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(tabs[2].focused, true);
  assert.equal(tabs[2]['aria-selected'], 'true');
  assert.deepEqual(panels.map(p => p.hidden), [true, true, false]);
  stop();
  assert.ok(tabs.every(t => Object.keys(t.listeners).length === 0));
});

test('Los ejemplos no se presentan como comprobantes reales ni aconsejan repetir pagos pendientes', () => {
  const html = renderLandingContent();
  assert.match(html, /Vista ilustrativa\. No acredita un pago/);
  assert.match(html, /no asumas que es seguro volver a pagar/);
  assert.doesNotMatch(html, /clave de idempotencia|SEPOMEX|capturado|token JWT/);
  assert.match(html, /href="\/restablecer"/);
});
