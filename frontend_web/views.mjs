import { reglasCompra } from './purchase-rules.mjs';
import {
  DEFAULT_PUBLIC_API_BASE_URL,
  GpagoWebApiClient,
  formatMxn,
  formatServerTimestamp,
  maskAccount,
} from './api-client.mjs';
import { GpagoWebController } from './controller.mjs';
import { resolverBaseUrlInicial } from './environments.mjs';
import { NAV_ITEMS, ROUTES, parseRoute, pathFor, resolverRuta, sanitizarNext, tabParaRuta } from './router.mjs';
import { WebSecureSessionStore } from './session-store.mjs';
import {
  bindPagination, createToaster, escapeHtml, icon, iconoCategoria, nombreCategoria, renderBanner, renderEmpty, renderLoading, renderPagination, serviceVisual,
} from './ui.mjs';
import {
  applyFieldError, bindPasswordToggles, fieldHtml, viewConflict, viewLanding, viewLogin, viewOtp, viewRegistro,
} from './views-auth.mjs';
import { renderMisAbonosDemostracion, viewFondeo } from './views-fondeo.mjs';
import { viewGestion } from './views-gestion.mjs';
import { viewRestablecimiento } from './views-restablecimiento.mjs';

const hasActiveAccount = (c) => c.cuentas.some((x) => x.cuentaId > 0 && String(x.estatus).toUpperCase() === 'ACTIVA');

/* ───────────── Inicio ───────────── */
function viewHome({ controller, doc, appEl, state }) {
  const nombre = (controller.cliente?.nombre || '').trim();
  const completo = [controller.cliente?.nombre, controller.cliente?.apellidoPaterno].filter(Boolean).join(' ');
  const cuentas = controller.cuentas;
  const cuenta = cuentas.find((c) => String(c.estatus).toUpperCase() === 'ACTIVA') || cuentas[0] || null;
  const monto = !cuenta ? 'Sin cuenta activa' : state.balanceHidden ? '$ ••••••' : formatMxn(cuenta.saldo);
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="home-heading">
      <div class="greeting">
        <a class="avatar" href="${ROUTES.perfil.path}" data-route aria-label="Abrir perfil">${escapeHtml((nombre[0] || controller.perfil?.correo?.[0] || 'G').toUpperCase())}</a>
        <div><p class="help-text">Hola,</p><h1 id="home-heading" tabindex="-1">${escapeHtml(nombre || 'bienvenido')}</h1></div>
      </div>
      ${renderBanner(controller.feedback)}

      <div class="home-grid">
        <div class="stack-lg">
          <div class="balance-panel" role="group" aria-label="${cuenta ? `Saldo en cuenta ${state.balanceHidden ? 'oculto' : formatMxn(cuenta.saldo)}` : 'Saldo no disponible: sin cuenta activa'}">
            <div class="balance-label"><span>Saldo en cuenta${completo ? ` · ${escapeHtml(completo)}` : ''}</span>
              ${cuenta ? `<button type="button" id="balance-toggle" class="btn btn-on-dark" aria-pressed="${state.balanceHidden ? 'true' : 'false'}">${icon(state.balanceHidden ? 'eye' : 'eyeOff', { cls: 'icon-sm' })}${state.balanceHidden ? 'Mostrar' : 'Ocultar'}</button>` : ''}</div>
            <p class="balance-amount">${escapeHtml(monto)}</p>
            <p class="balance-meta">${cuenta ? `Cuenta ${escapeHtml(maskAccount(cuenta.numeroCuenta))}${cuentas.length > 1 ? ` · ${cuentas.length} cuentas` : ''}` : 'El servidor no entregó una cuenta propia.'}</p>
          </div>
          ${cuenta?.saldoDemostracion ? renderBanner({ tone: 'simulacion', title: 'Saldo de demostración', description: 'Dinero ficticio. Esta cuenta no puede usarse para pagos reales.' }) : ''}
          <a class="btn btn-primary btn-lg btn-full" href="${ROUTES.servicios.path}" data-route>${icon('receipt')}Pagar un servicio</a>
        </div>
        <div class="stack-md">
          <h2>Accesos</h2>
          <div class="quick-actions">
            <a class="quick-action" href="${ROUTES.servicios.path}" data-route>${icon('grid')}Servicios</a>
            <a class="quick-action" href="${ROUTES.historial.path}" data-route>${icon('history')}Historial</a>
            <button type="button" id="home-refresh" class="quick-action" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>${icon('sync')}Actualizar saldo</button>
          </div>
        </div>
      </div>
    </section>`;
  doc.getElementById('balance-toggle')?.addEventListener('click', () => { state.balanceHidden = !state.balanceHidden; viewHome({ controller, doc, appEl, state }); doc.getElementById('balance-toggle')?.focus(); });
  doc.getElementById('home-refresh')?.addEventListener('click', () => controller.refrescarPerfilYSesion());
}

/* ───────────── Servicios ───────────── */
function priceText(p) {
  return p.precio && p.precio > 0 ? formatMxn(p.precio) : 'Importe variable';
}

function viewCatalog({ controller, doc, appEl }) {
  const cats = controller.catalogCategorias;
  const list = controller.catalogFiltrados;
  const pagina = controller.catalogPaginaProductos;
  const cs = controller.catalog;
  const chips = [
    `<button type="button" class="chip" data-cat="ALL" aria-pressed="${cs.filterAll ? 'true' : 'false'}">Todas (${cs.productos.length})</button>`,
    ...cats.map((cat) => `<button type="button" class="chip" data-cat="${escapeHtml(cat.idCatTipoServicio ?? 'NONE')}" aria-pressed="${!cs.filterAll && cs.selectedCategoryId === cat.idCatTipoServicio ? 'true' : 'false'}">${escapeHtml(nombreCategoria(cat.idCatTipoServicio))} (${cat.productos.length})</button>`),
  ].join('');
  let body;
  if (cs.isLoading && !cs.hasLoaded) body = renderLoading('Cargando servicios…');
  else if (cs.error) body = `<div class="stack-md">${renderBanner(cs.error)}<button type="button" id="catalog-retry-btn" class="btn btn-primary">Reintentar</button></div>`;
  else if (list.length === 0) {
    const tieneFiltro = Boolean(cs.searchQuery.trim() || !cs.filterAll);
    body = renderEmpty({
      titulo: 'Sin servicios disponibles',
      descripcion: 'No se encontraron servicios con el filtro actual.',
      iconName: 'search',
      accion: tieneFiltro
        ? '<button type="button" id="catalog-clear-filters-btn" class="btn btn-secondary">Limpiar filtros</button>'
        : '<button type="button" id="catalog-retry-btn" class="btn btn-secondary">Consultar nuevamente</button>',
    });
  }
  else {
    body = `<div class="grid-cards" id="catalog-results">${pagina.map((p) => `
      <a class="card service-card" href="${pathFor('detalle', { id: p.idProducto })}" data-route>
        <div class="service-head">${serviceVisual(p)}<div><h2>${escapeHtml(p.producto)}</h2><p class="help-text">${escapeHtml(p.servicio)}</p></div></div>
        <div class="actions-wrap actions-between">
          <span class="badge badge-neutral">${escapeHtml(nombreCategoria(p.idCatTipoServicio))}</span>
          <span class="badge ${p.activo ? 'badge-success' : 'badge-pending'}">${icon(p.activo ? 'check' : 'clock', { cls: 'icon-sm' })}${p.activo ? 'Disponible' : 'No disponible'}</span>
        </div>
        <div class="amount" style="font-size:22px;line-height:30px">${escapeHtml(priceText(p))}</div>
      </a>`).join('')}</div>`;
  }
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="catalog-heading">
      <div class="section-title"><div><h1 id="catalog-heading" tabindex="-1">Servicios</h1><p class="help-text">Catálogo sincronizado en el servidor.</p></div>
        <button type="button" id="catalog-refresh-btn" class="btn btn-secondary" ${cs.isLoading || !controller.isOnline  ? 'disabled' : ''}>${icon('sync', { cls: 'icon-sm' })}Actualizar</button></div>
      ${controller.feedback && !controller.esSimulacion ? renderBanner(controller.feedback) : ''}
      <div class="field-group"><label class="field-label" for="catalog-search-input">Buscar servicio o producto</label>
        <input id="catalog-search-input" type="search" class="input-control" value="${escapeHtml(cs.searchQuery)}" placeholder="Nombre del servicio, producto o ID"  /></div>
      <div class="chip-row" role="group" aria-label="Filtrar por categoría">${chips}</div>
      <p class="help-text" role="status">${list.length ? `Mostrando ${controller.catalogPaginaActual * cs.pageSize + 1}–${Math.min((controller.catalogPaginaActual + 1) * cs.pageSize, list.length)} de ${list.length} servicios` : '0 servicios'}</p>
      ${body}
      ${!cs.error ? renderPagination({page: controller.catalogPaginaActual, totalPages: controller.catalogTotalPaginas, busy: cs.isLoading, idPrefix: 'catalog', label: 'Paginación de servicios'}) : ''}
    </section>`;
  bindPagination(doc, 'catalog', {page: controller.catalogPaginaActual, totalPages: controller.catalogTotalPaginas, onPage: (page) => {
    controller.cambiarPaginaCatalogo(page);
    doc.getElementById(`catalog-page-${controller.catalogPaginaActual}`)?.focus();
  }});
  doc.getElementById('catalog-refresh-btn')?.addEventListener('click', () => controller.cargarCatalogo());
  doc.getElementById('catalog-retry-btn')?.addEventListener('click', () => controller.cargarCatalogo());
  doc.getElementById('catalog-clear-filters-btn')?.addEventListener('click', () => {
    controller.seleccionarTodasCategoriasCatalogo();
    controller.actualizarBusquedaCatalogo('');
  });
  doc.getElementById('catalog-search-input')?.addEventListener('input', (e) => controller.actualizarBusquedaCatalogo(e.target.value));
  appEl.querySelectorAll('[data-cat]').forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.cat === 'ALL') controller.seleccionarTodasCategoriasCatalogo();
    else controller.seleccionarCategoriaCatalogo(btn.dataset.cat === 'NONE' ? null : Number(btn.dataset.cat));
  }));
}

