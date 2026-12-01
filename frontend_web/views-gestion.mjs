/**
 * Vistas del panel "Gestión" (administración de clientes y usuarios, Unidad II Tarea 3).
 * Solo EJECUTIVO ve esta pestaña, y únicamente como atajo de navegación: ocultarla no
 * autoriza nada por sí misma, el backend revalida rol + permiso específico en cada petición
 * (edición de clientes, historial ajeno, fondeo de demostración o gestión de roles).
 */
import { formatMxn, formatServerTimestamp } from './api-client.mjs';
import { escapeHtml, icon, renderBanner, renderEmpty, renderLoading } from './ui.mjs';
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

function stepMenu({ controller }) {
  const p = controller.gestion.permisosPropios;
  return `
    <section class="card stack-md" aria-labelledby="gestion-menu-h">
      <h2 id="gestion-menu-h">Gestión de clientes y usuarios</h2>
      <p class="help-text">Estas acciones requieren un permiso administrativo explícito, independiente del rol EJECUTIVO. El servidor vuelve a validar cada permiso en cada petición.</p>
      ${controller.gestion.isLoadingPermisos ? renderLoading('Cargando tus permisos…') : ''}
      ${p ? `
        <ul class="list-plain stack-xs" role="list" aria-label="Tus permisos administrativos">
          <li>${icon(p.permisoEdicionClientes ? 'check' : 'close', { cls: 'icon-sm' })} Edición de clientes</li>
          <li>${icon(p.permisoHistorialAjeno ? 'check' : 'close', { cls: 'icon-sm' })} Historial ajeno</li>
          <li>${icon(p.permisoFondeoDemo ? 'check' : 'close', { cls: 'icon-sm' })} Fondeo de demostración</li>
          <li>${icon(p.permisoRestablecimiento ? 'check' : 'close', { cls: 'icon-sm' })} Restablecimiento de contraseña</li>
          <li>${icon(p.permisoGestionRoles ? 'check' : 'close', { cls: 'icon-sm' })} Gestión de roles y permisos</li>
        </ul>
      ` : ''}
      <div class="actions-wrap">
        <button type="button" class="btn btn-primary" id="gestion-ir-clientes">${icon('person', { cls: 'icon-sm' })} Clientes</button>
        <button type="button" class="btn btn-secondary" id="gestion-alta-cliente">Crear cliente</button>
        <button type="button" class="btn btn-primary" id="gestion-ir-usuarios">${icon('shield', { cls: 'icon-sm' })} Usuarios y permisos</button>
        <button type="button" class="btn btn-secondary" id="gestion-ir-cuentas">Cuentas</button>
      </div>
    </section>
  `;
}

function stepClientes({ controller }) {
  const { clientesFiltro: f, clientesResultados, clientesBusquedaHecha, isLoadingClientes, error } = controller.gestion;
  return `
    <section class="card stack-md" aria-labelledby="gestion-clientes-h">
      <button type="button" class="btn btn-text" id="gestion-volver-menu">${icon('back', { cls: 'icon-sm' })} Volver</button>
      <h2 id="gestion-clientes-h">Buscar cliente</h2>
      <form id="gestion-clientes-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-cli-nombre', label: 'Nombre', value: f.nombre, maxlength: 50 })}
        ${fieldHtml({ id: 'gestion-cli-correo', label: 'Correo electrónico', type: 'email', value: f.correo, maxlength: 100, inputmode: 'email' })}
        ${fieldHtml({ id: 'gestion-cli-curp', label: 'CURP', value: f.curp, maxlength: 18 })}
        <button type="submit" class="btn btn-primary" ${isLoadingClientes ? 'disabled' : ''}>${icon('search', { cls: 'icon-sm' })} Buscar</button>
      </form>
      ${paginacion('clientes', controller.gestion.clientesPage, controller.gestion.clientesTotalPaginas)}
      ${isLoadingClientes ? renderLoading('Buscando clientes…') : ''}
      ${error ? renderBanner(error) : ''}
      ${!isLoadingClientes && clientesBusquedaHecha
        ? (clientesResultados.length === 0
          ? renderEmpty({ titulo: 'Sin resultados', descripcion: 'Ningún cliente coincide con esos datos.', iconName: 'search' })
          : `<ul class="list-plain stack-sm" role="list">
              ${clientesResultados.map((c) => `
                <li class="card-row">
                  <button type="button" class="btn-row" data-cliente-id="${c.clienteId}">
                    <span class="icon-badge">${icon('person')}</span>
                    <span class="stack-xs">
                      <strong>${escapeHtml(nombreCompleto(c))}</strong>
                      <span class="help-text">${escapeHtml(c.correo || '')} · ${escapeHtml(String(c.estatus || ''))}</span>
                    </span>
                    ${icon('chevron')}
                  </button>
                </li>
              `).join('')}
            </ul>`)
        : ''}
    </section>
  `;
}

