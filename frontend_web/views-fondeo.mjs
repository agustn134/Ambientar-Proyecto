/**
 * Vistas del fondeo administrativo de demostración (solo EJECUTIVO con permiso explícito).
 * Estos abonos son dinero ficticio de aula: nunca representan depósitos verificados y siempre
 * se identifican con la leyenda "DEMOSTRACIÓN". Ocultar esta pantalla a un CLIENTE no es la
 * autorización real: el backend revalida rol + permiso en cada petición.
 */
import { formatMxn, formatServerTimestamp } from './api-client.mjs';
import { escapeHtml, icon, renderBanner, renderEmpty, renderLoading } from './ui.mjs';
import { fieldHtml, applyFieldError } from './views-auth.mjs';

const LEYENDA_DEMO = 'Abono de demostración · dinero ficticio de aula, no es un depósito bancario verificado';

function nombreCompletoResumen(c) {
  return [c.nombre, c.segundoNombre, c.apellidoPaterno, c.apellidoMaterno].filter(Boolean).join(' ');
}

function stepBuscar({ controller, doc }) {
  const f = controller.fondeo.filtro;
  return `
    <section class="card stack-md" aria-labelledby="fondeo-buscar-h">
      <h2 id="fondeo-buscar-h">Buscar cliente</h2>
      <p class="help-text">Busca por nombre, correo o CURP. Solo se muestran los datos necesarios para localizar la cuenta.</p>
      <form id="fondeo-buscar-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'fondeo-nombre', label: 'Nombre', value: f.nombre, maxlength: 50 })}
        ${fieldHtml({ id: 'fondeo-correo', label: 'Correo electrónico', type: 'email', value: f.correo, maxlength: 100, inputmode: 'email' })}
        ${fieldHtml({ id: 'fondeo-curp', label: 'CURP', value: f.curp, maxlength: 18 })}
        <button type="submit" class="btn btn-primary" ${controller.fondeo.isLoading ? 'disabled' : ''}>
          ${icon('search', { cls: 'icon-sm' })} Buscar
        </button>
      </form>
      ${controller.fondeo.isLoading ? renderLoading('Buscando clientes…') : ''}
      ${controller.fondeo.error ? renderBanner(controller.fondeo.error) : ''}
      ${renderResultados(controller)}
    </section>
  `;
}

function renderResultados(controller) {
  const { resultados, busquedaHecha, isLoading } = controller.fondeo;
  if (isLoading) return '';
  if (!busquedaHecha) return '';
  if (resultados.length === 0) {
    return renderEmpty({ titulo: 'Sin resultados', descripcion: 'Ningún cliente coincide con esos datos. Ajusta la búsqueda.', iconName: 'search' });
  }
  return `
    <ul class="list-plain stack-sm" role="list">
      ${resultados.map((c) => `
        <li class="card-row">
          <button type="button" class="btn-row" data-cliente-id="${c.clienteId}">
            <span class="icon-badge">${icon('person')}</span>
            <span class="stack-xs">
              <strong>${escapeHtml(nombreCompletoResumen(c))}</strong>
              <span class="help-text">${escapeHtml(c.correo || '')} · ${escapeHtml(String(c.estatus || ''))}</span>
            </span>
            ${icon('chevron')}
          </button>
        </li>
      `).join('')}
    </ul>
  `;
}

function stepCuentas({ controller }) {
  const { clienteSeleccionado, cuentas, isLoading, error } = controller.fondeo;
  return `
    <section class="card stack-md" aria-labelledby="fondeo-cuentas-h">
      <button type="button" class="btn btn-text" id="fondeo-volver-buscar">${icon('back', { cls: 'icon-sm' })} Buscar otro cliente</button>
      <h2 id="fondeo-cuentas-h">${escapeHtml(nombreCompletoResumen(clienteSeleccionado))}</h2>
      <p class="help-text">Selecciona la cuenta activa a la que se abonará.</p>
      ${isLoading ? renderLoading('Cargando cuentas…') : ''}
      ${error ? renderBanner(error) : ''}
      ${!isLoading && cuentas.length === 0
        ? renderEmpty({ titulo: 'Sin cuentas activas', descripcion: 'Este cliente no tiene cuentas activas disponibles para fondeo.', iconName: 'info' })
        : `<ul class="list-plain stack-sm" role="list">
            ${cuentas.map((cu) => `
              <li class="card-row">
                <button type="button" class="btn-row" data-cuenta-id="${cu.cuentaId}">
                  <span class="icon-badge">${icon('bank')}</span>
                  <span class="stack-xs"><strong>Cuenta ${escapeHtml(String(cu.cuentaId))}</strong><span class="help-text">Saldo actual: ${escapeHtml(formatMxn(cu.saldo))}</span></span>
                  ${icon('chevron')}
                </button>
              </li>
            `).join('')}
          </ul>`}
    </section>
  `;
}

