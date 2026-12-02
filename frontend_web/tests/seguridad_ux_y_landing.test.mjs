import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { GpagoWebController } from '../controller.mjs';
import { construirSolicitudRegistro } from '../registro.mjs';
import { parseRoute, resolverRuta } from '../router.mjs';
import { buildPaginationItems, escapeHtml, renderBanner, renderPagination } from '../ui.mjs';
import { viewLanding, viewRegistro } from '../views-auth.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = join(HERE, '..');

test('Landing pública: "/" abre landing sin sesión y redirige a "/inicio" con sesión', () => {
  const parsed = parseRoute('/');
  assert.equal(parsed.name, 'landing');
  assert.equal(resolverRuta(parsed, { stage: 'login' }).name, 'landing');
  assert.equal(resolverRuta(parsed, { stage: 'home' }).name, 'inicio');
});

test('Landing pública: renderiza secciones y CTAs reales sin exponer que corre en simulación', () => {
  const appEl = { innerHTML: '' };
  viewLanding({ controller: { esSimulacion: true }, appEl });
  assert.match(appEl.innerHTML, /id="landing-heading"/);
  assert.match(appEl.innerHTML, /Funcionalidades principales/);
  assert.match(appEl.innerHTML, /Cómo funciona/);
  assert.match(appEl.innerHTML, /Seguridad y control operativo/);
  assert.match(appEl.innerHTML, /Preguntas frecuentes/);
  assert.match(appEl.innerHTML, /href="\/crear-cuenta"/);
  assert.match(appEl.innerHTML, /href="\/login"/);
  // La demostración oculta el aviso de simulación aunque el backend siga siendo el de práctica.
  assert.doesNotMatch(appEl.innerHTML, /dinero ficticio|entorno de simulaci[oó]n/i);
  assert.doesNotMatch(appEl.innerHTML, /certificaci[oó]n OWASP|alianza oficial/i);
});

test('Paginación unificada: <nav>, aria-current="page", extremos deshabilitados y elipsis compacta', () => {
  assert.deepEqual(buildPaginationItems(0, 25), [0, 1, '...', 24]);
  assert.deepEqual(buildPaginationItems(10, 25), [0, '...', 9, 10, 11, '...', 24]);

  const htmlStart = renderPagination({ page: 0, totalPages: 25, idPrefix: 'hist', label: 'Paginación del historial' });
  assert.match(htmlStart, /<nav class="pagination" aria-label="Paginación del historial"/);
  assert.match(htmlStart, /id="hist-prev" disabled/);
  assert.match(htmlStart, /id="hist-page-0"[^>]*aria-current="page"/);
  assert.match(htmlStart, /<span class="pagination-ellipsis" aria-hidden="true">…<\/span>/);

  const htmlEnd = renderPagination({ page: 24, totalPages: 25, idPrefix: 'hist' });
  assert.match(htmlEnd, /id="hist-next" disabled/);
  assert.match(htmlEnd, /id="hist-page-24"[^>]*aria-current="page"/);
});

test('Seguridad XSS y registro: escapa HTML malicioso y no serializa rol/permisos/saldo en registro', () => {
  const xss = '<usuario><script>alert(1)</script>';
  assert.equal(escapeHtml(xss), '&lt;usuario&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  const banner = renderBanner({ tone: 'rejected', title: xss, description: xss });
  assert.doesNotMatch(banner, /<script>/);
  assert.match(banner, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  const dto = construirSolicitudRegistro({
    nombre: 'Ana', segundoNombre: '', apellidoPaterno: 'López', apellidoMaterno: 'Pérez',
    fechaNacimiento: '1990-01-01', curp: 'LOPA900101MGTPRN08', rfc: 'LOPA900101AB1',
    sexoId: '2', nacionalidadId: '1', estadoCivilId: '1',
    correoElectronico: 'ana@example.com', telefonoMovil: '4151234567', telefonoAlternativo: '',
    paisId: '1', codigoPostal: '37900', asentamientoId: '10', calle: 'Hidalgo', numeroExterior: '12', numeroInterior: '',
    ocupacion: 'Ingeniera', empresa: 'ACME', ingresoMensual: '12500.50',
    password: 'Clave#2026<script>', confirmacionPassword: 'Clave#2026<script>',
    rol: 'EJECUTIVO', saldo: 999999, permisoFondeoDemo: true,
  });
  assert.equal('rol' in dto, false);
  assert.equal('saldo' in dto, false);
  assert.equal('permisoFondeoDemo' in dto, false);
  assert.equal(dto.password, 'Clave#2026<script>');
});

test('Seguridad CSS: foco programático en títulos sin outline global:none y footer sin position:fixed', () => {
  const css = readFileSync(join(WEB_DIR, 'styles.css'), 'utf8');
  assert.match(css, /h1\[tabindex='-1'\]:focus-visible[\s\S]*outline:\s*none;/);
  assert.match(css, /body\s*\{[\s\S]*min-height:\s*100dvh;[\s\S]*display:\s*flex;[\s\S]*flex-direction:\s*column;/);
  assert.match(css, /body:has\(\.landing-cinema\)\s+\.app-header\s+\.btn-text:hover:not\(:disabled\)\s*\{\s*background:\s*#DCE8FF;\s*color:\s*var\(--primary-deep\);\s*\}/);
  assert.match(css, /\.landing-cinema-stage\s*\{[^}]*top:\s*64px;/);
  const footerBlock = css.match(/\.app-footer\s*\{[^}]*\}/)?.[0] || '';
  assert.doesNotMatch(footerBlock, /position:\s*fixed/);
});

test('Autorización cliente: CLIENTE no puede abrir gestión ni fondeo en el controlador', async () => {
  const ctrl = new GpagoWebController();
  ctrl.stage = 'home';
  ctrl.perfil = { usuarioId: 1, clienteId: 1, correo: 'c@example.com', rol: 'CLIENTE' };
  ctrl.seleccionarTab('gestion');
  assert.notEqual(ctrl.activeTab, 'gestion');
  ctrl.seleccionarTab('fondeo');
  assert.notEqual(ctrl.activeTab, 'fondeo');
});

test('Registro: barra de progreso accesible refleja el paso real (Tendencia a la meta)', () => {
  const ctrl = new GpagoWebController();
  ctrl.irARegistro();
  ctrl.registro.paso = 3;
  const noopDoc = {
    getElementById: () => null,
    querySelectorAll: () => [],
  };
  const appEl = {
    innerHTML: '',
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  viewRegistro({ controller: ctrl, doc: noopDoc, appEl, state: {}, rerender: () => {} });
  assert.match(appEl.innerHTML, /role="progressbar"[^>]*aria-valuemax="7"[^>]*aria-valuenow="4"/);
  assert.match(appEl.innerHTML, /Paso 4 de 7/);

  ctrl.registro.paso = 6;
  viewRegistro({ controller: ctrl, doc: noopDoc, appEl, state: {}, rerender: () => {} });
  assert.match(appEl.innerHTML, /data-toggle-password="reg-password"/);
  assert.match(appEl.innerHTML, /data-toggle-password="reg-confirmacionPassword"/);
});