function stepDetalleCliente({ controller }) {
  const g = controller.gestion;
  const d = g.clienteSeleccionado;
  const c = d.cliente;
  const activo = String(c.estatus || '').toUpperCase() === 'ACTIVO';
  const h = g.historial;
  return `
    <section class="card stack-md" aria-labelledby="gestion-detalle-cliente-h">
      <button type="button" class="btn btn-text" id="gestion-volver-clientes">${icon('back', { cls: 'icon-sm' })} Buscar otro cliente</button>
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

      <h3>Cuentas</h3>
      ${d.cuentas && d.cuentas.length > 0
        ? `<ul class="list-plain stack-xs" role="list">
            ${d.cuentas.map((cu) => `
              <li class="card-row">
                <span class="icon-badge">${icon('bank')}</span>
                <span class="stack-xs"><strong>Cuenta ${escapeHtml(String(cu.cuentaId))}</strong><span class="help-text">Saldo: ${escapeHtml(formatMxn(cu.saldo))} · ${escapeHtml(cu.estatus || '')}</span></span>
              </li>
            `).join('')}
          </ul>`
        : renderEmpty({ titulo: 'Sin cuentas', descripcion: 'Este cliente no tiene cuentas registradas.', iconName: 'info' })}

      <h3>Historial de pagos</h3>
      <p class="help-text">Requiere el permiso específico de historial ajeno; cada consulta queda registrada en auditoría.</p>
      <button type="button" class="btn btn-secondary" id="gestion-ver-historial" ${h.isLoading ? 'disabled' : ''}>${icon('history', { cls: 'icon-sm' })} Consultar historial completo</button>
      ${h.isLoading ? renderLoading('Consultando historial…') : ''}
      ${h.error ? renderBanner(h.error) : ''}
      ${h.hasLoaded
        ? (h.items.length === 0
          ? renderEmpty({ titulo: 'Sin operaciones', descripcion: 'Este cliente no tiene pagos confirmados como CAPTURED ni otras operaciones registradas.', iconName: 'history' })
          : `<ul class="list-plain stack-xs" role="list">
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
            <div class="actions-wrap actions-between">
              <button type="button" class="btn btn-secondary" id="gestion-historial-prev" ${h.page <= 0 ? 'disabled' : ''}>Anterior</button>
              <strong>Página ${h.page + 1} de ${Math.max(h.totalPaginas, 1)}</strong>
              <button type="button" class="btn btn-secondary" id="gestion-historial-next" ${h.page + 1 >= h.totalPaginas ? 'disabled' : ''}>Siguiente</button>
            </div>`)
        : ''}

      <h3>Revertir un abono de demostración</h3>
      <div class="status-banner status-simulacion" role="note">
        <div class="status-header">${icon('flask')}<h2>Saldo ficticio de aula</h2></div>
        <p>Esta acción solo descuenta el saldo de demostración de la cuenta; nunca mueve dinero real ni afecta operaciones de pago reales.</p>
      </div>
      <form id="gestion-reversion-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-reversion-folio', label: 'Folio del abono', value: g.reversionFolio, required: true })}
        ${fieldHtml({ id: 'gestion-reversion-motivo', label: 'Motivo de la reversión', value: g.reversionMotivo, maxlength: 140, required: true })}
        <button type="submit" class="btn btn-secondary" ${g.isSubmittingReversion ? 'disabled aria-busy="true"' : ''}>${g.isSubmittingReversion ? 'Revirtiendo…' : 'Revertir abono'}</button>
      </form>
    </section>
  `;
}