function stepFormulario({ controller }) {
  const { form, erroresForm, clienteSeleccionado } = controller.fondeo;
  return `
    <section class="card stack-md" aria-labelledby="fondeo-form-h">
      <button type="button" class="btn btn-text" id="fondeo-volver-cuentas">${icon('back', { cls: 'icon-sm' })} Elegir otra cuenta</button>
      <h2 id="fondeo-form-h">Registrar abono de demostración</h2>
      <p class="help-text">Para ${escapeHtml(nombreCompletoResumen(clienteSeleccionado))}. Este abono no representa un depósito bancario real.</p>
      <form id="fondeo-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'fondeo-monto', label: 'Importe (MXN)', value: form.monto, inputmode: 'decimal', required: true, error: erroresForm.monto || '', hint: 'Hasta dos decimales.' })}
        ${fieldHtml({ id: 'fondeo-motivo', label: 'Motivo', value: form.motivo, maxlength: 140, required: true, error: erroresForm.motivo || '' })}
        ${fieldHtml({ id: 'fondeo-referencia', label: 'Referencia', value: form.referencia, maxlength: 60, error: erroresForm.referencia || '', hint: 'Opcional. Si existe un comprobante, anota su folio.' })}
        <button type="submit" class="btn btn-primary">Revisar</button>
      </form>
    </section>
  `;
}

function stepConfirmar({ controller }) {
  const { form, cuentaSeleccionadaId, clienteSeleccionado, isSubmitting, error } = controller.fondeo;
  return `
    <section class="card stack-md" aria-labelledby="fondeo-confirmar-h">
      <h2 id="fondeo-confirmar-h">Confirma el abono</h2>
      <div class="status-banner status-simulacion" role="status">
        <div class="status-header">${icon('flask')}<h2>Dinero ficticio de demostración</h2></div>
        <p>${LEYENDA_DEMO}. No se envía ningún pago real a GestoPago.</p>
      </div>
      <dl class="summary-list">
        <div><dt>Cliente</dt><dd>${escapeHtml(nombreCompletoResumen(clienteSeleccionado))}</dd></div>
        <div><dt>Cuenta</dt><dd>${escapeHtml(String(cuentaSeleccionadaId))}</dd></div>
        <div><dt>Importe</dt><dd>${escapeHtml(formatMxn(Number(form.monto.replace(',', '.'))))}</dd></div>
        <div><dt>Motivo</dt><dd>${escapeHtml(form.motivo)}</dd></div>
        ${form.referencia ? `<div><dt>Referencia</dt><dd>${escapeHtml(form.referencia)}</dd></div>` : ''}
      </dl>
      ${error ? renderBanner(error) : ''}
      <div class="actions-wrap">
        <button type="button" class="btn btn-secondary" id="fondeo-volver-formulario" ${isSubmitting ? 'disabled' : ''}>Editar</button>
        <button type="button" class="btn btn-primary" id="fondeo-confirmar-enviar" ${isSubmitting ? 'disabled aria-busy="true"' : ''}>
          ${isSubmitting ? 'Registrando…' : 'Confirmar abono'}
        </button>
      </div>
    </section>
  `;
}

function stepConstancia({ controller }) {
  const a = controller.fondeo.abono;
  return `
    <section class="card stack-md" aria-labelledby="fondeo-constancia-h">
      <div class="status-banner status-success" role="status">
        <div class="status-header">${icon('check')}<h2 id="fondeo-constancia-h">Abono registrado</h2></div>
        <p>${escapeHtml(a.leyenda || LEYENDA_DEMO)}</p>
      </div>
      <dl class="summary-list">
        <div><dt>Folio</dt><dd>${escapeHtml(a.folio)}</dd></div>
        <div><dt>Origen</dt><dd>${escapeHtml(a.origen)}</dd></div>
        <div><dt>Importe</dt><dd>${escapeHtml(formatMxn(a.monto))}</dd></div>
        <div><dt>Motivo</dt><dd>${escapeHtml(a.motivo)}</dd></div>
        ${a.referenciaEnmascarada ? `<div><dt>Referencia</dt><dd>${escapeHtml(a.referenciaEnmascarada)}</dd></div>` : ''}
        <div><dt>Saldo disponible de la cuenta</dt><dd>${escapeHtml(formatMxn(a.saldoDisponible))}</dd></div>
        <div><dt>Registrado</dt><dd>${escapeHtml(formatServerTimestamp(a.creadoEnServidor) || '—')}</dd></div>
      </dl>
      <div class="actions-wrap">
        <button type="button" class="btn btn-primary" id="fondeo-nuevo-abono">Registrar otro abono</button>
      </div>
    </section>
  `;
}

