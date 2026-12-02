/**
 * Vistas del panel "Gestión" (administración de clientes y usuarios, Unidad II Tarea 3).
 * Solo EJECUTIVO ve esta pestaña, y únicamente como atajo de navegación: ocultarla no
 * autoriza nada por sí misma, el backend revalida rol + permiso específico en cada petición
 * (edición de clientes, historial ajeno, fondeo de demostración o gestión de roles).
 */
import { formatMxn, formatServerTimestamp } from './api-client.mjs';
import { aplicarFiltroInput } from './registro.mjs';
import { bindPagination, escapeHtml, icon, renderBanner, renderEmpty, renderLoading, renderPagination } from './ui.mjs';
import { fieldHtml, viewRegistro } from './views-auth.mjs';

const ESTADO_UI_GESTION = {
  CAPTURED: { etiqueta: 'Pagada', badge: 'badge-success', icono: 'check' },
  FAILED: { etiqueta: 'Rechazada', badge: 'badge-rejected', icono: 'alert' },
  UNKNOWN: { etiqueta: 'Pendiente de confirmación', badge: 'badge-pending', icono: 'clock' },
  RESERVED: { etiqueta: 'En proceso', badge: 'badge-pending', icono: 'clock' },
  PROCESSING: { etiqueta: 'En proceso', badge: 'badge-pending', icono: 'clock' },
};
const estadoUiGestion = (estado) =>
  ESTADO_UI_GESTION[String(estado || '').toUpperCase()] || { etiqueta: 'Estado no reconocido', badge: 'badge-neutral', icono: 'alert' };

function nombreCompleto(c) {
  return [c.nombre, c.segundoNombre, c.apellidoPaterno, c.apellidoMaterno].filter(Boolean).join(' ');
}

function checkboxField({ id, label, checked, disabled = false }) {
  return `
    <label class="field-group checkbox-field" for="${id}">
      <input type="checkbox" id="${id}" class="checkbox-control" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
      <span>${escapeHtml(label)}</span>
    </label>
  `;
}


function acordeon({ clave, abierto, titulo, iconName, resumen = '', contenido }) {
  return `
    <details class="gestion-acc card" data-acc="${clave}" ${abierto ? 'open' : ''}>
      <summary>
        <span class="icon-badge">${icon(iconName)}</span>
        <span class="gestion-acc-titulo"><strong>${escapeHtml(titulo)}</strong>${resumen ? `<span class="help-text">${escapeHtml(resumen)}</span>` : ''}</span>
      </summary>
      <div class="gestion-acc-cuerpo stack-sm">${contenido}</div>
    </details>
  `;
}

function accClientes(controller) {
  const g = controller.gestion;
  const f = g.clientesFiltro;
  const lista = g.clientesBusquedaHecha
    ? (g.clientesResultados.length === 0
      ? renderEmpty({ titulo: 'Sin resultados', descripcion: 'Ningún cliente coincide con esos datos.', iconName: 'search' })
      : `<ul class="list-plain stack-xs" role="list">
          ${g.clientesResultados.map((c) => `
            <li class="card-row">
              <button type="button" class="btn-row" data-cliente-id="${c.clienteId}">
                <span class="icon-badge">${icon('person')}</span>
                <span class="stack-xs"><strong>${escapeHtml(nombreCompleto(c))}</strong>
                  <span class="help-text">${escapeHtml(c.correo || '')} · ${escapeHtml(String(c.estatus || ''))}</span></span>
                ${icon('chevron')}
              </button>
            </li>`).join('')}
        </ul>${paginacion('clientes', g.clientesPage, g.clientesTotalPaginas)}`)
    : '<p class="help-text">Escribe al menos un dato y pulsa Buscar para ver coincidencias.</p>';
  return acordeon({
    clave: 'clientes', abierto: g.acordeones.clientes, titulo: 'Buscar clientes', iconName: 'person',
    resumen: g.clientesBusquedaHecha ? `${g.clientesResultados.length} en esta página` : 'Por nombre, correo o CURP',
    contenido: `
      <form id="gestion-clientes-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-cli-nombre', label: 'Nombre', value: f.nombre, maxlength: 50 })}
        ${fieldHtml({ id: 'gestion-cli-correo', label: 'Correo electrónico', type: 'email', value: f.correo, maxlength: 100, inputmode: 'email' })}
        ${fieldHtml({ id: 'gestion-cli-curp', label: 'CURP', value: f.curp, maxlength: 18 })}
        <button type="submit" class="btn btn-primary" ${g.isLoadingClientes ? 'disabled' : ''}>${icon('search', { cls: 'icon-sm' })} Buscar</button>
      </form>
      ${g.isLoadingClientes ? renderLoading('Buscando clientes…') : ''}
      ${lista}`,
  });
}