function stepUsuarios({ controller }) {
  const { usuariosFiltro: f, usuariosResultados, usuariosBusquedaHecha, isLoadingUsuarios, error } = controller.gestion;
  return `
    <section class="card stack-md" aria-labelledby="gestion-usuarios-h">
      <button type="button" class="btn btn-text" id="gestion-volver-menu">${icon('back', { cls: 'icon-sm' })} Volver</button>
      <h2 id="gestion-usuarios-h">Buscar usuario</h2>
      <form id="gestion-usuarios-form" class="stack-sm" novalidate>
        ${fieldHtml({ id: 'gestion-usr-correo', label: 'Correo electrónico', type: 'email', value: f.correo, maxlength: 100, inputmode: 'email' })}
        <button type="submit" class="btn btn-primary" ${isLoadingUsuarios ? 'disabled' : ''}>${icon('search', { cls: 'icon-sm' })} Buscar</button>
      </form>
      ${paginacion('usuarios', controller.gestion.usuariosPage, controller.gestion.usuariosTotalPaginas)}
      ${isLoadingUsuarios ? renderLoading('Buscando usuarios…') : ''}
      ${error ? renderBanner(error) : ''}
      ${!isLoadingUsuarios && usuariosBusquedaHecha
        ? (usuariosResultados.length === 0
          ? renderEmpty({ titulo: 'Sin resultados', descripcion: 'Ningún usuario coincide con ese correo.', iconName: 'search' })
          : `<ul class="list-plain stack-sm" role="list">
              ${usuariosResultados.map((u) => `
                <li class="card-row">
                  <button type="button" class="btn-row" data-usuario-id="${u.usuarioId}">
                    <span class="icon-badge">${icon('person')}</span>
                    <span class="stack-xs">
                      <strong>${escapeHtml(u.correo)}</strong>
                      <span class="help-text">${escapeHtml(u.rol)} · ${u.activo ? 'Activo' : 'Inactivo'}</span>
                    </span>
                    ${icon('chevron')}
                  </button>
                </li>
              `).join('')}
            </ul>`)
        : ''}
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
    <section class="card stack-md" aria-labelledby="gestion-detalle-usuario-h">
      <button type="button" class="btn btn-text" id="gestion-volver-usuarios">${icon('back', { cls: 'icon-sm' })} Buscar otro usuario</button>
      <h2 id="gestion-detalle-usuario-h">${escapeHtml(u.correo)}</h2>
      ${g.mensaje ? renderBanner(g.mensaje) : ''}
      ${g.error ? renderBanner(g.error) : ''}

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

      <h3>Restablecer contraseña</h3>
      <p class="help-text">Se enviará un correo al titular con instrucciones para elegir una contraseña nueva. Nunca verás el código ni la contraseña.</p>
      <button type="button" class="btn btn-secondary" id="gestion-iniciar-restablecimiento" ${g.isSubmittingRestablecimiento || !g.permisosPropios?.permisoRestablecimiento ? 'disabled' : ''}>${g.isSubmittingRestablecimiento ? 'Enviando…' : 'Enviar restablecimiento'}</button>
    </section>
  `;
}