/** Segunda verificación al cerrar sesión: diálogo modal accesible (Escape o "Seguir" cancelan). */
function syncLogoutDialog(controller, doc) {
  const existente = doc.getElementById('logout-dialog');
  if (!controller.confirmandoCierre || !controller.session) { existente?.remove(); return; }
  if (existente) return;
  const host = doc.createElement('div');
  host.id = 'logout-dialog';
  host.className = 'dialog-backdrop';
  host.innerHTML = `
    <div class="dialog-card stack-md" role="alertdialog" aria-modal="true" aria-labelledby="logout-dialog-t" aria-describedby="logout-dialog-d">
      <h2 id="logout-dialog-t">¿Cerrar sesión?</h2>
      <p id="logout-dialog-d" class="help-text">Se cerrará tu sesión en este dispositivo. Para volver a entrar necesitarás tu contraseña y un nuevo código de verificación.</p>
      <div class="actions-wrap">
        <button type="button" class="btn btn-secondary" id="logout-cancel">Seguir en GPago</button>
        <button type="button" class="btn btn-primary" id="logout-confirm">Sí, cerrar sesión</button>
      </div>
    </div>`;
  doc.body.appendChild(host);
  host.addEventListener('click', (e) => { if (e.target === host) controller.cancelarCierreSesion(); });
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); controller.cancelarCierreSesion(); return; }
    if (e.key !== 'Tab') return;
    const foco = [...host.querySelectorAll('button')];
    const i = foco.indexOf(doc.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); foco[foco.length - 1].focus(); }
    else if (!e.shiftKey && i === foco.length - 1) { e.preventDefault(); foco[0].focus(); }
  });
  host.querySelector('#logout-cancel').addEventListener('click', () => controller.cancelarCierreSesion());
  host.querySelector('#logout-confirm').addEventListener('click', () => controller.cerrarSesion());
  host.querySelector('#logout-cancel').focus();
}