function accUsuarios(controller) {
  const g = controller.gestion;
  return acordeon({
    clave: 'usuarios', abierto: g.acordeones.usuarios, titulo: 'Filtrar usuarios', iconName: 'shield',
    resumen: 'Por correo; el resultado aparece en la tabla',
    contenido: `
      <form id="gestion-usuarios-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-usr-correo', label: 'Correo electrónico', type: 'email', value: g.usuariosFiltro.correo, maxlength: 100, inputmode: 'email' })}
        <button type="submit" class="btn btn-primary" ${g.isLoadingUsuarios ? 'disabled' : ''}>${icon('search', { cls: 'icon-sm' })} Filtrar tabla</button>
      </form>`,
  });
}

function accCuentas(controller) {
  const c = controller.gestion.cuentas;
  return acordeon({
    clave: 'cuentas', abierto: controller.gestion.acordeones.cuentas, titulo: 'Consultar cuentas', iconName: 'bank',
    resumen: c.items.length ? `${c.items.length} en esta página` : 'Por ID de cliente',
    contenido: `
      <form id="gestion-cuentas-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-cuenta-cliente', label: 'ID del cliente', value: c.clienteId, inputmode: 'numeric', maxlength: 15, hint: 'Opcional. Déjalo vacío para listar las cuentas autorizadas.' })}
        <button type="submit" class="btn btn-primary" ${c.busy ? 'disabled' : ''}>${icon('search', { cls: 'icon-sm' })} Buscar</button>
      </form>
      ${c.busy ? renderLoading('Consultando cuentas…') : ''}${c.error ? renderBanner(c.error) : ''}
      ${c.items.length ? `<ul class="list-plain stack-xs" role="list">${c.items.map((a) => `
        <li class="card-row"><span class="stack-xs"><strong>Cuenta #${escapeHtml(a.cuentaId)}</strong>
        <span class="help-text">Cliente #${escapeHtml(a.clienteId)} · ${escapeHtml(a.estatus)} · ${escapeHtml(formatMxn(a.saldo))}</span></span></li>`).join('')}</ul>
        ${paginacion('cuentas', c.page, c.totalPaginas)}` : ''}`,
  });
}

function permisosResumen(u) {
  const n = ['permisoEdicionClientes', 'permisoConsultaClientes', 'permisoHistorialAjeno', 'permisoFondeoDemo', 'permisoRestablecimiento', 'permisoGestionRoles']
    .filter((k) => u[k]).length;
  return u.rol === 'EJECUTIVO' ? `${n} de 6` : '—';
}