export function viewGestion({ controller, doc, state, rerender }) {
  const appEl = doc.getElementById('gpago-app');
  const stage = controller.gestion.stage;
  if (stage === 'editor') return viewRegistro({doc, appEl, state, rerender,
    controller: { registro: controller.gestion.editor, isOnline: controller.isOnline,
      finalizarRegistro: () => controller.cerrarEditorGestion(), salirDeRegistro: () => controller.cerrarEditorGestion() } });
  const body = stage === 'cuentas' ? stepCuentas(controller)
    : stage === 'clientes' ? stepClientes({ controller })
    : stage === 'detalle-cliente' ? stepDetalleCliente({ controller })
    : stage === 'usuarios' ? stepUsuarios({ controller })
    : stage === 'detalle-usuario' ? stepDetalleUsuario({ controller })
    : stepMenu({ controller });

  appEl.innerHTML = `
    <section class="form-shell stack-md">
      <h1 tabindex="-1">Gestión</h1>
      ${body}
    </section>
  `;
  for(const tipo of ['clientes','usuarios']) {
    const page = controller.gestion[`${tipo}Page`];
    const buscar = tipo === 'clientes' ? p => controller.buscarClientesGestion(p) : p => controller.buscarUsuariosGestion(p);
    doc.getElementById(`gestion-${tipo}-prev`)?.addEventListener('click', () => buscar(page-1));
    doc.getElementById(`gestion-${tipo}-next`)?.addEventListener('click', () => buscar(page+1));
  }

  if (stage === 'menu') {
    doc.getElementById('gestion-ir-clientes')?.addEventListener('click', () => controller.abrirClientesGestion());
    doc.getElementById('gestion-ir-usuarios')?.addEventListener('click', () => controller.abrirUsuariosGestion());
    doc.getElementById('gestion-ir-cuentas')?.addEventListener('click', () => controller.abrirCuentasGestion());
    doc.getElementById('gestion-alta-cliente')?.addEventListener('click', () => controller.abrirEditorClienteGestion(true));
  } else if(stage === 'cuentas') {
    doc.getElementById('gestion-volver-menu').addEventListener('click',()=>controller.irAMenuGestion());
    doc.getElementById('gestion-cuentas-form').addEventListener('submit',e=>{e.preventDefault();controller.buscarCuentasGestion(0,doc.getElementById('gestion-cuenta-cliente').value.trim());});
    doc.getElementById('gestion-cuentas-prev').addEventListener('click',()=>controller.buscarCuentasGestion(controller.gestion.cuentas.page-1));
    doc.getElementById('gestion-cuentas-next').addEventListener('click',()=>controller.buscarCuentasGestion(controller.gestion.cuentas.page+1));
  } else if (stage === 'clientes') {
    doc.getElementById('gestion-volver-menu')?.addEventListener('click', () => controller.irAMenuGestion());
    doc.getElementById('gestion-clientes-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const filtro=Object.fromEntries(['nombre','correo','curp'].map(k=>[k,doc.getElementById(`gestion-cli-${k}`)?.value || '']));
      for(const [k,v] of Object.entries(filtro)) controller.actualizarFiltroClientesGestion(k,v);
      controller.buscarClientesGestion();
    });
    doc.querySelectorAll('[data-cliente-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-cliente-id'));
        const resumen = controller.gestion.clientesResultados.find((c) => c.clienteId === id);
        if (resumen) controller.seleccionarClienteGestion(resumen);
      });
    });
  } else if (stage === 'detalle-cliente') {
    doc.getElementById('gestion-volver-clientes')?.addEventListener('click', () => controller.volverGestion('clientes'));
    doc.getElementById('gestion-editar-cliente')?.addEventListener('click', () => controller.abrirEditorClienteGestion());
    doc.getElementById('gestion-desactivar-cliente')?.addEventListener('click', () => { if(doc.defaultView.confirm('¿Desactivar este cliente y revocar sus sesiones?')) controller.desactivarClienteSeleccionado(); });
    doc.getElementById('gestion-reactivar-cliente')?.addEventListener('click', () => { if(doc.defaultView.confirm('¿Reactivar este cliente?')) controller.reactivarClienteSeleccionado(); });
    doc.getElementById('gestion-ver-historial')?.addEventListener('click', () => controller.verHistorialAjenoDelSeleccionado(0));
    doc.getElementById('gestion-historial-prev')?.addEventListener('click', () => controller.verHistorialAjenoDelSeleccionado(Math.max(0, controller.gestion.historial.page - 1)));
    doc.getElementById('gestion-historial-next')?.addEventListener('click', () => controller.verHistorialAjenoDelSeleccionado(controller.gestion.historial.page + 1));
    doc.getElementById('gestion-reversion-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const folio=doc.getElementById('gestion-reversion-folio')?.value || '';
      const motivo=doc.getElementById('gestion-reversion-motivo')?.value || '';
      controller.actualizarCampoReversion('folio', folio);
      controller.actualizarCampoReversion('motivo', motivo);
      if(doc.defaultView.confirm('¿Registrar el débito compensatorio de este abono ficticio?')) controller.confirmarRevertirAbono();
    });
  } else if (stage === 'usuarios') {
    doc.getElementById('gestion-volver-menu')?.addEventListener('click', () => controller.irAMenuGestion());
    doc.getElementById('gestion-usuarios-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      controller.actualizarFiltroUsuariosGestion('correo', doc.getElementById('gestion-usr-correo')?.value || '');
      controller.buscarUsuariosGestion();
    });
    doc.querySelectorAll('[data-usuario-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-usuario-id'));
        const usuario = controller.gestion.usuariosResultados.find((u) => u.usuarioId === id);
        if (usuario) controller.seleccionarUsuarioGestion(usuario);
      });
    });
  } else if (stage === 'detalle-usuario') {
    doc.getElementById('gestion-volver-usuarios')?.addEventListener('click', () => controller.volverGestion('usuarios'));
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
  return `<div class="actions-wrap"><button type="button" class="btn btn-secondary" id="gestion-${tipo}-prev" ${page<=0?'disabled':''}>Anterior</button>
    <span>Página ${page+1} de ${Math.max(1,total)}</span><button type="button" class="btn btn-secondary" id="gestion-${tipo}-next" ${page+1>=total?'disabled':''}>Siguiente</button></div>`;
}

function stepCuentas(controller) {
  const c=controller.gestion.cuentas;
  return `<section class="card stack-md"><button class="btn btn-text" id="gestion-volver-menu">Volver</button>
    <h2>Consultar cuentas</h2><form id="gestion-cuentas-form" class="stack-sm">
    ${fieldHtml({id:'gestion-cuenta-cliente',label:'ID del cliente',value:c.clienteId,inputmode:'numeric',maxlength:15,hint:'Opcional. Deja vacío para listar las cuentas autorizadas.'})}
    <button class="btn btn-primary" ${c.busy?'disabled':''}>Buscar</button></form>
    ${c.busy?renderLoading('Consultando cuentas…'):''}${c.error?renderBanner(c.error):''}
    <ul class="list-plain">${c.items.map(a=>`<li class="card-row"><strong>Cuenta #${escapeHtml(a.cuentaId)}</strong>
    <span>Cliente #${escapeHtml(a.clienteId)} · ${escapeHtml(a.estatus)}</span><span>${formatMxn(a.saldo)}</span></li>`).join('')}</ul>
    ${paginacion('cuentas',c.page,c.totalPaginas)}</section>`;
}
