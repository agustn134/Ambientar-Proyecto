import {
  DEFAULT_PUBLIC_API_BASE_URL,
  GpagoWebApiClient,
  formatMxn,
  formatServerTimestamp,
  maskAccount,
} from './api-client.mjs';
import { GpagoWebController } from './controller.mjs';
import { ENTORNOS, etiquetaEntorno, resolverBaseUrlInicial } from './environments.mjs';
import { NAV_ITEMS, ROUTES, parseRoute, pathFor, resolverRuta, sanitizarNext, tabParaRuta } from './router.mjs';
import { WebSecureSessionStore } from './session-store.mjs';
import {
  escapeHtml, icon, iconoCategoria, nombreCategoria, renderBanner, renderEmpty, renderLoading, serviceVisual,
} from './ui.mjs';
import {
  applyFieldError, bindPasswordToggles, fieldHtml, viewConflict, viewLogin, viewOtp, viewRegistro,
} from './views-auth.mjs';

const SIM_NOTICE = (swagger) => `
  <div class="status-banner status-simulacion" role="status">
    <div class="status-header"><span class="status-icon">${icon('flask')}</span><h2>Entorno de simulación</h2></div>
    <p>Esta sección usa el contrato de pagos reales y está bloqueada en simulación: no se envía ninguna operación ficticia desde la Web.
    Los pagos ficticios se prueban en <a href="${escapeHtml(swagger)}" target="_blank" rel="noopener noreferrer">Swagger de simulación</a>.
    Para el catálogo y pagos del backend principal, cierra sesión y elige el entorno Principal.</p>
  </div>`;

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
      ${controller.esSimulacion ? SIM_NOTICE(ENTORNOS.simulacion.swaggerUrl) : ''}
      <div class="home-grid">
        <div class="stack-lg">
          <div class="balance-panel" role="group" aria-label="${cuenta ? `Saldo en cuenta ${state.balanceHidden ? 'oculto' : formatMxn(cuenta.saldo)}` : 'Saldo no disponible: sin cuenta activa'}">
            <div class="balance-label"><span>Saldo en cuenta${completo ? ` · ${escapeHtml(completo)}` : ''}</span>
              ${cuenta ? `<button type="button" id="balance-toggle" class="btn btn-on-dark" aria-pressed="${state.balanceHidden ? 'true' : 'false'}">${icon(state.balanceHidden ? 'eye' : 'eyeOff', { cls: 'icon-sm' })}${state.balanceHidden ? 'Mostrar' : 'Ocultar'}</button>` : ''}</div>
            <p class="balance-amount">${escapeHtml(monto)}</p>
            <p class="balance-meta">${cuenta ? `Cuenta ${escapeHtml(maskAccount(cuenta.numeroCuenta))}${cuentas.length > 1 ? ` · ${cuentas.length} cuentas` : ''}` : 'El servidor no entregó una cuenta propia.'}</p>
          </div>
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
  const cs = controller.catalog;
  const chips = [
    `<button type="button" class="chip" data-cat="ALL" aria-pressed="${cs.filterAll ? 'true' : 'false'}">Todas (${cs.productos.length})</button>`,
    ...cats.map((cat) => `<button type="button" class="chip" data-cat="${escapeHtml(cat.idCatTipoServicio ?? 'NONE')}" aria-pressed="${!cs.filterAll && cs.selectedCategoryId === cat.idCatTipoServicio ? 'true' : 'false'}">${escapeHtml(nombreCategoria(cat.idCatTipoServicio))} (${cat.productos.length})</button>`),
  ].join('');
  let body;
  if (controller.esSimulacion) body = SIM_NOTICE(ENTORNOS.simulacion.swaggerUrl);
  else if (cs.isLoading && !cs.hasLoaded) body = renderLoading('Cargando servicios…');
  else if (cs.error) body = `<div class="stack-md">${renderBanner(cs.error)}<button type="button" id="catalog-retry-btn" class="btn btn-primary">Reintentar</button></div>`;
  else if (list.length === 0) body = renderEmpty({ titulo: 'Sin servicios disponibles', descripcion: 'No se encontraron servicios con el filtro actual.', iconName: 'search', accion: '<button type="button" id="catalog-retry-btn" class="btn btn-secondary">Consultar nuevamente</button>' });
  else {
    body = `<div class="grid-cards">${list.map((p) => `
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
        <button type="button" id="catalog-refresh-btn" class="btn btn-secondary" ${cs.isLoading || !controller.isOnline || controller.esSimulacion ? 'disabled' : ''}>${icon('sync', { cls: 'icon-sm' })}Actualizar</button></div>
      ${controller.feedback && !controller.esSimulacion ? renderBanner(controller.feedback) : ''}
      <div class="field-group"><label class="field-label" for="catalog-search-input">Buscar servicio o producto</label>
        <input id="catalog-search-input" type="search" class="input-control" value="${escapeHtml(cs.searchQuery)}" placeholder="Nombre del servicio, producto o ID" ${controller.esSimulacion ? 'disabled' : ''} /></div>
      <div class="chip-row" role="group" aria-label="Filtrar por categoría">${chips}</div>
      ${body}
    </section>`;
  doc.getElementById('catalog-refresh-btn')?.addEventListener('click', () => controller.cargarCatalogo());
  doc.getElementById('catalog-retry-btn')?.addEventListener('click', () => controller.cargarCatalogo());
  doc.getElementById('catalog-search-input')?.addEventListener('input', (e) => controller.actualizarBusquedaCatalogo(e.target.value));
  appEl.querySelectorAll('[data-cat]').forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.cat === 'ALL') controller.seleccionarTodasCategoriasCatalogo();
    else controller.seleccionarCategoriaCatalogo(btn.dataset.cat === 'NONE' ? null : Number(btn.dataset.cat));
  }));
}

function viewDetail({ controller, doc, appEl }) {
  const cs = controller.catalog;
  const p = cs.selectedProduct;
  const back = `<a class="breadcrumb" href="${ROUTES.servicios.path}" data-route>${icon('back', { cls: 'icon-sm' })}Servicios</a>`;
  if (controller.esSimulacion) { appEl.innerHTML = `<section class="stack-lg">${back}<h1 id="detail-heading" tabindex="-1">Detalle del servicio</h1>${SIM_NOTICE(ENTORNOS.simulacion.swaggerUrl)}</section>`; return; }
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
          <div class="summary-row"><span>Tipo de referencia</span><span class="folio">${escapeHtml(p.tipoReferencia || 'No especificada')}</span></div>
        </div>
        <p class="help-text">${escapeHtml(p.legend || 'Sin indicaciones adicionales registradas para este producto.')}</p>
        ${renderBanner(controller.feedback)}
        <button type="button" id="detail-buy" class="btn btn-primary btn-lg btn-full" ${razon ? 'disabled aria-describedby="detail-buy-why"' : ''}>${p.activo ? 'Continuar a compra' : 'Producto no disponible'}</button>
        ${razon ? `<p class="help-text" id="detail-buy-why">${escapeHtml(razon)}</p>` : ''}
      </div>
    </section>`;
  doc.getElementById('detail-buy')?.addEventListener('click', () => controller.iniciarCompra(p));
}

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
          <div class="summary-box stack-sm"><span class="help-text">Idempotency-Key asignada</span><div class="folio">${escapeHtml(ps.idempotencyKey)}</div></div>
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
          <div class="receipt-head">${icon('check')}<h2>Pago aplicado</h2><p class="help-text">Estado CAPTURED: único que acredita una compra confirmada en el servidor.</p></div>
          <div class="amount" style="text-align:center">${escapeHtml(formatMxn(op.monto))}</div>
          <div class="summary-box">
            <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(p.producto)}</strong></div>
            <div class="summary-row"><span>Fecha (servidor)</span><span>${escapeHtml(formatServerTimestamp(op.serverTimestamp) || 'No incluida en la respuesta')}</span></div>
            <div class="summary-row"><span>UUID de operación</span><span class="folio">${escapeHtml(op.id)}</span></div>
          </div>
          <div class="actions-wrap no-print"><button type="button" id="purchase-copy-uuid-btn" class="btn btn-secondary">${icon('copy', { cls: 'icon-sm' })}Copiar UUID</button>
            <button type="button" id="purchase-print-btn" class="btn btn-secondary">Imprimir o guardar PDF</button></div>
        </div>`;
    } else if (ps.outcomeKind === 'pending' && op) {
      out = `${renderBanner({ tone: 'pending', title: `Operación pendiente (${op.estado})`, description: 'No acredita compra aplicada ni se reenvía automáticamente.' })}
        <div class="summary-box stack-sm"><div class="folio">${escapeHtml(op.id)}</div>${op.revisionManual ? `<p class="badge badge-pending">${icon('alert', { cls: 'icon-sm' })}Revisión manual requerida en servidor</p>` : ''}</div>
        <button type="button" id="purchase-poll-btn" class="btn btn-primary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Consultar estado actual</button>
        ${op.estado === 'UNKNOWN' && !op.revisionManual ? `<button type="button" id="purchase-reconcile-btn" class="btn btn-secondary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Conciliar UNKNOWN</button>` : ''}`;
    } else if (ps.outcomeKind === 'uncertain') {
      out = `${renderBanner(ps.error || { tone: 'network', title: 'Comunicación incierta', description: 'Se conservó la misma Idempotency-Key para evitar cargos duplicados.' })}
        <div class="summary-box stack-sm"><span class="help-text">Idempotency-Key conservada</span><div class="folio">${escapeHtml(ps.idempotencyKey)}</div></div>
        <button type="button" id="purchase-recover-btn" class="btn btn-primary btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Verificar con misma clave</button>`;
    } else {
      out = renderBanner(ps.error || { tone: 'rejected', title: 'Operación rechazada', description: 'Resultado final sin reintento automático.' });
    }
    appEl.innerHTML = `
      <section class="form-shell stack-lg" aria-labelledby="purchase-result-heading">
        <div class="card stack-md"><h1 id="purchase-result-heading" tabindex="-1">Resultado de la operación</h1>${out}
          <div class="actions-stack no-print"><a class="btn btn-secondary btn-full" href="${ROUTES.historial.path}" data-route>Ver historial</a>
          <a class="btn btn-secondary btn-full" href="${ROUTES.servicios.path}" data-route>Volver a servicios</a></div></div>
      </section>`;
    doc.getElementById('purchase-copy-uuid-btn')?.addEventListener('click', () => copy(op.id));
    doc.getElementById('purchase-print-btn')?.addEventListener('click', () => win.print());
    doc.getElementById('purchase-poll-btn')?.addEventListener('click', () => controller.consultarEstadoORecuperarCompra());
    doc.getElementById('purchase-reconcile-btn')?.addEventListener('click', () => controller.conciliarOperacionUnknown());
    doc.getElementById('purchase-recover-btn')?.addEventListener('click', () => controller.consultarEstadoORecuperarCompra());
    return;
  }

  const fixed = p.precio && p.precio > 0 ? Number(p.precio).toFixed(2) : '';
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
          <div class="field-group"><label class="field-label" for="purchase-mode">Tipo de destino</label>
            <select id="purchase-mode" name="destinoModo" class="input-control">
              <option value="telefono">Teléfono (10 dígitos)</option><option value="referencia">Referencia de servicio</option><option value="none">Sin destino</option></select></div>
          <div class="field-group"><label class="field-label" for="purchase-dest" id="purchase-dest-label">Teléfono</label>
            <input id="purchase-dest" name="destinoRaw" type="text" maxlength="100" inputmode="numeric" class="input-control" autocomplete="off" /></div>
          <div class="field-group"><label class="field-label" for="purchase-amount">Importe (MXN)</label>
            <input id="purchase-amount" name="montoRaw" type="text" inputmode="decimal" class="input-control" value="${escapeHtml(fixed)}" ${fixed ? 'readonly aria-describedby="purchase-amount-hint"' : ''} />
            ${fixed ? '<p class="field-hint" id="purchase-amount-hint">Importe fijo definido por el servicio.</p>' : ''}</div>
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${ps.isSubmitting || !controller.isOnline ? 'disabled' : ''}>Prevalidar y revisar importe</button>
        </form>
      </div>
    </section>`;
  const mode = doc.getElementById('purchase-mode');
  const dest = doc.getElementById('purchase-dest');
  const label = doc.getElementById('purchase-dest-label');
  const applyMode = () => {
    const m = mode.value;
    label.textContent = m === 'telefono' ? 'Teléfono' : m === 'referencia' ? 'Referencia de servicio' : 'Destino';
    dest.disabled = m === 'none';
    dest.setAttribute('inputmode', m === 'telefono' ? 'numeric' : 'text');
    if (m === 'none') dest.value = '';
  };
  mode?.addEventListener('change', applyMode);
  applyMode();
  doc.getElementById('purchase-account')?.addEventListener('change', (e) => controller.seleccionarCuentaCompra(e.target.value));
  doc.getElementById('purchase-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    controller.prevalidarYRevisar({ montoRaw: fd.get('montoRaw'), destinoModo: fd.get('destinoModo'), destinoRaw: fd.get('destinoRaw') });
  });
}

/* ───────────── Historial y comprobante ───────────── */
function viewHistory({ controller, doc, appEl }) {
  const hs = controller.history;
  let body;
  if (controller.esSimulacion) body = SIM_NOTICE(ENTORNOS.simulacion.swaggerUrl);
  else if (hs.isLoading && !hs.hasLoaded) body = renderLoading('Cargando historial…');
  else if (hs.error) body = `<div class="stack-md">${renderBanner(hs.error)}<button type="button" id="history-retry-btn" class="btn btn-primary">Reintentar</button></div>`;
  else if (hs.items.length === 0) body = renderEmpty({ titulo: 'Sin compras confirmadas', descripcion: 'Aquí aparecen únicamente tus pagos confirmados (CAPTURED).', iconName: 'history', accion: '<button type="button" id="history-retry-btn" class="btn btn-secondary">Consultar nuevamente</button>' });
  else {
    body = `<div class="grid-cards">${hs.items.map((item) => `
      <a class="card service-card" href="${pathFor('comprobante', { id: item.id })}" data-route>
        <div class="actions-wrap actions-between"><span class="badge badge-success">${icon('check', { cls: 'icon-sm' })}Capturada</span><span class="help-text">${escapeHtml(formatServerTimestamp(item.capturadoEn || item.creadoEn) || 'Sin fecha')}</span></div>
        <h2>${escapeHtml(item.producto || `Producto #${item.idProducto}`)}</h2>
        <p class="help-text">${escapeHtml(item.servicio || `Servicio #${item.idServicio}`)}</p>
        <div class="amount" style="font-size:22px;line-height:30px">${escapeHtml(formatMxn(item.monto))}</div>
        <span class="help-text">Ver comprobante</span>
      </a>`).join('')}</div>
      <div class="card actions-wrap actions-between"><button type="button" id="history-prev-btn" class="btn btn-secondary" ${hs.page <= 0 ? 'disabled' : ''}>Anterior</button>
        <strong>Página ${hs.page + 1} de ${Math.max(hs.totalPaginas, 1)}</strong>
        <button type="button" id="history-next-btn" class="btn btn-secondary" ${hs.page + 1 >= hs.totalPaginas ? 'disabled' : ''}>Siguiente</button></div>`;
  }
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="history-heading">
      <div class="section-title"><div><h1 id="history-heading" tabindex="-1">Historial</h1><p class="help-text">Solo pagos confirmados (CAPTURED) · Total: ${escapeHtml(hs.totalElementos)}</p></div>
        <button type="button" id="history-refresh-btn" class="btn btn-secondary" ${hs.isLoading || !controller.isOnline || controller.esSimulacion ? 'disabled' : ''}>${icon('sync', { cls: 'icon-sm' })}Actualizar</button></div>
      ${controller.feedback && !controller.esSimulacion ? renderBanner(controller.feedback) : ''}
      ${body}
    </section>`;
  doc.getElementById('history-refresh-btn')?.addEventListener('click', () => controller.cargarHistorial(hs.page));
  doc.getElementById('history-retry-btn')?.addEventListener('click', () => controller.cargarHistorial(0));
  doc.getElementById('history-prev-btn')?.addEventListener('click', () => controller.cargarHistorial(hs.page - 1));
  doc.getElementById('history-next-btn')?.addEventListener('click', () => controller.cargarHistorial(hs.page + 1));
}

function viewReceipt({ controller, doc, win, appEl }) {
  const hs = controller.history;
  const d = hs.selectedDetail;
  const back = `<a class="breadcrumb no-print" href="${ROUTES.historial.path}" data-route>${icon('back', { cls: 'icon-sm' })}Historial</a>`;
  if (controller.esSimulacion) { appEl.innerHTML = `<section class="stack-lg">${back}<h1 id="receipt-heading" tabindex="-1">Comprobante</h1>${SIM_NOTICE(ENTORNOS.simulacion.swaggerUrl)}</section>`; return; }
  if (!d) {
    const inner = hs.detailError ? renderBanner(hs.detailError) : hs.isLoadingDetail || hs.detailId ? renderLoading('Cargando comprobante…') : renderEmpty({ titulo: 'Comprobante no encontrado', descripcion: 'No existe una operación capturada con ese identificador.', iconName: 'receipt' });
    appEl.innerHTML = `<section class="stack-lg">${back}<h1 id="receipt-heading" tabindex="-1">Comprobante</h1>${inner}</section>`;
    return;
  }
  const folio = d.folioExternoDisponible;
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="receipt-heading">
      ${back}
      <div class="receipt stack-md">
        <div class="receipt-head">${icon('check')}<h1 id="receipt-heading" tabindex="-1">Comprobante de pago</h1><p class="help-text">Operación confirmada (CAPTURED)</p></div>
        <div class="amount" style="text-align:center">${escapeHtml(formatMxn(d.monto))}</div>
        ${hs.detailError ? renderBanner(hs.detailError) : ''}
        <div class="summary-box">
          <div class="summary-row"><span>Servicio</span><strong>${escapeHtml(d.producto || `Producto #${d.idProducto}`)}</strong></div>
          <div class="summary-row"><span>Fecha de captura</span><span>${escapeHtml(formatServerTimestamp(d.capturadoEn || d.creadoEn) || 'No disponible')}</span></div>
          <div class="summary-row"><span>UUID de operación</span><span class="folio">${escapeHtml(d.id)}</span></div>
          <div class="summary-row"><span>Referencia UPC interna</span><span class="folio">${escapeHtml(d.referenciaInternaUpc)}</span></div>
          <div class="summary-row"><span>Folio del proveedor (id_tx)</span><span class="folio">${escapeHtml(folio || 'Sin folio externo reportado')}</span></div>
        </div>
        <div class="actions-wrap no-print">
          <button type="button" id="copy-hist-uuid" class="btn btn-secondary">${icon('copy', { cls: 'icon-sm' })}Copiar UUID</button>
          <button type="button" id="copy-hist-upc" class="btn btn-secondary">${icon('copy', { cls: 'icon-sm' })}Copiar UPC</button>
          <button type="button" id="print-receipt" class="btn btn-secondary">Imprimir o guardar PDF</button>
        </div>
      </div>
    </section>`;
  const copy = async (t) => { try { await win.navigator.clipboard.writeText(t); } catch { /* sin foco */ } };
  doc.getElementById('copy-hist-uuid')?.addEventListener('click', () => copy(d.id));
  doc.getElementById('copy-hist-upc')?.addEventListener('click', () => copy(d.referenciaInternaUpc));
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
  const ent = controller.entorno;
  appEl.innerHTML = `
    <section class="stack-lg" aria-labelledby="profile-heading">
      <div class="section-title"><div><h1 id="profile-heading" tabindex="-1">Perfil</h1><p class="help-text">Sesión única activa en GPago Web · token solo en memoria</p></div>
        <button type="button" id="refresh-session-btn" class="btn btn-secondary" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>${icon('shield', { cls: 'icon-sm' })}Verificar sesión</button></div>
      ${renderBanner(controller.feedback)}
      <div class="grid-cards">
        <article class="card stack-sm"><h2>Datos de la cuenta</h2>
          <p><strong>${escapeHtml(nombre || controller.perfil?.correo)}</strong></p>
          <p class="help-text">${escapeHtml(controller.perfil?.correo)}</p>
          <div class="actions-wrap"><span class="badge badge-neutral">Rol: ${escapeHtml(controller.perfil?.rol)}</span>
            <span class="badge badge-success">${icon('check', { cls: 'icon-sm' })}Estatus: ${escapeHtml(controller.cliente?.estatus || 'ACTIVO')}</span></div></article>
        <article class="card stack-sm"><h2>Entorno</h2>
          <p><span class="env-pill env-pill-${escapeHtml(ent === 'simulacion' ? 'simulacion' : ent === 'local' ? 'local' : 'principal')}">${escapeHtml(etiquetaEntorno(ent))}</span></p>
          <p class="help-text">${escapeHtml(ent === 'simulacion' ? ENTORNOS.simulacion.descripcion : ent === 'principal' ? ENTORNOS.principal.descripcion : 'Servidor local de desarrollo.')}</p>
          <p class="help-text">Para cambiar de entorno cierra sesión y elígelo en el inicio.</p></article>
        <article class="card stack-md" style="grid-column: 1 / -1"><div class="section-title"><h2>Cuentas propias</h2>
          <button type="button" id="toggle-accounts" class="btn btn-text" aria-pressed="${state.showAccounts ? 'true' : 'false'}">${state.showAccounts ? 'Ocultar números' : 'Mostrar números'}</button></div>${cuentas}</article>
      </div>
      <button type="button" id="profile-logout" class="btn btn-secondary btn-full no-print" style="max-width:480px">${icon('logout', { cls: 'icon-sm' })}Cerrar sesión</button>
    </section>`;
  doc.getElementById('refresh-session-btn')?.addEventListener('click', () => controller.refrescarPerfilYSesion());
  doc.getElementById('profile-logout')?.addEventListener('click', () => controller.cerrarSesion());
  doc.getElementById('toggle-accounts')?.addEventListener('click', () => { state.showAccounts = !state.showAccounts; viewProfile({ controller, doc, appEl, state }); doc.getElementById('toggle-accounts')?.focus(); });
}

function viewNotFound({ appEl, controller }) {
  appEl.innerHTML = `<section class="form-shell">${renderEmpty({ titulo: 'Página no encontrada', descripcion: 'La dirección no corresponde a ninguna pantalla de GPago.', iconName: 'search', accion: `<a class="btn btn-primary" href="${controller.stage === 'home' ? ROUTES.inicio.path : ROUTES.login.path}" data-route>Ir al inicio</a>` })}</section>`;
}

/* ───────────── Montaje, rutas, PWA ───────────── */
export function mountGpagoWebApp(doc = globalThis.document, win = globalThis.window) {
  if (!doc || !win) return null;
  const appEl = doc.getElementById('gpago-app');
  if (!appEl) return null;
  const $ = (id) => doc.getElementById(id);
  const navEl = $('main-nav');
  const navList = $('nav-list');
  const frameEl = $('app-frame');
  const logoutBtn = $('header-logout-btn');
  const installBtn = $('pwa-install-btn');
  const offlineBanner = $('offline-banner');
  const envPill = $('env-pill');
  const envBanner = $('env-banner');
  const updateToast = $('update-toast');

  const inicial = resolverBaseUrlInicial({ search: win.location.search, hostname: win.location.hostname });
  let controller;
  try {
    controller = new GpagoWebController({ apiClient: new GpagoWebApiClient({ baseUrl: inicial.baseUrl }), sessionStore: new WebSecureSessionStore(win), isOnline: win.navigator?.onLine !== false });
  } catch {
    controller = new GpagoWebController({ apiClient: new GpagoWebApiClient({ baseUrl: DEFAULT_PUBLIC_API_BASE_URL }), sessionStore: new WebSecureSessionStore(win), isOnline: win.navigator?.onLine !== false });
  }
  if (inicial.ignorada) {
    controller.feedback = { tone: 'pending', title: 'Parámetro ignorado', description: 'Se ignoró el parámetro apiBase: solo se acepta en desarrollo local (loopback).' };
  }

  const state = { loginEmail: '', balanceHidden: false, showAccounts: false, confirmarSalida: false };
  const ctx = () => ({ stage: controller.stage, tieneDesafio: Boolean(controller.desafio), tieneConflicto: Boolean(controller.conflicto) });
  let replaceNext = true;
  let lastRouteKey = null;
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
        <p>Al actualizar se recarga la página y se cerrará tu sesión (el token vive solo en memoria).</p>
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
      doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => { /* sin Service Worker: la app sigue funcionando por HTTPS */ });
  }

  win.addEventListener('online', () => controller.setOnline(true));
  win.addEventListener('offline', () => controller.setOnline(false));
  logoutBtn?.addEventListener('click', () => controller.cerrarSesion());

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
    navList.innerHTML = NAV_ITEMS.map((n) => `<li><a class="nav-link" href="${n.path}" data-route ${n.tab === activeTab ? 'aria-current="page"' : ''}>${icon(n.icono)}<span>${n.etiqueta}</span></a></li>`).join('');
  }

  function renderEnv() {
    const ent = controller.entorno;
    if (envPill) {
      envPill.className = `env-pill env-pill-${ent === 'simulacion' ? 'simulacion' : ent === 'local' ? 'local' : 'principal'}`;
      envPill.innerHTML = `${icon(ent === 'simulacion' ? 'flask' : 'shield', { cls: 'icon-sm' })}<span>Entorno: ${escapeHtml(etiquetaEntorno(ent))}</span>`;
    }
    if (envBanner) {
      const show = ent === 'simulacion';
      envBanner.classList.toggle('hidden', !show);
      envBanner.innerHTML = show ? `<div class="status-banner status-simulacion" role="status"><div class="status-header"><span class="status-icon">${icon('flask')}</span><h2>Simulación: dinero ficticio</h2></div><p>No se usa el catálogo ni los pagos reales. Los pagos ficticios se prueban en <a href="${escapeHtml(ENTORNOS.simulacion.swaggerUrl)}" target="_blank" rel="noopener noreferrer">Swagger de simulación</a>.</p></div>` : '';
    }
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
    const c = { controller, doc, win, appEl, state, rerender };
    switch (route.name) {
      case 'login': viewLogin(c); break;
      case 'registro': viewRegistro(c); break;
      case 'otp': viewOtp(c); break;
      case 'conflicto': viewConflict(c); break;
      case 'inicio': viewHome(c); break;
      case 'servicios': viewCatalog(c); break;
      case 'detalle': viewDetail(c); break;
      case 'pagar': viewPurchase(c); break;
      case 'historial': viewHistory(c); break;
      case 'comprobante': viewReceipt(c); break;
      case 'perfil': viewProfile(c); break;
      default: viewNotFound(c);
    }
    syncUrl();
    doc.title = `${ROUTES[route.name]?.titulo || 'GPago'} · GPago`;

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

  controller.subscribe(render);
  // Ruta inicial: el guardián decide con el estado actual (sin sesión → login/registro).
  const first = resolverRuta(parseRoute(win.location.pathname), ctx());
  if (first.name === 'registro') controller.irARegistro();
  render();
  return controller;
}