function tablaUsuarios(controller) {
  const g = controller.gestion;
  const p = g.permisosPropios;
  const ocupado = g.isCambiandoEstado || g.isSubmittingRestablecimiento;
  const filas = g.usuariosResultados.map((u) => {
    const propio = p && u.usuarioId === p.usuarioId;
    const nombre = escapeHtml(u.correo);
    const puedeEstado = p?.permisoEdicionClientes && !propio && u.clienteId != null && !ocupado;
    return `
      <tr>
        <td data-label="Usuario"><strong>${nombre}</strong>${propio ? ' <span class="badge badge-neutral">Tú</span>' : ''}</td>
        <td data-label="Rol">${escapeHtml(u.rol)}</td>
        <td data-label="Estado"><span class="badge ${u.activo ? 'badge-success' : 'badge-neutral'}">${icon(u.activo ? 'check' : 'close', { cls: 'icon-sm' })}${u.activo ? 'Activo' : 'Inactivo'}</span></td>
        <td data-label="Permisos">${permisosResumen(u)}</td>
        <td data-label="Acciones">
          <div class="gestion-acciones">
            <div class="gestion-acciones-fila">
              ${u.clienteId != null ? `<button type="button" class="btn btn-secondary btn-sm" data-act="cliente" data-uid="${u.usuarioId}" data-cid="${u.clienteId}" aria-label="Ver cliente de ${nombre}">Ver</button>` : ''}
              <button type="button" class="btn btn-secondary btn-sm" data-act="permisos" data-uid="${u.usuarioId}" aria-label="Editar rol y permisos de ${nombre}">Editar</button>
            </div>
            <div class="gestion-acciones-fila">
              <button type="button" class="btn btn-secondary btn-sm" data-act="reset" data-uid="${u.usuarioId}" ${!p?.permisoRestablecimiento || ocupado ? 'disabled' : ''} aria-label="Restablecer contraseña de ${nombre}">Restablecer</button>
              ${u.activo
                ? `<button type="button" class="btn btn-secondary btn-sm" data-act="baja" data-cid="${u.clienteId}" data-uid="${u.usuarioId}" ${puedeEstado ? '' : 'disabled'} aria-label="Desactivar a ${nombre}">Desactivar</button>`
                : `<button type="button" class="btn btn-primary btn-sm" data-act="alta" data-cid="${u.clienteId}" data-uid="${u.usuarioId}" ${puedeEstado ? '' : 'disabled'} aria-label="Reactivar a ${nombre}">Reactivar</button>`}
            </div>
          </div>
        </td>
      </tr>`;
  }).join('');
  return `
    <section class="card stack-md gestion-tabla" aria-labelledby="gestion-tabla-h">
      <div class="gestion-tabla-cabecera">
        <div><h2 id="gestion-tabla-h">Usuarios</h2>
          <p class="help-text">Edita roles y permisos, restablece contraseñas o da de baja (baja lógica) desde aquí. El servidor valida cada acción.</p></div>
        <div class="actions-wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="gestion-recargar-usuarios" ${g.isLoadingUsuarios ? 'disabled' : ''}>Actualizar</button>
          <button type="button" class="btn btn-primary btn-sm" id="gestion-alta-cliente">${icon('person', { cls: 'icon-sm' })} Nuevo cliente</button>
        </div>
      </div>
      ${g.mensaje ? renderBanner(g.mensaje) : ''}${g.error ? renderBanner(g.error) : ''}
      ${g.isLoadingUsuarios ? renderLoading('Cargando usuarios…') : ''}
      ${!g.isLoadingUsuarios && g.usuariosBusquedaHecha && g.usuariosResultados.length === 0
        ? renderEmpty({ titulo: 'Sin usuarios', descripcion: 'Ningún usuario coincide con el filtro.', iconName: 'search' }) : ''}
      ${g.usuariosResultados.length ? `
      <div class="table-wrap" tabindex="0" role="region" aria-label="Tabla de usuarios">
        <table class="gestion-table">
          <caption class="sr-only">Usuarios registrados con sus acciones</caption>
          <thead><tr><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Permisos</th><th scope="col">Acciones</th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
      ${paginacion('usuarios', g.usuariosPage, g.usuariosTotalPaginas)}` : ''}
    </section>`;
}

function stepTablero(controller) {
  const p = controller.gestion.permisosPropios;
  const permisos = p
    ? [['permisoEdicionClientes', 'Edición'], ['permisoHistorialAjeno', 'Historial ajeno'], ['permisoFondeoDemo', 'Fondeo'], ['permisoRestablecimiento', 'Restablecer'], ['permisoGestionRoles', 'Roles']]
      .map(([k, t]) => `<span class="badge ${p[k] ? 'badge-success' : 'badge-neutral'}">${icon(p[k] ? 'check' : 'close', { cls: 'icon-sm' })}${t}</span>`).join('')
    : '';
  return `
    <div class="gestion-grid">
      <aside class="gestion-lateral stack-md" aria-label="Búsquedas">
        ${controller.gestion.isLoadingPermisos ? renderLoading('Cargando tus permisos…') : ''}
        ${p ? `<div class="gestion-permisos" role="group" aria-label="Tus permisos administrativos">${permisos}</div>` : ''}
        ${accClientes(controller)}
        ${accUsuarios(controller)}
        ${accCuentas(controller)}
      </aside>
      <div class="gestion-principal">${tablaUsuarios(controller)}</div>
    </div>`;
}