export function viewFondeo({ controller, doc }) {
  const appEl = doc.getElementById('gpago-app');
  const stage = controller.fondeo.stage;
  const body = stage === 'buscar' ? stepBuscar({ controller, doc })
    : stage === 'cuentas' ? stepCuentas({ controller })
    : stage === 'formulario' ? stepFormulario({ controller })
    : stage === 'confirmar' ? stepConfirmar({ controller })
    : stepConstancia({ controller });

  appEl.innerHTML = `
    <section class="form-shell stack-md">
      <h1 tabindex="-1">Fondeo de demostración</h1>
      ${body}
    </section>
  `;

  if (stage === 'buscar') {
    doc.getElementById('fondeo-buscar-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      controller.actualizarFiltroFondeo('nombre', doc.getElementById('fondeo-nombre')?.value || '');
      controller.actualizarFiltroFondeo('correo', doc.getElementById('fondeo-correo')?.value || '');
      controller.actualizarFiltroFondeo('curp', doc.getElementById('fondeo-curp')?.value || '');
      controller.buscarClientesFondeo();
    });
    doc.querySelectorAll('[data-cliente-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-cliente-id'));
        const resumen = controller.fondeo.resultados.find((c) => c.clienteId === id);
        if (resumen) controller.seleccionarClienteFondeo(resumen);
      });
    });
  } else if (stage === 'cuentas') {
    doc.getElementById('fondeo-volver-buscar')?.addEventListener('click', () => controller.volverABusquedaFondeo());
    doc.querySelectorAll('[data-cuenta-id]').forEach((btn) => {
      btn.addEventListener('click', () => controller.seleccionarCuentaFondeo(Number(btn.getAttribute('data-cuenta-id'))));
    });
  } else if (stage === 'formulario') {
    doc.getElementById('fondeo-volver-cuentas')?.addEventListener('click', () => controller.volverACuentasFondeo());
    const form = doc.getElementById('fondeo-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      controller.actualizarCampoAbono('monto', doc.getElementById('fondeo-monto')?.value || '');
      controller.actualizarCampoAbono('motivo', doc.getElementById('fondeo-motivo')?.value || '');
      controller.actualizarCampoAbono('referencia', doc.getElementById('fondeo-referencia')?.value || '');
      controller.revisarAbono();
    });
    const errores = controller.fondeo.erroresForm;
    applyFieldError(doc, 'fondeo-monto', errores.monto || '');
    applyFieldError(doc, 'fondeo-motivo', errores.motivo || '');
    applyFieldError(doc, 'fondeo-referencia', errores.referencia || '');
  } else if (stage === 'confirmar') {
    doc.getElementById('fondeo-volver-formulario')?.addEventListener('click', () => controller.volverAFormularioAbono());
    const btn = doc.getElementById('fondeo-confirmar-enviar');
    btn?.addEventListener('click', () => {
      if (btn.disabled) return; // evita doble envío por doble clic
      controller.confirmarYEnviarAbono();
    });
  } else if (stage === 'constancia') {
    doc.getElementById('fondeo-nuevo-abono')?.addEventListener('click', () => controller.volverABusquedaFondeo());
  }
}

/** Bloque "Mis abonos de demostración" embebido en Historial, para el cliente dueño de la cuenta. */
export function renderMisAbonosDemostracion(controller) {
  const m = controller.fondeo.misAbonos;
  if (!m.hasLoaded && !m.isLoading) return '';
  if (m.isLoading && !m.hasLoaded) return renderLoading('Cargando abonos de demostración…');
  if (m.error) return renderBanner(m.error);
  if (m.items.length === 0) return '';
  return `
    <section class="card stack-sm" aria-labelledby="mis-abonos-h">
      <h2 id="mis-abonos-h">Abonos de demostración</h2>
      <p class="help-text">${LEYENDA_DEMO}.</p>
      <ul class="list-plain stack-sm" role="list">
        ${m.items.map((a) => `
          <li class="card-row">
            <span class="icon-badge">${icon('flask')}</span>
            <span class="stack-xs">
              <strong>${escapeHtml(formatMxn(a.monto))}</strong>
              <span class="help-text">${escapeHtml(a.motivo)} · ${escapeHtml(formatServerTimestamp(a.creadoEnServidor) || '')}</span>
            </span>
          </li>
        `).join('')}
      </ul>
    </section>
  `;
}
