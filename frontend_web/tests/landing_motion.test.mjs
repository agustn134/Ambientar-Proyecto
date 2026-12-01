import test from 'node:test';
import assert from 'node:assert/strict';
import { heroProgress, mountLandingMotion } from '../landing-motion.mjs';

function fixture({ reduced = false, saveData = false } = {}) {
  const emitter = () => ({ listeners: new Map(),
    addEventListener(name, fn) { this.listeners.set(name, fn); },
    removeEventListener(name) { this.listeners.delete(name); },
    emit(name) { this.listeners.get(name)?.(); },
  });
  const video = { ...emitter(), paused: true, dataset: { src: '/assets/gpago-landing.mp4' }, loads: 0, plays: 0,
    load() { this.loads++; }, getAttribute() { return this.src; }, removeAttribute() { delete this.src; },
    play() { this.plays++; this.paused = false; this.emit('playing'); return Promise.resolve(); },
    pause() { this.paused = true; this.emit('pause'); },
  };
  const button = { ...emitter(), setAttribute(name, value) { this[name] = value; } };
  const doc = { ...emitter(), hidden: false };
  const hero = { dataset: {}, style: { setProperty() {} }, getBoundingClientRect: () => ({ top: 0, height: 1200 }),
    querySelector: selector => selector === 'video' ? video : button };
  const root = { ownerDocument: doc, querySelector: () => hero };
  const mq = { ...emitter(), matches: reduced };
  const win = { ...emitter(), navigator: { connection: { ...emitter(), saveData } }, innerHeight: 800,
    matchMedia: q => q.includes('prefers') ? mq : { ...emitter(), matches: false },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  };
  return { root, win, video, button, doc, hero };
}

test('El progreso queda acotado al recorrido del hero', () => {
  assert.equal(heroProgress(100, 1200, 800), 0);
  assert.equal(heroProgress(-200, 1200, 800), 0.5);
  assert.equal(heroProgress(-900, 1200, 800), 1);
  assert.equal(heroProgress(0, 500, 800), 0);
});

test('Video activo por defecto sin sonido, con pausa incluso en movimiento reducido', async () => {
  for (const policy of [{}, { reduced: true }, { saveData: true }]) {
    const f = fixture(policy);
    const stop = mountLandingMotion(f.root, f.win);
    await Promise.resolve();
    assert.equal(f.video.loads, 1);
    assert.equal(f.video.muted, true);
    assert.equal(f.button.textContent, 'Pausar video');
    assert.equal(f.video.src, '/assets/gpago-landing.mp4');
    assert.equal(f.video.paused, false);
    f.button.emit('click');
    assert.equal(f.video.paused, true);
    stop();
  }
});

test('Visibilidad pausa el video y desmontar elimina listeners y fuente', async () => {
  const f = fixture();
  const stop = mountLandingMotion(f.root, f.win);
  await Promise.resolve();
  assert.equal(f.video.paused, false);
  f.doc.hidden = true; f.doc.emit('visibilitychange');
  assert.equal(f.video.paused, true);
  stop();
  assert.equal(f.win.listeners.size, 0);
  assert.equal(f.doc.listeners.size, 0);
  assert.equal(f.video.src, undefined);
  assert.equal(f.video.listeners.size, 0);
});

test('Fallo del recurso conserva la portada y retira el control de reproducción', () => {
  const f = fixture();
  const stop = mountLandingMotion(f.root, f.win);
  f.video.emit('error');
  assert.equal(f.hero.dataset.video, 'unavailable');
  assert.equal(f.button.hidden, true);
  assert.equal(f.video.paused, true);
  stop();
});