function stepDetalleCliente({ controller }) {
  const g = controller.gestion;
  const d = g.clienteSeleccionado;
  const c = d.cliente;
  const activo = String(c.estatus || '').toUpperCase() === 'ACTIVO';
  const h = g.historial;
  return `
    <section class="card stack-lg gestion-detalle-card" aria-labelledby="gestion-detalle-cliente-h">
      <div class="gestion-detalle-seccion stack-md">
        <button type="button" class="btn btn-text" id="gestion-volver-clientes">${icon('back', { cls: 'icon-sm' })} Volver al tablero</button>
        <h2 id="gestion-detalle-cliente-h">${escapeHtml(nombreCompleto(c))}</h2>
        ${g.mensaje ? renderBanner(g.mensaje) : ''}
        ${g.error ? renderBanner(g.error) : ''}
        <dl class="summary-list">
          <div><dt>Correo</dt><dd>${escapeHtml(c.correo || '—')}</dd></div>
          <div><dt>CURP</dt><dd>${escapeHtml(c.curp || '—')}</dd></div>
          <div><dt>RFC</dt><dd>${escapeHtml(c.rfc || '—')}</dd></div>
          <div><dt>Estatus</dt><dd><span class="badge ${activo ? 'badge-success' : 'badge-neutral'}">${icon(activo ? 'check' : 'close', { cls: 'icon-sm' })}${escapeHtml(c.estatus || '')}</span></dd></div>
        </dl>
        <div class="actions-wrap">
          ${g.permisosPropios?.permisoEdicionClientes ? '<button type="button" class="btn btn-primary" id="gestion-editar-cliente">Editar datos</button>' : ''}
          ${activo
            ? `<button type="button" class="btn btn-secondary" id="gestion-desactivar-cliente">${icon('close', { cls: 'icon-sm' })} Desactivar</button>`
            : `<button type="button" class="btn btn-primary" id="gestion-reactivar-cliente">${icon('check', { cls: 'icon-sm' })} Reactivar</button>`}
        </div>
      </div>

      <div class="gestion-detalle-seccion stack-md">
        <h3>Cuentas</h3>
        ${d.cuentas && d.cuentas.length > 0
          ? `<ul class="list-plain stack-sm" role="list">
              ${d.cuentas.map((cu) => {
                const cuentaActiva = String(cu.estatus || '').toUpperCase() === 'ACTIVA';
                return `
                <li class="card-row gestion-cuenta-row">
                  <span class="icon-badge">${icon('bank')}</span>
                  <div class="gestion-cuenta-datos">
                    <strong class="gestion-cuenta-nombre">Cuenta ${escapeHtml(String(cu.cuentaId))}</strong>
                    <span class="gestion-cuenta-saldo">Saldo: ${escapeHtml(formatMxn(cu.saldo))}</span>
                    <span class="badge ${cuentaActiva ? 'badge-success' : 'badge-neutral'}">${escapeHtml(cu.estatus || '')}</span>
                  </div>
                </li>`;
              }).join('')}
            </ul>`
          : renderEmpty({ titulo: 'Sin cuentas', descripcion: 'Este cliente no tiene cuentas registradas.', iconName: 'info' })}
      </div>

      <div class="gestion-detalle-seccion stack-md">
        <h3>Historial de pagos</h3>
        <p class="help-text">Requiere el permiso específico de historial ajeno; cada consulta queda registrada en auditoría.</p>
        <div>
          <button type="button" class="btn btn-secondary" id="gestion-ver-historial" ${h.isLoading ? 'disabled' : ''}>${icon('history', { cls: 'icon-sm' })} Consultar historial completo</button>
        </div>
        ${h.isLoading ? renderLoading('Consultando historial…') : ''}
        ${h.error ? renderBanner(h.error) : ''}
        ${h.hasLoaded
          ? (h.items.length === 0
            ? renderEmpty({ titulo: 'Sin operaciones', descripcion: 'Este cliente no tiene pagos confirmados como CAPTURED ni otras operaciones registradas.', iconName: 'history' })
            : `<ul class="list-plain stack-sm" role="list">
                ${h.items.map((item) => {
                  const ui = estadoUiGestion(item.estado);
                  const fecha = formatServerTimestamp(item.estado === 'CAPTURED' ? (item.capturadoEn || item.creadoEn) : item.creadoEn) || 'Sin fecha';
                  return `
                  <li class="card-row">
                    <span class="stack-xs">
                      <span class="badge ${ui.badge}">${icon(ui.icono, { cls: 'icon-sm' })}${escapeHtml(ui.etiqueta)}</span>
                      <span class="help-text">${escapeHtml(item.producto || `Producto #${item.idProducto}`)} · ${escapeHtml(formatMxn(item.monto))} · ${escapeHtml(fecha)}</span>
                    </span>
                  </li>`;
                }).join('')}
              </ul>
              ${renderPagination({ page: h.page, totalPages: h.totalPaginas, busy: h.isLoading, idPrefix: 'gestion-historial', label: 'Paginación del historial del cliente' })}`)
          : ''}
      </div>

      <div class="gestion-detalle-seccion stack-md">
        <h3>Revertir un abono de demostración</h3>
        <form id="gestion-reversion-form" class="stack-sm" novalidate>
          ${fieldHtml({ id: 'gestion-reversion-folio', label: 'Folio del abono', value: g.reversionFolio, required: true })}
          ${fieldHtml({ id: 'gestion-reversion-motivo', label: 'Motivo de la reversión', value: g.reversionMotivo, maxlength: 140, required: true })}
          <button type="submit" class="btn btn-secondary" ${g.isSubmittingReversion ? 'disabled aria-busy="true"' : ''}>${g.isSubmittingReversion ? 'Revirtiendo…' : 'Revertir abono'}</button>
        </form>
      </div>
    </section>
  `;
}

const ROLES = ['CLIENTE', 'EJECUTIVO'];

function stepDetalleUsuario({ controller }) {
  const g = controller.gestion;
  const u = g.usuarioSeleccionado;
  const fp = g.formPermisos;
  const puedeEditar = g.permisosPropios?.permisoGestionRoles && u.usuarioId !== g.permisosPropios?.usuarioId && !g.isSubmittingPermisos;
  return `
    <section class="card stack-lg gestion-detalle-card" aria-labelledby="gestion-detalle-usuario-h">
      <div class="gestion-detalle-seccion stack-md">
        <button type="button" class="btn btn-text" id="gestion-volver-usuarios">${icon('back', { cls: 'icon-sm' })} Volver al tablero</button>
        <h2 id="gestion-detalle-usuario-h">${escapeHtml(u.correo)}</h2>
        ${g.mensaje ? renderBanner(g.mensaje) : ''}
        ${g.error ? renderBanner(g.error) : ''}
      </div>

      <div class="gestion-detalle-seccion stack-md">
        <form id="gestion-permisos-form" class="stack-sm" novalidate>
        <div class="field-group">
          <label class="field-label" for="gestion-rol">Rol</label>
          <select id="gestion-rol" class="input-control" ${puedeEditar ? '' : 'disabled'}>
            ${ROLES.map((r) => `<option value="${r}" ${fp.rol === r ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('')}
          </select>
        </div>
        <p class="help-text">Permisos administrativos (independientes del rol; el servidor rechaza la autopromoción y no permite dejar el sistema sin ningún gestor de roles).</p>
        ${checkboxField({ id: 'gestion-perm-edicion', label: 'Edición de clientes', checked: fp.permisoEdicionClientes, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        ${checkboxField({ id: 'gestion-perm-consulta', label: 'Consulta de clientes, cuentas y usuarios', checked: fp.permisoConsultaClientes, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        ${checkboxField({ id: 'gestion-perm-historial', label: 'Historial ajeno', checked: fp.permisoHistorialAjeno, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        ${checkboxField({ id: 'gestion-perm-fondeo', label: 'Fondeo de demostración', checked: fp.permisoFondeoDemo, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        ${checkboxField({ id: 'gestion-perm-restablecimiento', label: 'Restablecimiento de contraseña', checked: fp.permisoRestablecimiento, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        ${checkboxField({ id: 'gestion-perm-roles', label: 'Gestión de roles y permisos', checked: fp.permisoGestionRoles, disabled: !puedeEditar || fp.rol !== 'EJECUTIVO' })}
        <button type="submit" class="btn btn-primary" ${!puedeEditar ? 'disabled' : ''}>${g.isSubmittingPermisos ? 'Guardando…' : 'Guardar rol y permisos'}</button>
        </form>
      </div>

      <div class="gestion-detalle-seccion stack-md">
        <h3>Restablecer contraseña</h3>
        <p class="help-text">Se enviará un correo al titular con instrucciones para elegir una contraseña nueva. Nunca verás el código ni la contraseña.</p>
        <div>
          <button type="button" class="btn btn-secondary" id="gestion-iniciar-restablecimiento" ${g.isSubmittingRestablecimiento || !g.permisosPropios?.permisoRestablecimiento ? 'disabled' : ''}>${g.isSubmittingRestablecimiento ? 'Enviando…' : 'Enviar restablecimiento'}</button>
        </div>
      </div>
    </section>
  `;
}

export function viewGestion({ controller, doc, state, rerender }) {
  const appEl = doc.getElementById('gpago-app');
  const stage = controller.gestion.stage;
  if (stage === 'editor') return viewRegistro({doc, appEl, state, rerender,
    controller: { registro: controller.gestion.editor, isOnline: controller.isOnline,
      finalizarRegistro: () => controller.cerrarEditorGestion(), salirDeRegistro: () => controller.cerrarEditorGestion() } });
  const detalle = stage === 'detalle-cliente' || stage === 'detalle-usuario';
  const body = stage === 'detalle-cliente' ? stepDetalleCliente({ controller })
    : stage === 'detalle-usuario' ? stepDetalleUsuario({ controller })
    : stepTablero(controller);

  appEl.innerHTML = `
    <section class="${detalle ? 'gestion-shell gestion-detalle-shell' : 'gestion-shell'} stack-lg">
      <h1 tabindex="-1">Gestión</h1>
      ${body}
    </section>
  `;
  for (const tipo of ['clientes', 'usuarios']) {
    const buscar = tipo === 'clientes' ? p => controller.buscarClientesGestion(p) : p => controller.buscarUsuariosGestion(p);
    bindPagination(doc, `gestion-${tipo}`, { page: controller.gestion[`${tipo}Page`], totalPages: controller.gestion[`${tipo}TotalPaginas`], onPage: buscar });
  }

  if (!detalle) {
    for (const [id, campo] of [['gestion-cli-nombre', 'nombreFiltro'], ['gestion-cli-correo', 'correo'], ['gestion-cli-curp', 'curp'], ['gestion-usr-correo', 'correo'], ['gestion-cuenta-cliente', 'idCliente']]) {
      doc.getElementById(id)?.addEventListener('input', (e) => aplicarFiltroInput(e.target, campo));
    }
    doc.querySelectorAll?.('details[data-acc]').forEach((d) => d.addEventListener('toggle', () => controller.alternarAcordeonGestion(d.getAttribute('data-acc'), d.open)));
    doc.getElementById('gestion-alta-cliente')?.addEventListener('click', () => controller.abrirEditorClienteGestion(true));
    doc.getElementById('gestion-recargar-usuarios')?.addEventListener('click', () => controller.buscarUsuariosGestion(controller.gestion.usuariosPage));
    doc.getElementById('gestion-cuentas-form')?.addEventListener('submit', (e) => { e.preventDefault(); controller.buscarCuentasGestion(0, doc.getElementById('gestion-cuenta-cliente').value.trim()); });
    bindPagination(doc, 'gestion-cuentas', { page: controller.gestion.cuentas.page, totalPages: controller.gestion.cuentas.totalPaginas, onPage: (p) => controller.buscarCuentasGestion(p) });
    doc.getElementById('gestion-clientes-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const filtro = Object.fromEntries(['nombre', 'correo', 'curp'].map((k) => [k, doc.getElementById(`gestion-cli-${k}`)?.value || '']));
      for (const [k, v] of Object.entries(filtro)) controller.actualizarFiltroClientesGestion(k, v);
      controller.buscarClientesGestion();
    });
    doc.querySelectorAll('[data-cliente-id]').forEach((btn) => btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-cliente-id'));
      const resumen = controller.gestion.clientesResultados.find((c) => c.clienteId === id);
      if (resumen) controller.seleccionarClienteGestion(resumen);
    }));
    doc.getElementById('gestion-usuarios-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      controller.actualizarFiltroUsuariosGestion('correo', doc.getElementById('gestion-usr-correo')?.value || '');
      controller.buscarUsuariosGestion();
    });
    doc.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-act');
      const usuario = controller.gestion.usuariosResultados.find((u) => u.usuarioId === Number(btn.getAttribute('data-uid')));
      const cid = Number(btn.getAttribute('data-cid'));
      if (!usuario) return;
      const confirmar = (t) => doc.defaultView.confirm(t);
      if (act === 'cliente') controller.seleccionarClienteGestion({ clienteId: cid });
      else if (act === 'permisos') controller.seleccionarUsuarioGestion(usuario);
      else if (act === 'reset') { if (confirmar(`¿Enviar el restablecimiento de contraseña a ${usuario.correo}?`)) controller.restablecerDeUsuario(usuario); }
      else if (act === 'baja') { if (confirmar(`¿Desactivar a ${usuario.correo} y revocar sus sesiones?`)) controller.cambiarEstadoClientePorId(cid, false); }
      else if (act === 'alta') { if (confirmar(`¿Reactivar a ${usuario.correo}?`)) controller.cambiarEstadoClientePorId(cid, true); }
    }));
  } else if (stage === 'detalle-cliente') {
    for (const [id, campo] of [['gestion-reversion-folio', 'folioUuid'], ['gestion-reversion-motivo', 'motivo']]) {
      doc.getElementById(id)?.addEventListener('input', (e) => aplicarFiltroInput(e.target, campo));
    }
    doc.getElementById('gestion-volver-clientes')?.addEventListener('click', () => controller.irAMenuGestion());
    doc.getElementById('gestion-editar-cliente')?.addEventListener('click', () => controller.abrirEditorClienteGestion());
    doc.getElementById('gestion-desactivar-cliente')?.addEventListener('click', () => { if(doc.defaultView.confirm('¿Desactivar este cliente y revocar sus sesiones?')) controller.desactivarClienteSeleccionado(); });
    doc.getElementById('gestion-reactivar-cliente')?.addEventListener('click', () => { if(doc.defaultView.confirm('¿Reactivar este cliente?')) controller.reactivarClienteSeleccionado(); });
    doc.getElementById('gestion-ver-historial')?.addEventListener('click', () => controller.verHistorialAjenoDelSeleccionado(0));
    bindPagination(doc, 'gestion-historial', {
      page: controller.gestion.historial.page,
      totalPages: controller.gestion.historial.totalPaginas,
      onPage: (p) => controller.verHistorialAjenoDelSeleccionado(p),
    });
    doc.getElementById('gestion-reversion-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      controller.actualizarCampoReversion('folio', doc.getElementById('gestion-reversion-folio')?.value || '');
      controller.actualizarCampoReversion('motivo', doc.getElementById('gestion-reversion-motivo')?.value || '');
      if(doc.defaultView.confirm('¿Registrar el débito compensatorio de este abono ficticio?')) controller.confirmarRevertirAbono();
    });
  } else if (stage === 'detalle-usuario') {
    doc.getElementById('gestion-volver-usuarios')?.addEventListener('click', () => controller.irAMenuGestion());
    doc.getElementById('gestion-rol')?.addEventListener('change', e => controller.actualizarCampoPermiso('rol', e.target.value));
    doc.getElementById('gestion-permisos-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const valores = { rol: doc.getElementById('gestion-rol')?.value || 'CLIENTE' };
      for(const [campo,id] of Object.entries({permisoEdicionClientes:'edicion', permisoConsultaClientes:'consulta',
        permisoHistorialAjeno:'historial', permisoFondeoDemo:'fondeo', permisoRestablecimiento:'restablecimiento', permisoGestionRoles:'roles'})) {
        valores[campo] = Boolean(doc.getElementById(`gestion-perm-${id}`)?.checked);
      }
      controller.actualizarFormularioPermisos(valores);
      if(doc.defaultView.confirm('¿Guardar estos permisos y revocar las sesiones del usuario?')) controller.confirmarAsignarPermisos();
    });
    doc.getElementById('gestion-iniciar-restablecimiento')?.addEventListener('click', () => controller.iniciarRestablecimientoDelSeleccionado());
  }
}

function paginacion(tipo, page, total) {
  return renderPagination({ page, totalPages: total, idPrefix: `gestion-${tipo}`, label: `Paginación de ${tipo}` });
}