function viewDetail({ controller, doc, appEl }) {
  const cs = controller.catalog;
  const p = cs.selectedProduct;
  const back = `<a class="breadcrumb" href="${ROUTES.servicios.path}" data-route>${icon('back', { cls: 'icon-sm' })}Servicios</a>`;
  if (!p) {
    const inner = cs.isLoading || !cs.hasLoaded ? renderLoading('Cargando servicio…')
      : cs.error ? `${renderBanner(cs.error)}`
        : renderEmpty({ titulo: 'Servicio no encontrado', descripcion: 'No existe un servicio con ese identificador en el catálogo actual.', iconName: 'search' });
    appEl.innerHTML = `<section class="stack-lg">${back}<h1 id="detail-heading" tabindex="-1">Detalle del servicio</h1>${inner}</section>`;
    return;
  }
  const razon = !p.activo ? 'Este producto no está disponible.' : !hasActiveAccount(controller) ? 'No tienes una cuenta propia activa para pagar.' : !controller.isOnline ? 'Sin conexión a Internet.' : '';
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="detail-heading">
      ${back}
      <div class="card stack-md">
        <div class="service-head">${serviceVisual(p)}<div><h1 id="detail-heading" tabindex="-1">${escapeHtml(p.producto)}</h1><p class="help-text">${escapeHtml(p.servicio)}</p></div></div>
        <div class="actions-wrap"><span class="badge badge-neutral">${escapeHtml(nombreCategoria(p.idCatTipoServicio))}</span>
          <span class="badge ${p.activo ? 'badge-success' : 'badge-pending'}">${icon(p.activo ? 'check' : 'clock', { cls: 'icon-sm' })}${p.activo ? 'Disponible' : 'No disponible'}</span></div>
        <div class="amount">${escapeHtml(priceText(p))}</div>
        <div class="summary-box">
          <div class="summary-row"><span>ID Producto</span><span class="folio">${escapeHtml(p.idProducto)}</span></div>
          <div class="summary-row"><span>ID Servicio</span><span class="folio">${escapeHtml(p.idServicio ?? 'No especificado')}</span></div>
          <div class="summary-row"><span>Datos para pagar</span><span>${!reglasCompra(p).habilitado ? 'Compra aún no habilitada' : [reglasCompra(p).telefono ? 'Teléfono a recargar' : null, reglasCompra(p).referencia ? 'Referencia del recibo' : null].filter(Boolean).join(' y ') || 'Sin datos adicionales'}</span></div>
        </div>
        <p class="help-text">${escapeHtml(p.legend || 'Sin indicaciones adicionales registradas para este producto.')}</p>
        ${renderBanner(controller.feedback)}
        <button type="button" id="detail-buy" class="btn btn-primary btn-lg btn-full" ${razon ? 'disabled aria-describedby="detail-buy-why"' : ''}>${p.activo ? 'Continuar a compra' : 'Producto no disponible'}</button>
        ${razon ? `<p class="help-text" id="detail-buy-why">${escapeHtml(razon)}</p>` : ''}
      </div>
    </section>`;
  doc.getElementById('detail-buy')?.addEventListener('click', () => controller.iniciarCompra(p));
}

/* ───────────── Estados de operación (texto + icono + color) ───────────── */
const ESTADO_UI = {
  CAPTURED: { etiqueta: 'Pagada', badge: 'badge-success', icono: 'check', titulo: 'Comprobante de pago' },
  FAILED: { etiqueta: 'Rechazada', badge: 'badge-rejected', icono: 'alert', titulo: 'Constancia de intento' },
  UNKNOWN: { etiqueta: 'Pendiente de confirmación', badge: 'badge-pending', icono: 'clock', titulo: 'Operación pendiente' },
  RESERVED: { etiqueta: 'En proceso', badge: 'badge-pending', icono: 'clock', titulo: 'Operación en proceso' },
  PROCESSING: { etiqueta: 'En proceso', badge: 'badge-pending', icono: 'clock', titulo: 'Operación en proceso' },
};
const estadoUi = (estado) => ESTADO_UI[String(estado || '').toUpperCase()] || { etiqueta: 'Estado no reconocido', badge: 'badge-neutral', icono: 'alert', titulo: 'Operación' };
const LEYENDAS_ESTADO = {
  FAILED: 'Constancia de intento — no acredita un pago',
  UNKNOWN: 'Operación pendiente de confirmación — no acredita un pago confirmado',
  RESERVED: 'Operación en proceso — no acredita un pago confirmado',
  PROCESSING: 'Operación en proceso — no acredita un pago confirmado',
};
const leyendaDeOperacion = (d) => (d.estado === 'CAPTURED' ? 'Comprobante de pago' : d.leyenda || LEYENDAS_ESTADO[d.estado] || 'Estado no reconocido — no acredita un pago');

/* ───────────── Compra y resultado ───────────── */
function viewPurchase({ controller, doc, win, appEl }) {
  const ps = controller.purchase;
  const p = ps.producto;
  if (!p) { appEl.innerHTML = `<section class="stack-lg">${renderEmpty({ titulo: 'Sin servicio seleccionado', descripcion: 'Elige un servicio para iniciar un pago.', iconName: 'grid', accion: `<a class="btn btn-primary" href="${ROUTES.servicios.path}" data-route>Ver servicios</a>` })}</section>`; return; }
  const copy = async (t) => { try { await win.navigator.clipboard.writeText(t); } catch { /* sin foco */ } };

  if (ps.stage === 'review') {
    const s = ps.solicitudConfirmada;
    appEl.innerHTML = `
      <section class="form-shell stack-lg" aria-labelledby="purchase-review-heading">
        <div class="card stack-md">
          <h1 id="purchase-review-heading" tabindex="-1">Confirmar y pagar</h1>
          <p class="help-text">Revisa los datos validados por el servidor antes de confirmar. Al confirmar se envía el pago una sola vez.</p>
          ${renderBanner(controller.feedback)}
          <div class="summary-box">
            <div class="summary-row"><span>Producto</span><strong>${escapeHtml(p.producto)}</strong></div>
            <div class="summary-row"><span>Cuenta</span><strong>#${escapeHtml(s.cuentaId)} (${escapeHtml(maskAccount(controller.cuentaActivaCompra?.numeroCuenta))})</strong></div>
            <div class="summary-row"><span>Importe total</span><strong>${escapeHtml(formatMxn(s.pago.montoPago))}</strong></div>
            <div class="summary-row"><span>Destino</span><span>${escapeHtml(s.pago.telefono || s.pago.referencia || 'Autorizado en servidor')}</span></div>
          </div>
          <div class="summary-box stack-sm"><span class="help-text">Clave de esta operación (evita cobros duplicados)</span><div class="folio">${escapeHtml(ps.idempotencyKey)}</div></div>
          <button type="button" id="purchase-confirm-btn" class="btn btn-primary btn-lg btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>${ps.isSubmitting ? 'Enviando operación segura…' : `Confirmar y pagar ${escapeHtml(formatMxn(s.pago.montoPago))}`}</button>
          <button type="button" id="purchase-edit-btn" class="btn btn-secondary btn-full" ${ps.isSubmitting ? 'disabled' : ''}>Modificar datos</button>
        </div>
      </section>`;
    doc.getElementById('purchase-confirm-btn')?.addEventListener('click', () => controller.confirmarYEnviarPago());
    doc.getElementById('purchase-edit-btn')?.addEventListener('click', () => controller.volverACapturaCompra());
    return;
  }

  if (ps.stage === 'result') {
    const op = ps.operacion;
    let out;
    if (ps.outcomeKind === 'captured' && op) {
      out = `
        <div class="receipt stack-md" data-testid="receipt">
          <div class="receipt-head">${icon('check')}<h2>${op.simulado ? 'Compra simulada completada' : 'Pago confirmado'}</h2><p class="help-text">${op.estadoCorreo === 'ENVIADO' ? 'El ticket fue enviado a tu correo registrado.' : op.estadoCorreo === 'REQUIERE_REVISION' ? 'No se pudo enviar el correo. Tu ticket permanece disponible en el historial.' : 'Tu ticket está guardado en el historial y su envío por correo está pendiente.'}</p>${op.simulado ? '<p class="help-text">Se descontó saldo de demostración. No se realizó un pago real.</p>' : ''}</div>
          <div class="amount" style="text-align:center">${escapeHtml(formatMxn(op.monto))}</div>
          <div class="summary-box">
            <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(p.producto)}</strong></div>
            <div class="summary-row"><span>Fecha (servidor)</span><span>${escapeHtml(formatServerTimestamp(op.serverTimestamp) || 'No incluida en la respuesta')}</span></div>
            <div class="summary-row"><span>Folio de seguimiento</span><span class="folio">${escapeHtml(op.id)}</span></div>
            ${op.referenciaInternaUpc ? `<div class="summary-row"><span>Referencia interna (UPC)</span><span class="folio">${escapeHtml(op.referenciaInternaUpc)}</span></div>` : ''}
            ${p.legend ? `<p class="help-text">${escapeHtml(p.legend)}</p>` : ''}
          </div>
          <div class="actions-wrap no-print"><button type="button" id="purchase-copy-uuid-btn" class="btn btn-secondary">${icon('copy', { cls: 'icon-sm' })}Copiar folio</button>
            <button type="button" id="purchase-print-btn" class="btn btn-secondary">Imprimir o guardar PDF</button>
            <a class="btn btn-secondary" href="${pathFor('comprobante', { id: op.id })}" data-route>Ver comprobante</a></div>
        </div>`;
    } else if (ps.outcomeKind === 'rejected' && op) {
      out = `${renderBanner({ tone: 'rejected', title: 'Pago rechazado', description: 'El proveedor confirmó que el pago no se aplicó. La reserva se liberó y no se hizo ningún cargo. Tu constancia de intento no acredita un pago.' })}
        <div class="summary-box stack-sm"><span class="help-text">Folio interno</span><div class="folio">${escapeHtml(op.id)}</div></div>
        <a class="btn btn-secondary btn-full no-print" href="${pathFor('comprobante', { id: op.id })}" data-route>Ver constancia de intento</a>`;
    } else if (ps.outcomeKind === 'pending' && op) {
      const enProceso = op.estado === 'RESERVED' || op.estado === 'PROCESSING';
      out = `${renderBanner({ tone: 'pending', title: enProceso ? 'Operación en proceso' : 'Operación pendiente de confirmación', description: enProceso ? 'Tu pago se está enviando. Aún no acredita un pago confirmado; consulta el estado en unos segundos.' : 'No acredita un pago confirmado. El importe sigue reservado y la operación no se reenvía: se concilia con el proveedor.' })}
        <div class="summary-box stack-sm"><span class="help-text">Folio interno</span><div class="folio">${escapeHtml(op.id)}</div>${op.revisionManual ? `<p class="badge badge-pending">${icon('alert', { cls: 'icon-sm' })}Requiere revisión manual</p>` : ''}</div>
        ${ps.error ? renderBanner(ps.error) : ''}
        <button type="button" id="purchase-poll-btn" class="btn btn-primary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Consultar estado</button>
        ${op.estado === 'UNKNOWN' && !op.revisionManual ? `<button type="button" id="purchase-reconcile-btn" class="btn btn-secondary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Solicitar conciliación</button>` : ''}
        <a class="btn btn-secondary btn-full no-print" href="${pathFor('comprobante', { id: op.id })}" data-route>Ver constancia</a>`;
    } else if (ps.outcomeKind === 'uncertain') {
      out = `${renderBanner(ps.error || { tone: 'network', title: 'No pudimos confirmar el resultado', description: 'No sabemos si el pago llegó a registrarse. No se reenvía automáticamente: consulta el estado antes de intentar de nuevo.' })}
        ${ps.noRegistrada
          ? `<button type="button" id="purchase-retry-btn" class="btn btn-primary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Reintentar el pago</button>`
          : `<button type="button" id="purchase-recover-btn" class="btn btn-primary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Consultar estado</button>`}`;
    } else {
      out = renderBanner(ps.error || { tone: 'rejected', title: 'Operación rechazada', description: 'El servidor rechazó la solicitud antes de enviarla al proveedor. No se hizo ningún cargo.' });
    }
    appEl.innerHTML = `
      <section class="form-shell stack-lg" aria-labelledby="purchase-result-heading">
        <div class="card stack-md"><h1 id="purchase-result-heading" tabindex="-1">Resultado de la operación</h1>${op?.codigoProveedor === '-1' ? '<p role="alert">GestoPago respondió con el código -1. El pago no está confirmado. Consulta su estado antes de volver a pagar.</p>' : ''}${out}
          <div class="actions-stack no-print"><a class="btn btn-secondary btn-full" href="${ROUTES.historial.path}" data-route>Ver historial</a>
          <a class="btn btn-secondary btn-full" href="${ROUTES.servicios.path}" data-route>Volver a servicios</a></div></div>
      </section>`;
    doc.getElementById('purchase-copy-uuid-btn')?.addEventListener('click', () => copy(op.id));
    doc.getElementById('purchase-print-btn')?.addEventListener('click', () => win.print());
    doc.getElementById('purchase-poll-btn')?.addEventListener('click', () => controller.consultarEstadoORecuperarCompra());
    doc.getElementById('purchase-reconcile-btn')?.addEventListener('click', () => controller.conciliarOperacionUnknown());
    doc.getElementById('purchase-recover-btn')?.addEventListener('click', () => controller.consultarEstadoORecuperarCompra());
    doc.getElementById('purchase-retry-btn')?.addEventListener('click', () => controller.confirmarYEnviarPago());
    return;
  }

  const reglas = reglasCompra(p);
  const fixed = reglas.montoFijo != null ? Number(reglas.montoFijo).toFixed(2) : '';
  const cuentaOptions = controller.cuentas.map((c) => `<option value="${escapeHtml(c.cuentaId)}" ${Number(c.cuentaId) === Number(ps.selectedCuentaId) ? 'selected' : ''}>#${escapeHtml(c.cuentaId)} · ${escapeHtml(maskAccount(c.numeroCuenta))} (${escapeHtml(c.estatus)})</option>`).join('');
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="purchase-heading">
      <a class="breadcrumb" href="${pathFor('detalle', { id: p.idProducto })}" data-route>${icon('back', { cls: 'icon-sm' })}Detalle del servicio</a>
      <div class="card stack-md">
        <div class="service-head">${serviceVisual(p)}<div><h1 id="purchase-heading" tabindex="-1">Preparar pago</h1><p class="help-text">${escapeHtml(p.producto)} · ${escapeHtml(p.servicio)}</p></div></div>
        ${ps.localValidationError ? renderBanner({ tone: 'rejected', title: 'Revisa los datos capturados', description: ps.localValidationError }) : ''}
        ${ps.error ? renderBanner(ps.error) : ''}
        <form id="purchase-form" class="stack-md" novalidate>
          <div class="field-group"><label class="field-label" for="purchase-account">Cuenta propia</label>
            <select id="purchase-account" name="cuentaId" class="input-control">${cuentaOptions}</select></div>
          ${ps.saldoFinanciero ? `<div class="summary-box"><span class="help-text">Disponible en servidor:</span> <strong>${escapeHtml(formatMxn(ps.saldoFinanciero.disponible))}</strong></div>` : ps.isLoadingSaldo ? '<p class="help-text" role="status">Consultando saldo disponible…</p>' : ''}
          ${!reglas.habilitado ? '<p role="status" class="status-banner status-pending">Este producto está en el catálogo, pero todavía no tiene una regla de compra habilitada. Por ahora no puedes pagarlo.</p>' : ''}
          ${reglas.telefono ? '<div class="field-group"><label class="field-label" for="purchase-dest">Número de teléfono a recargar</label><input id="purchase-dest" name="telefonoRaw" type="tel" maxlength="10" inputmode="numeric" class="input-control" autocomplete="off" aria-describedby="purchase-phone-help" /><p id="purchase-phone-help" class="field-hint">Escribe los 10 dígitos del número que recibirá la recarga.</p></div>' : ''}
          ${reglas.referencia ? `<div class="field-group"><label class="field-label" for="purchase-reference">Referencia del recibo o contrato</label><input id="purchase-reference" name="referenciaRaw" type="text" maxlength="${Number(reglas.referenciaMaxima) || 100}" class="input-control" autocomplete="off" aria-describedby="purchase-reference-help" /><p id="purchase-reference-help" class="field-hint">Identifica el servicio que vas a pagar. Cópiala de tu recibo; no es una cuenta bancaria.</p></div>` : ''}
          <div class="field-group"><label class="field-label" for="purchase-amount">Importe (MXN)</label>
            <input id="purchase-amount" name="montoRaw" type="text" inputmode="decimal" class="input-control" value="${escapeHtml(fixed)}" ${fixed ? 'readonly aria-describedby="purchase-amount-hint"' : ''} />
            ${fixed ? '<p class="field-hint" id="purchase-amount-hint">Importe fijo definido por el servicio.</p>' : ''}</div>
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${!reglas.habilitado || ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Prevalidar y revisar importe</button>
        </form>
      </div>
    </section>`;
  doc.getElementById('purchase-account')?.addEventListener('change', (e) => controller.seleccionarCuentaCompra(e.target.value));
  doc.getElementById('purchase-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    controller.prevalidarYRevisar({ montoRaw: fd.get('montoRaw'), telefonoRaw: fd.get('telefonoRaw'), referenciaRaw: fd.get('referenciaRaw') });
  });
}

/* ───────────── Historial y comprobante ───────────── */
const FILTROS_HISTORIAL = [
  ['TODOS', 'Todas'],
  ['CAPTURED', 'Pagadas'],
  ['FAILED', 'Rechazadas'],
  ['PENDIENTE', 'Pendientes'],
];
const VACIO_HISTORIAL = {
  TODOS: ['Sin operaciones', 'Aquí aparecerán tus pagos, rechazos y operaciones pendientes de confirmación.'],
  CAPTURED: ['Sin pagos confirmados', 'Todavía no tienes pagos confirmados con este filtro.'],
  FAILED: ['Sin operaciones rechazadas', 'No hay operaciones rechazadas con este filtro.'],
  PENDIENTE: ['Sin operaciones pendientes', 'No hay operaciones pendientes de confirmación con este filtro.'],
};

function viewHistory({ controller, doc, appEl }) {
  const hs = controller.history;
  const f = hs.filtro;
  let body;
  if (hs.isLoading && !hs.hasLoaded) body = renderLoading('Cargando historial…');
  else if (hs.error) body = `<div class="stack-md">${renderBanner(hs.error)}<button type="button" id="history-retry-btn" class="btn btn-primary">Reintentar</button></div>`;
  else if (hs.items.length === 0) { const [t, d] = VACIO_HISTORIAL[f.estado] || VACIO_HISTORIAL.TODOS; body = renderEmpty({ titulo: t, descripcion: d, iconName: 'history', accion: '<button type="button" id="history-retry-btn" class="btn btn-secondary">Consultar nuevamente</button>' }); }
  else {
    body = `<div class="grid-cards" aria-busy="${hs.isLoading ? 'true' : 'false'}">${hs.items.map((item) => {
      const ui = estadoUi(item.estado);
      const fecha = formatServerTimestamp(item.estado === 'CAPTURED' ? item.capturadoEn || item.creadoEn : item.creadoEn) || 'Sin fecha';
      return `
      <a class="card service-card" href="${pathFor('comprobante', { id: item.id })}" data-route>
        <div class="actions-wrap actions-between"><span class="badge ${ui.badge}">${icon(ui.icono, { cls: 'icon-sm' })}${escapeHtml(ui.etiqueta)}</span><span class="help-text">${escapeHtml(fecha)}</span></div>
        <h2>${escapeHtml(item.producto || `Producto #${item.idProducto}`)}</h2>
        <p class="help-text">${escapeHtml(item.servicio || `Servicio #${item.idServicio}`)}</p>
        <div class="amount" style="font-size:22px;line-height:30px">${escapeHtml(formatMxn(item.monto))}</div>
        <span class="help-text">${item.estado === 'CAPTURED' ? 'Ver comprobante' : 'Ver constancia'}</span>
      </a>`;
    }).join('')}</div>
      ${renderPagination({ page: hs.page, totalPages: hs.totalPaginas, busy: hs.isLoading, idPrefix: 'history', label: 'Paginación del historial' })}`;
  }
  const chips = FILTROS_HISTORIAL.map(([valor, texto]) => `<button type="button" class="chip" id="history-filter-${valor}" data-estado="${valor}" aria-pressed="${f.estado === valor ? 'true' : 'false'}">${texto}</button>`).join('');
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="history-heading">
      <div class="section-title"><div><h1 id="history-heading" tabindex="-1">Historial</h1><p class="help-text">Pagos, rechazos y operaciones pendientes · Total: ${escapeHtml(hs.totalElementos)}</p></div>
        <button type="button" id="history-refresh-btn" class="btn btn-secondary" ${hs.isLoading || !controller.isOnline ? 'disabled' : ''}>${icon('sync', { cls: 'icon-sm' })}Actualizar</button></div>
      ${controller.feedback && !controller.esSimulacion ? renderBanner(controller.feedback) : ''}
      <form id="history-filter-form" class="card stack-md" novalidate aria-label="Filtros del historial">
        <div class="chip-row" role="group" aria-label="Filtrar por estado">${chips}</div>
        <div class="field-row">
          <div class="field-group"><label class="field-label" for="history-desde">Desde</label><input id="history-desde" name="desde" type="date" class="input-control" value="${escapeHtml(f.desde)}" /></div>
          <div class="field-group"><label class="field-label" for="history-hasta">Hasta</label><input id="history-hasta" name="hasta" type="date" class="input-control" value="${escapeHtml(f.hasta)}" /></div>
        </div>
        <div class="actions-wrap">
          <button type="submit" class="btn btn-secondary">Aplicar fechas</button>
          ${f.desde || f.hasta ? '<button type="button" id="history-clear-dates-btn" class="btn btn-text">Limpiar fechas</button>' : ''}
        </div>
      </form>
      ${body}
      ${!controller.esSimulacion ? renderMisAbonosDemostracion(controller) : ''}
    </section>`;
  doc.getElementById('history-refresh-btn')?.addEventListener('click', () => controller.cargarHistorial(hs.page));
  doc.getElementById('history-retry-btn')?.addEventListener('click', () => controller.cargarHistorial(0));
  bindPagination(doc, 'history', { page: hs.page, totalPages: hs.totalPaginas, onPage: (p) => controller.cargarHistorial(p) });
  const leerFechas = () => ({ desde: doc.getElementById('history-desde')?.value || '', hasta: doc.getElementById('history-hasta')?.value || '' });
  appEl.querySelectorAll('[data-estado]').forEach((btn) => btn.addEventListener('click', () => controller.aplicarFiltroHistorial({ estado: btn.getAttribute('data-estado'), ...leerFechas() })));
  doc.getElementById('history-filter-form')?.addEventListener('submit', (e) => { e.preventDefault(); controller.aplicarFiltroHistorial({ estado: f.estado, ...leerFechas() }); });
  doc.getElementById('history-clear-dates-btn')?.addEventListener('click', () => controller.aplicarFiltroHistorial({ estado: f.estado, desde: '', hasta: '' }));
}

function viewReceipt({ controller, doc, win, appEl }) {
  const hs = controller.history;
  const d = hs.selectedDetail;
  const back = `<a class="breadcrumb no-print" href="${ROUTES.historial.path}" data-route>${icon('back', { cls: 'icon-sm' })}Historial</a>`;
  if (!d) {
    const inner = hs.detailError ? renderBanner(hs.detailError) : hs.isLoadingDetail || hs.detailId ? renderLoading('Cargando constancia…') : renderEmpty({ titulo: 'Constancia no encontrada', descripcion: 'No existe una operación tuya con ese identificador.', iconName: 'receipt' });
    appEl.innerHTML = `<section class="stack-lg">${back}<h1 id="receipt-heading" tabindex="-1">Constancia</h1>${inner}</section>`;
    return;
  }
  const folio = d.folioExternoDisponible;
  const ui = estadoUi(d.estado);
  const esPago = d.estado === 'CAPTURED';
  const leyenda = d.simulado ? 'Operación simulada — no acredita un pago real' : leyendaDeOperacion(d);
  const fechaEtiqueta = esPago ? 'Fecha de captura' : 'Fecha del intento';
  const fecha = formatServerTimestamp(esPago ? d.capturadoEn || d.creadoEn : d.creadoEn) || 'No disponible';
  const pendiente = d.estado === 'UNKNOWN' || d.estado === 'RESERVED' || d.estado === 'PROCESSING';
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="receipt-heading">
      ${back}
      <div class="receipt stack-md" data-estado="${escapeHtml(d.estado)}">
        <div class="receipt-head">${icon(ui.icono)}<h1 id="receipt-heading" tabindex="-1">${escapeHtml(leyenda)}</h1><p><span class="badge ${ui.badge}">${icon(ui.icono, { cls: 'icon-sm' })}${escapeHtml(ui.etiqueta)}</span></p></div>
        <div class="amount" style="text-align:center">${escapeHtml(formatMxn(d.monto))}</div>
        ${hs.detailError ? renderBanner(hs.detailError) : ''}
        ${d.requiereRevisionManual ? renderBanner({ tone: 'pending', title: 'Requiere conciliación', description: 'Esta operación necesita revisión manual en el servidor. Mientras tanto no acredita un pago.' }) : ''}
        <div class="summary-box">
          <div class="summary-row"><span>Folio interno</span><span class="folio">${escapeHtml(d.id)}</span></div>
          <div class="summary-row"><span>${fechaEtiqueta}</span><span>${escapeHtml(fecha)}</span></div>
          <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(d.servicio || `Servicio #${d.idServicio}`)}</strong></div>
          <div class="summary-row"><span>Producto</span><strong>${escapeHtml(d.producto || `Producto #${d.idProducto}`)}</strong></div>
          <div class="summary-row"><span>Importe</span><span>${escapeHtml(formatMxn(d.monto))}</span></div>
          <div class="summary-row"><span>Estado</span><span>${escapeHtml(ui.etiqueta)}</span></div>
          ${d.referenciaEnmascarada ? `<div class="summary-row"><span>Referencia</span><span class="folio">${escapeHtml(d.referenciaEnmascarada)}</span></div>` : ''}
          ${d.referenciaInternaUpc ? `<div class="summary-row"><span>Referencia interna (UPC)</span><span class="folio">${escapeHtml(d.referenciaInternaUpc)}</span></div>` : ''}
          ${folio ? `<div class="summary-row"><span>Folio del proveedor</span><span class="folio">${escapeHtml(folio)}</span></div>` : ''}
          ${d.leyendaProducto ? `<p class="help-text">${escapeHtml(d.leyendaProducto)}</p>` : ''}
          ${d.codigoProveedor === '-1' ? '<p role="status">GestoPago respondió con el código -1. La operación no está confirmada; consulta su estado antes de volver a pagar.</p>' : ''}
        </div>
        ${esPago ? '' : `<p class="help-text">${escapeHtml(leyenda)}.</p>`}
        <div class="actions-wrap no-print">
          ${pendiente ? '<button type="button" id="refresh-receipt" class="btn btn-primary">Consultar estado</button>' : ''}
          <button type="button" id="copy-hist-uuid" class="btn btn-secondary">${icon('copy', { cls: 'icon-sm' })}Copiar folio</button>
          <button type="button" id="print-receipt" class="btn btn-secondary">Imprimir o guardar PDF</button>
        </div>
      </div>
    </section>`;
  const copy = async (t) => { try { await win.navigator.clipboard.writeText(t); } catch { /* sin foco */ } };
  doc.getElementById('copy-hist-uuid')?.addEventListener('click', () => copy(d.id));
  doc.getElementById('refresh-receipt')?.addEventListener('click', () => controller.abrirDetalleHistorial(d.id, { modal: false }));
  doc.getElementById('print-receipt')?.addEventListener('click', () => win.print());
}

/* ───────────── Perfil ───────────── */
function viewProfile({ controller, doc, appEl, state }) {
  const nombre = [controller.cliente?.nombre, controller.cliente?.segundoNombre, controller.cliente?.apellidoPaterno, controller.cliente?.apellidoMaterno].filter(Boolean).join(' ');
  const cuentas = controller.cuentas.length
    ? controller.cuentas.map((c) => `
      <div class="summary-box stack-sm">
        <div class="actions-wrap actions-between"><strong>Cuenta #${escapeHtml(c.cuentaId)}</strong>
          <span class="badge ${c.estatus === 'ACTIVA' ? 'badge-success' : 'badge-neutral'}">${icon(c.estatus === 'ACTIVA' ? 'check' : 'info', { cls: 'icon-sm' })}${escapeHtml(c.estatus)}</span></div>
        <div class="folio">${escapeHtml(state.showAccounts ? c.numeroCuenta : maskAccount(c.numeroCuenta))}</div>
        <div class="amount" style="font-size:24px;line-height:32px">${escapeHtml(formatMxn(c.saldo))}</div>
      </div>`).join('')
    : '<p class="help-text">No hay cuentas propias asociadas.</p>';
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="profile-heading">
      <div class="section-title"><div><h1 id="profile-heading" tabindex="-1">Perfil</h1><p class="help-text">Tu sesión está activa en este navegador</p></div>
        <button type="button" id="refresh-session-btn" class="btn btn-secondary" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>${icon('shield', { cls: 'icon-sm' })}Verificar sesión</button></div>
      ${renderBanner(controller.feedback)}
      <div class="grid-cards">
        <article class="card stack-sm"><h2>Datos de la cuenta</h2>
          <p><strong>${escapeHtml(nombre || controller.perfil?.correo)}</strong></p>
          <p class="help-text">${escapeHtml(controller.perfil?.correo)}</p>
          <div class="actions-wrap"><span class="badge badge-neutral">Rol: ${escapeHtml(controller.perfil?.rol)}</span>
            <span class="badge badge-success">${icon('check', { cls: 'icon-sm' })}Estatus: ${escapeHtml(controller.cliente?.estatus || 'ACTIVO')}</span></div></article>
        <!-- Tarjeta de entorno oculta para la demostración; ent/ENTORNOS siguen disponibles si se necesita restaurarla. -->
        <article class="card stack-md" style="grid-column: 1 / -1"><div class="section-title"><h2>Cuentas propias</h2>
          <button type="button" id="toggle-accounts" class="btn btn-text" aria-pressed="${state.showAccounts ? 'true' : 'false'}">${state.showAccounts ? 'Ocultar números' : 'Mostrar números'}</button></div>${cuentas}</article>
      </div>
      <button type="button" id="profile-logout" class="btn btn-secondary btn-full no-print" style="max-width:480px">${icon('logout', { cls: 'icon-sm' })}Cerrar sesión</button>
    </section>`;
  doc.getElementById('refresh-session-btn')?.addEventListener('click', () => controller.refrescarPerfilYSesion());
  doc.getElementById('profile-logout')?.addEventListener('click', () => controller.pedirCerrarSesion());
  doc.getElementById('toggle-accounts')?.addEventListener('click', () => { state.showAccounts = !state.showAccounts; viewProfile({ controller, doc, appEl, state }); doc.getElementById('toggle-accounts')?.focus(); });
}

function viewNotFound({ appEl, controller }) {
  appEl.innerHTML = `<section class="form-shell">${renderEmpty({ titulo: 'Página no encontrada', descripcion: 'La dirección no corresponde a ninguna pantalla de GPago.', iconName: 'search', accion: `<a class="btn btn-primary" href="${controller.stage === 'home' ? ROUTES.inicio.path : ROUTES.login.path}" data-route>Ir al inicio</a>` })}</section>`;
}

/* ───────────── Montaje, rutas, PWA ───────────── */
export function mountGpagoWebApp(doc = globalThis.document, win = globalThis.window) {
  doc.addEventListener?.('error', e => { if (e.target?.matches?.('img[data-service-logo]')) e.target.hidden = true; }, true);
  doc.addEventListener?.('load', e => {
    if (e.target?.matches?.('img[data-service-logo]')) {
      const fallback = e.target.parentElement?.querySelector('[data-logo-fallback]'); if (fallback) fallback.hidden = true;
    }
  }, true);
  if (!doc || !win) return null;
  const appEl = doc.getElementById('gpago-app');
  if (!appEl) return null;
  const $ = (id) => doc.getElementById(id);
  const navEl = $('main-nav');
  const navList = $('nav-list');
  const frameEl = $('app-frame');
  const logoutBtn = $('header-logout-btn');
  const publicLinksEl = $('header-public-links');
  const installBtn = $('pwa-install-btn');
  const offlineBanner = $('offline-banner');
  const envPill = $('env-pill');
  const envBanner = $('env-banner');
  const updateToast = $('update-toast');

  const entornoConfigurado = doc.querySelector('meta[name="gpago-entorno"]')?.getAttribute('content') || '';
  const inicial = resolverBaseUrlInicial({ search: win.location.search, hostname: win.location.hostname, entornoConfigurado });
  let controller;
  try {
    controller = new GpagoWebController({ apiClient: new GpagoWebApiClient({ baseUrl: inicial.baseUrl }), sessionStore: new WebSecureSessionStore(win), isOnline: win.navigator?.onLine !== false });
  } catch {
    controller = new GpagoWebController({ apiClient: new GpagoWebApiClient({ baseUrl: DEFAULT_PUBLIC_API_BASE_URL }), sessionStore: new WebSecureSessionStore(win), isOnline: win.navigator?.onLine !== false });
  }
  const state = { loginEmail: '', balanceHidden: false, showAccounts: false, confirmarSalida: false };
  const ctx = () => ({ stage: controller.stage, tieneDesafio: Boolean(controller.desafio), tieneConflicto: Boolean(controller.conflicto) });
  let replaceNext = true;
  let lastRouteKey = null;
  let stopLandingMotion = null;
  let pendingNext = sanitizarNext(win.location.pathname);
  const rerender = () => render();

  /* Instalación */
  let deferredInstallPrompt = null;
  win.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); deferredInstallPrompt = event; installBtn?.classList.remove('hidden'); });
  win.addEventListener('appinstalled', () => { deferredInstallPrompt = null; installBtn?.classList.add('hidden'); });
  installBtn?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
  });

  /* Service Worker con aviso de nueva versión (no recarga sola: el JWT está solo en memoria). */
  if (win.navigator?.serviceWorker) {
    let reloading = false;
    const showUpdate = (worker) => {
      if (!updateToast) return;
      updateToast.classList.remove('hidden');
      updateToast.innerHTML = `<div class="status-banner status-pending" role="status"><div class="status-header"><span class="status-icon">${icon('sync')}</span><h2>Nueva versión disponible</h2></div>
        <p>Al actualizar se recargará la página y tendrás que iniciar sesión de nuevo.</p>
        <div class="actions-wrap"><button type="button" id="update-now" class="btn btn-primary">Actualizar ahora</button><button type="button" id="update-later" class="btn btn-text">Más tarde</button></div></div>`;
      $('update-now')?.addEventListener('click', () => worker.postMessage({ type: 'SKIP_WAITING' }));
      $('update-later')?.addEventListener('click', () => updateToast.classList.add('hidden'));
    };
    win.navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; win.location.reload(); });
    win.navigator.serviceWorker.register('/sw.js', { type: 'module', scope: '/', updateViaCache: 'none' }).then((reg) => {
      if (reg.waiting && win.navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && win.navigator.serviceWorker.controller) showUpdate(nw); });
      });
      doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') reg.update().catch(() => { }); });
    }).catch(() => { /* sin Service Worker: la app sigue funcionando por HTTPS */ });
  }

  win.addEventListener('online', () => controller.setOnline(true));
  win.addEventListener('offline', () => controller.setOnline(false));
  logoutBtn?.addEventListener('click', () => controller.pedirCerrarSesion());

  /* Navegación */
  function navigateTo(path) {
    const parsed = parseRoute(path);
    const guard = resolverRuta(parsed, ctx());
    replaceNext = false;
    Promise.resolve(controller.aplicarRuta(guard)).finally(render);
    render();
  }
  doc.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-route]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute('href');
    if (!href || !href.startsWith('/')) return;
    e.preventDefault();
    navigateTo(href);
  });
  win.addEventListener('popstate', () => {
    // Los enlaces a secciones públicas solo cambian el fragmento: conserva
    // la portada, el video y el panel elegido en lugar de reconstruirlos.
    if (win.location.pathname === pathFor(controller.rutaActual.name, controller.rutaActual.params)) return;
    const guard = resolverRuta(parseRoute(win.location.pathname), ctx());
    replaceNext = true;
    Promise.resolve(controller.aplicarRuta(guard)).finally(render);
    render();
  });

  function renderNav() {
    const home = controller.stage === 'home';
    navEl?.classList.toggle('hidden', !home);
    logoutBtn?.classList.toggle('hidden', !home);
    if (frameEl) frameEl.dataset.auth = home ? 'true' : 'false';
    if (!home || !navList) return;
    const activeTab = tabParaRuta(controller.rutaActual.name);
    const itemsVisibles = NAV_ITEMS.filter((n) => !n.soloEjecutivo || controller.esEjecutivo);
    navList.innerHTML = itemsVisibles.map((n) => `<li><a class="nav-link" href="${n.path}" data-route ${n.tab === activeTab ? 'aria-current="page"' : ''}>${icon(n.icono)}<span>${n.etiqueta}</span></a></li>`).join('');
  }

  function renderEnv() {
    // El aviso visible de entorno se mantiene desactivado para la demostración; el
    // enrutamiento real/simulación (controller.esSimulacion) sigue sin cambios.
    if (envPill) { envPill.className = 'env-pill hidden'; envPill.innerHTML = ''; }
    if (envBanner) { envBanner.classList.add('hidden'); envBanner.innerHTML = ''; }
  }

  function syncUrl() {
    const r = controller.rutaActual;
    const path = pathFor(r.name, r.params);
    if (win.location.pathname !== path) {
      const suffix = r.name === 'login' && pendingNext && controller.stage !== 'home' ? `?next=${encodeURIComponent(pendingNext)}` : '';
      win.history[replaceNext ? 'replaceState' : 'pushState']({}, '', path + suffix);
    }
    replaceNext = false;
  }

  function render() {
    // Aplicar la ruta pedida por URL una vez autenticado.
    if (controller.stage === 'home' && pendingNext) {
      const next = parseRoute(pendingNext);
      pendingNext = null;
      replaceNext = true;
      Promise.resolve(controller.aplicarRuta(resolverRuta(next, ctx()))).finally(render);
    }
    offlineBanner?.classList.toggle('hidden', controller.isOnline);
    const route = controller.rutaActual;
    const key = `${route.name}:${JSON.stringify(route.params)}:${controller.stage}`;
    const active = doc.activeElement;
    const keep = active && appEl.contains(active) && active.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;

    renderNav();
    renderEnv();
    publicLinksEl?.classList.toggle('hidden', route.name !== 'landing');
    const c = { controller, doc, win, appEl, state, rerender };
    stopLandingMotion?.();
    stopLandingMotion = null;
    switch (route.name) {
      case 'landing': stopLandingMotion = viewLanding(c); break;
      case 'login': viewLogin(c); break;
      case 'registro': viewRegistro(c); break;
      case 'restablecimiento': viewRestablecimiento(c); break;
      case 'otp': viewOtp(c); break;
      case 'conflicto': viewConflict(c); break;
      case 'inicio': viewHome(c); break;
      case 'servicios': viewCatalog(c); break;
      case 'detalle': viewDetail(c); break;
      case 'pagar': viewPurchase(c); break;
      case 'historial': viewHistory(c); break;
      case 'comprobante': viewReceipt(c); break;
      case 'perfil': viewProfile(c); break;
      case 'fondeo': viewFondeo(c); break;
      case 'gestion': viewGestion(c); break;
      default: viewNotFound(c);
    }
    syncUrl();
    doc.title = `${ROUTES[route.name]?.titulo || 'GPago'} · GPago`;
    syncLogoutDialog(controller, doc);

    if (key !== lastRouteKey) {
      lastRouteKey = key;
      appEl.querySelector('h1')?.focus({ preventScroll: false });
    } else if (keep) {
      const el = doc.getElementById(keep.id);
      if (el && el !== doc.activeElement) {
        el.focus({ preventScroll: true });
        if (typeof keep.start === 'number' && el.setSelectionRange) { try { el.setSelectionRange(keep.start, keep.end); } catch { /* tipo sin selección */ } }
      }
    }
  }

  const toaster = createToaster(doc, win);
  let ultimoToast = null;
  controller.subscribe(() => {
    const fb = controller.feedback;
    if (fb?.transient && fb !== ultimoToast) {
      ultimoToast = fb;
      toaster.show({ message: fb.description ? `${fb.title}. ${fb.description}` : fb.title, tone: 'success', key: fb.title });
    }
  });
  controller.subscribe(render);
  // Ruta inicial: el guardián decide con el estado actual ('/' muestra landing pública si no hay sesión).
  const first = resolverRuta(parseRoute(win.location.pathname), ctx());
  if (first.name === 'landing') controller.aplicarRuta(first);
  else if (first.name === 'registro') controller.irARegistro();
  render();
  return controller;
}
