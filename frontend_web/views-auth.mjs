import { formatServerTimestamp } from './api-client.mjs';
import { ENTORNOS } from './environments.mjs';
import { CAMPOS, PASOS } from './registro.mjs';
import { ROUTES } from './router.mjs';
import { escapeHtml, icon, renderBanner } from './ui.mjs';

/* ───────────── Piezas de formulario accesibles ───────────── */

/** Etiqueta visible SIEMPRE encima del control (nunca superpuesta); pista y error enlazados. */
export function fieldHtml({
  id, label, name = id, type = 'text', value = '', error = '', hint = '', autocomplete = '',
  inputmode = '', maxlength = '', required = false, readonly = false, disabled = false,
  placeholder = '', extra = '', rightAction = '',
}) {
  const described = [hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
  const attrs = [
    `id="${id}"`, `name="${name}"`, `type="${type}"`, `value="${escapeHtml(value)}"`,
    'class="input-control"',
    autocomplete ? `autocomplete="${autocomplete}"` : '',
    inputmode ? `inputmode="${inputmode}"` : '',
    maxlength ? `maxlength="${maxlength}"` : '',
    placeholder ? `placeholder="${escapeHtml(placeholder)}"` : '',
    required ? 'required aria-required="true"' : '',
    readonly ? 'readonly' : '',
    disabled ? 'disabled' : '',
    error ? 'aria-invalid="true"' : '',
    `aria-describedby="${described}"`,
    extra,
  ].filter(Boolean).join(' ');
  const control = rightAction
    ? `<div class="input-with-action"><input ${attrs} />${rightAction}</div>`
    : `<input ${attrs} />`;
  return `
    <div class="field-group">
      <label class="field-label" for="${id}">${escapeHtml(label)}${required ? ' <span aria-hidden="true">*</span>' : ' <span class="help-text">(opcional)</span>'}</label>
      ${control}
      ${hint ? `<p class="field-hint" id="${id}-hint">${escapeHtml(hint)}</p>` : ''}
      <p class="field-error ${error ? '' : 'hidden'}" id="${id}-error" aria-live="polite">${error ? `${icon('alert', { cls: 'icon-sm' })}<span>${escapeHtml(error)}</span>` : ''}</p>
    </div>`;
}

export function selectHtml({
  id, label, name = id, options = [], value = '', error = '', hint = '', required = true,
  disabled = false, state = null, placeholder = 'Selecciona una opción',
}) {
  const described = [hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
  const opts = options
    .map((o) => `<option value="${escapeHtml(o.id)}" ${String(o.id) === String(value) ? 'selected' : ''}>${escapeHtml(o.etiqueta ?? o.descripcion)}</option>`)
    .join('');
  const loading = state?.loading ? '<p class="field-hint" role="status">Cargando opciones…</p>' : '';
  const retry = state?.error
    ? `<div class="status-banner status-network" role="alert"><p>${escapeHtml(state.error.description)}</p><button type="button" class="btn btn-text" data-retry="${escapeHtml(id)}">Reintentar</button></div>`
    : '';
  return `
    <div class="field-group">
      <label class="field-label" for="${id}">${escapeHtml(label)}${required ? ' <span aria-hidden="true">*</span>' : ''}</label>
      <select id="${id}" name="${name}" class="input-control" ${required ? 'required aria-required="true"' : ''} ${disabled || state?.loading ? 'disabled' : ''} ${error ? 'aria-invalid="true"' : ''} aria-describedby="${described}">
        <option value="">${escapeHtml(placeholder)}</option>${opts}
      </select>
      ${loading}${retry}
      ${hint ? `<p class="field-hint" id="${id}-hint">${escapeHtml(hint)}</p>` : ''}
      <p class="field-error ${error ? '' : 'hidden'}" id="${id}-error" aria-live="polite">${error ? `${icon('alert', { cls: 'icon-sm' })}<span>${escapeHtml(error)}</span>` : ''}</p>
    </div>`;
}

/** Actualiza el error de un campo sin re-renderizar (conserva el foco). */
export function applyFieldError(doc, id, message) {
  const input = doc.getElementById(id);
  const out = doc.getElementById(`${id}-error`);
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  if (out) {
    out.classList.toggle('hidden', !message);
    out.innerHTML = message ? `${icon('alert', { cls: 'icon-sm' })}<span>${escapeHtml(message)}</span>` : '';
  }
}

export function passwordToggle(id) {
  return `<button type="button" class="btn btn-secondary" data-toggle-password="${id}" aria-controls="${id}" aria-pressed="false">Mostrar</button>`;
}

export function bindPasswordToggles(root) {
  root.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = root.querySelector(`#${btn.dataset.togglePassword}`);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ocultar' : 'Mostrar';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
  });
}

const CORREO_RE = /^[^\s@]+@[^\s@]+$/;

function envFieldset(controller) {
  const actual = controller.entorno;
  const card = (id) => {
    const def = ENTORNOS[id];
    return `
      <label class="option-card">
        <input type="radio" name="entorno" value="${id}" ${actual === id ? 'checked' : ''} ${controller.isBusy ? 'disabled' : ''} />
        <span><strong>${escapeHtml(def.etiqueta)}</strong>
        <span class="help-text" style="display:block">${escapeHtml(def.descripcion)}</span></span>
      </label>`;
  };
  const extra = actual === 'local'
    ? '<p class="help-text">Entorno local de desarrollo (loopback). Elige Principal o Simulación para cambiar.</p>'
    : '';
  return `<fieldset class="option-group"><legend>Entorno</legend>${card('principal')}${card('simulacion')}${extra}</fieldset>`;
}

/* ───────────── Autenticación ───────────── */

export function viewLogin({ controller, doc, appEl, state }) {
  const expiredCard = controller.sessionExpiredNotice
    ? `<div class="card stack-sm" role="region" aria-label="Aviso de sesión" data-testid="session-expired-card">
        ${renderBanner({ tone: 'pending', title: 'Tu sesión ha dejado de estar activa', description: 'Se cerraron las vistas protegidas en esta pestaña y el token en memoria fue eliminado. Nunca se guarda en localStorage.' })}
        <button type="button" id="ack-expired-btn" class="btn btn-secondary">Entendido</button>
      </div>`
    : '';
  const email = state.loginEmail || controller.loginEmailPrefill || '';
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="login-heading">
      <div class="card stack-md">
        <div class="stack-sm">
          <span class="brand-mark" aria-hidden="true">G</span>
          <h1 id="login-heading" tabindex="-1">Iniciar sesión</h1>
          <p class="help-text">Ingresa con tu correo y contraseña. Te enviaremos un código OTP de 6 dígitos.</p>
        </div>
        ${renderBanner(controller.feedback)}
        ${expiredCard}
        <form id="login-form" class="stack-md" novalidate>
          ${fieldHtml({ id: 'login-email', name: 'correo', label: 'Correo electrónico', type: 'email', value: email, autocomplete: 'username', maxlength: 100, required: true, placeholder: 'usuario@dominio.com', disabled: controller.isBusy })}
          ${fieldHtml({ id: 'login-password', name: 'password', label: 'Contraseña', type: 'password', autocomplete: 'current-password', maxlength: 72, required: true, disabled: controller.isBusy, rightAction: passwordToggle('login-password') })}
          ${envFieldset(controller)}
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>${controller.isBusy ? 'Validando acceso…' : 'Continuar'}</button>
        </form>
        <p class="help-text" style="text-align:center">¿Aún no tienes cuenta?</p>
        <a class="btn btn-secondary btn-full" href="${ROUTES.registro.path}" data-route>Crear cuenta</a>
      </div>
    </section>`;

  bindPasswordToggles(appEl);
  doc.getElementById('ack-expired-btn')?.addEventListener('click', () => controller.descartarAvisoSesionExpirada());
  doc.getElementById('login-email')?.addEventListener('input', (e) => { state.loginEmail = e.target.value; });
  appEl.querySelectorAll('input[name="entorno"]').forEach((r) => {
    r.addEventListener('change', () => controller.seleccionarEntorno(r.value));
  });
  doc.getElementById('login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const correo = String(fd.get('correo') || '').trim();
    const password = String(fd.get('password') || '');
    const emailErr = !correo ? 'El correo electrónico es obligatorio' : (!CORREO_RE.test(correo) ? 'Ingresa un correo electrónico válido' : '');
    const passErr = !password ? 'La contraseña es obligatoria' : '';
    applyFieldError(doc, 'login-email', emailErr);
    applyFieldError(doc, 'login-password', passErr);
    if (emailErr || passErr) {
      doc.getElementById(emailErr ? 'login-email' : 'login-password')?.focus();
      return;
    }
    state.loginEmail = correo;
    controller.iniciarLogin({ correo, password, entorno: String(fd.get('entorno') || '') || null });
  });
}

export function viewOtp({ controller, doc, win, appEl }) {
  const d = controller.desafio;
  if (!d) return;
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="otp-heading">
      <div class="card stack-md">
        <div class="stack-sm">
          <span class="avatar" aria-hidden="true">${icon('mail')}</span>
          <h1 id="otp-heading" tabindex="-1">Verificación en dos pasos</h1>
          <p class="help-text">Ingresa el código de 6 dígitos enviado a <strong>${escapeHtml(d.correoEnmascarado)}</strong>. Intentos restantes: ${escapeHtml(d.intentosRestantes)}.</p>
        </div>
        ${renderBanner(controller.feedback)}
        <form id="otp-form" class="stack-md" novalidate>
          ${fieldHtml({ id: 'otp-code', name: 'codigoOtp', label: 'Código OTP de 6 dígitos', inputmode: 'numeric', maxlength: 6, required: true, placeholder: '000000', autocomplete: 'one-time-code', hint: 'Solo números. Puedes pegar el código con el botón.' })}
          <div class="actions-wrap">
            <button type="button" id="otp-paste-btn" class="btn btn-secondary">Pegar código</button>
            <button type="button" id="otp-resend-btn" class="btn btn-text" ${controller.isBusy || d.reenviosRestantes <= 0 ? 'disabled' : ''}>Reenviar (${escapeHtml(d.reenviosRestantes)})</button>
          </div>
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>Verificar código</button>
          <button type="button" id="otp-back-btn" class="btn btn-secondary btn-full">Volver al inicio de sesión</button>
        </form>
      </div>
    </section>`;
  doc.getElementById('otp-paste-btn')?.addEventListener('click', async () => {
    try {
      const raw = await win.navigator.clipboard.readText();
      const digits = String(raw || '').replace(/[^0-9]/g, '').slice(0, 6);
      const input = doc.getElementById('otp-code');
      if (input && digits) input.value = digits;
    } catch {
      // Portapapeles no disponible.
    }
  });
  doc.getElementById('otp-resend-btn')?.addEventListener('click', () => controller.reenviarOtp());
  doc.getElementById('otp-back-btn')?.addEventListener('click', () => controller.volverALogin());
  doc.getElementById('otp-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('codigoOtp') || '').trim();
    const err = !code ? 'Ingresa el código OTP' : (!/^[0-9]{6}$/.test(code) ? 'El código debe tener exactamente 6 dígitos' : '');
    applyFieldError(doc, 'otp-code', err);
    if (err) {
      doc.getElementById('otp-code')?.focus();
      return;
    }
    controller.verificarOtp(code);
  });
}

export function viewConflict({ controller, doc, appEl }) {
  const c = controller.conflicto;
  if (!c) return;
  const activaLabel = c.plataformaActiva === 'ANDROID' ? 'GPago Android' : 'GPago Web';
  const nuevaLabel = c.plataformaNueva === 'ANDROID' ? 'GPago Android' : 'GPago Web';
  appEl.innerHTML = `
    <section class="form-shell stack-lg" aria-labelledby="conflict-heading">
      <div class="card stack-md">
        <h1 id="conflict-heading" tabindex="-1">Sesión activa en otra plataforma</h1>
        ${renderBanner({ tone: 'pending', title: `Sesión vigente detectada en ${activaLabel}`, description: `Tu usuario mantiene una sesión única activa desde ${formatServerTimestamp(c.sesionActivaDesde) || c.sesionActivaDesde}.` })}
        ${renderBanner(controller.feedback)}
        <p>Si confirmas explícitamente, se revocará de inmediato la sesión en <strong>${escapeHtml(activaLabel)}</strong> y se autorizará el acceso en <strong>${escapeHtml(nuevaLabel)}</strong>.</p>
        <div class="actions-stack">
          <button type="button" id="conflict-confirm-btn" class="btn btn-primary btn-lg btn-full" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>Cerrar sesión anterior y continuar</button>
          <button type="button" id="conflict-cancel-btn" class="btn btn-secondary btn-full">Cancelar</button>
        </div>
      </div>
    </section>`;
  doc.getElementById('conflict-confirm-btn')?.addEventListener('click', () => controller.confirmarReemplazoSesion());
  doc.getElementById('conflict-cancel-btn')?.addEventListener('click', () => controller.cancelarConflicto());
}

/* ───────────── Crear cuenta (3 pasos) ───────────── */

function resumenRegistro(reg) {
  const v = reg.valores;
  const nombre = [v.nombre, v.segundoNombre, v.apellidoPaterno, v.apellidoMaterno].map((x) => x.trim()).filter(Boolean).join(' ');
  const nombreDe = (lista, id) => lista.find((o) => String(o.id) === String(id))?.descripcion ?? '';
  const col = reg.asentamientoSeleccionado;
  const bloque = (titulo, paso, filas) => `
    <div class="summary-box stack-sm">
      <div class="section-title"><h3>${escapeHtml(titulo)}</h3>
        <button type="button" class="btn btn-text" data-reg-edit="${paso}">Editar<span class="sr-only"> ${escapeHtml(titulo.toLowerCase())}</span></button></div>
      ${filas.map(([k, val]) => `<div class="summary-row"><span>${escapeHtml(k)}</span><strong>${escapeHtml(val || '—')}</strong></div>`).join('')}
    </div>`;
  return `
    <div class="stack-md">
      <h2>Revisa tus datos</h2>
      ${bloque('Datos personales', 0, [['Nombre', nombre], ['Nacimiento', v.fechaNacimiento], ['CURP', v.curp.trim().toUpperCase()], ['RFC', v.rfc.trim().toUpperCase()], ['Sexo', nombreDe(reg.catalogos.sexos.items, v.sexoId)], ['Nacionalidad', nombreDe(reg.catalogos.nacionalidades.items, v.nacionalidadId)], ['Estado civil', nombreDe(reg.catalogos.estadosCiviles.items, v.estadoCivilId)]])}
      ${bloque('Contacto y domicilio', 1, [['Correo', v.correoElectronico.trim().toLowerCase()], ['Móvil', v.telefonoMovil], ['Domicilio', [v.calle, v.numeroExterior, v.numeroInterior && `Int. ${v.numeroInterior}`].filter(Boolean).join(' ')], ['Colonia', col ? col.colonia : ''], ['Municipio y estado', col ? [col.municipio, col.estado].filter(Boolean).join(', ') : ''], ['C. P.', v.codigoPostal]])}
      ${bloque('Información laboral', 2, [['Ocupación', v.ocupacion], ['Empresa', v.empresa], ['Ingreso mensual', v.ingresoMensual]])}
    </div>`;
}

function registroPaso(reg, paso) {
  const v = reg.valores;
  const e = reg.errores;
  const cat = reg.catalogos;
  const h = new Date();
  const maxFecha = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  if (paso === 0) {
    return `<div class="form-grid two">
        ${fieldHtml({ id: 'reg-nombre', label: 'Nombre', value: v.nombre, error: e.nombre, required: true, autocomplete: 'given-name', maxlength: 60 })}
        ${fieldHtml({ id: 'reg-segundoNombre', label: 'Segundo nombre', value: v.segundoNombre, error: e.segundoNombre, autocomplete: 'additional-name', maxlength: 60 })}
        ${fieldHtml({ id: 'reg-apellidoPaterno', label: 'Apellido paterno', value: v.apellidoPaterno, error: e.apellidoPaterno, required: true, autocomplete: 'family-name', maxlength: 60 })}
        ${fieldHtml({ id: 'reg-apellidoMaterno', label: 'Apellido materno', value: v.apellidoMaterno, error: e.apellidoMaterno, required: true, maxlength: 60 })}
        ${fieldHtml({ id: 'reg-fechaNacimiento', label: 'Fecha de nacimiento', type: 'date', value: v.fechaNacimiento, error: e.fechaNacimiento, required: true, autocomplete: 'bday', hint: 'Formato AAAA-MM-DD. Debes tener al menos 18 años.', extra: `max="${maxFecha}"` })}
        ${fieldHtml({ id: 'reg-curp', label: 'CURP', value: v.curp, error: e.curp, required: true, maxlength: 18, autocomplete: 'off', extra: 'autocapitalize="characters" spellcheck="false"', hint: '18 caracteres; se envía en mayúsculas.' })}
        ${fieldHtml({ id: 'reg-rfc', label: 'RFC', value: v.rfc, error: e.rfc, required: true, maxlength: 13, autocomplete: 'off', extra: 'autocapitalize="characters" spellcheck="false"', hint: '12 o 13 caracteres; se envía en mayúsculas.' })}
        ${selectHtml({ id: 'reg-sexoId', label: 'Sexo', options: cat.sexos.items, value: v.sexoId, error: e.sexoId, state: cat.sexos })}
        ${selectHtml({ id: 'reg-nacionalidadId', label: 'Nacionalidad', options: cat.nacionalidades.items, value: v.nacionalidadId, error: e.nacionalidadId, state: cat.nacionalidades })}
        ${selectHtml({ id: 'reg-estadoCivilId', label: 'Estado civil', options: cat.estadosCiviles.items, value: v.estadoCivilId, error: e.estadoCivilId, state: cat.estadosCiviles })}
      </div>`;
  }
  if (paso === 1) {
    const a = reg.asentamientos;
    const colonias = a.items.map((x) => ({ id: x.id, etiqueta: x.tipo ? `${x.colonia} (${x.tipo})` : x.colonia }));
    const cpEstado = a.loading
      ? '<p class="field-hint" role="status">Buscando colonias…</p>'
      : a.error
        ? `<div class="status-banner status-network" role="alert"><p>${escapeHtml(a.error.description)}</p><button type="button" class="btn btn-text" data-retry-cp>Reintentar</button></div>`
        : a.consultado && a.items.length === 0
          ? '<p class="field-error">Este código postal no tiene colonias registradas.</p>'
          : '';
    const col = reg.asentamientoSeleccionado;
    return `<div class="form-grid two">
        ${fieldHtml({ id: 'reg-correoElectronico', label: 'Correo electrónico', type: 'email', value: v.correoElectronico, error: e.correoElectronico, required: true, autocomplete: 'email', maxlength: 100 })}
        ${fieldHtml({ id: 'reg-telefonoMovil', label: 'Teléfono móvil', type: 'tel', value: v.telefonoMovil, error: e.telefonoMovil, required: true, autocomplete: 'tel-national', inputmode: 'numeric', maxlength: 10, hint: '10 dígitos, sin espacios.' })}
        ${fieldHtml({ id: 'reg-telefonoAlternativo', label: 'Teléfono alternativo', type: 'tel', value: v.telefonoAlternativo, error: e.telefonoAlternativo, inputmode: 'numeric', maxlength: 10 })}
        ${selectHtml({ id: 'reg-paisId', label: 'País', options: cat.paises.items, value: v.paisId, error: e.paisId, state: cat.paises })}
        <div>${fieldHtml({ id: 'reg-codigoPostal', label: 'Código postal', value: v.codigoPostal, error: e.codigoPostal, required: true, autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 5 })}${cpEstado}</div>
        ${selectHtml({ id: 'reg-asentamientoId', label: 'Colonia', options: colonias, value: v.asentamientoId, error: e.asentamientoId, disabled: colonias.length === 0, placeholder: colonias.length ? 'Selecciona tu colonia' : 'Primero captura el código postal' })}
        ${col ? `<p class="help-text">Municipio y estado asociados: <strong>${escapeHtml([col.municipio, col.estado].filter(Boolean).join(', '))}</strong></p>` : ''}
        ${fieldHtml({ id: 'reg-calle', label: 'Calle', value: v.calle, error: e.calle, required: true, autocomplete: 'address-line1', maxlength: 100 })}
        ${fieldHtml({ id: 'reg-numeroExterior', label: 'Número exterior', value: v.numeroExterior, error: e.numeroExterior, required: true, maxlength: 20 })}
        ${fieldHtml({ id: 'reg-numeroInterior', label: 'Número interior', value: v.numeroInterior, error: e.numeroInterior, maxlength: 20 })}
      </div>`;
  }
  return `
    <div class="form-grid two">
      ${fieldHtml({ id: 'reg-ocupacion', label: 'Ocupación', value: v.ocupacion, error: e.ocupacion, required: true, maxlength: 100 })}
      ${fieldHtml({ id: 'reg-empresa', label: 'Empresa', value: v.empresa, error: e.empresa, required: true, maxlength: 100 })}
      ${fieldHtml({ id: 'reg-ingresoMensual', label: 'Ingreso mensual (MXN)', value: v.ingresoMensual, error: e.ingresoMensual, required: true, inputmode: 'decimal', hint: 'Solo números, hasta 2 decimales. Ejemplo: 12500.50' })}
    </div>
    <div class="form-grid two">
      ${fieldHtml({ id: 'reg-password', label: 'Contraseña', type: 'password', value: v.password, error: e.password, required: true, autocomplete: 'new-password', hint: 'Mínimo 8 caracteres, sin espacios, con mayúscula, minúscula, número y un carácter especial.', rightAction: passwordToggle('reg-password') })}
      ${fieldHtml({ id: 'reg-confirmacionPassword', label: 'Confirmar contraseña', type: 'password', value: v.confirmacionPassword, error: e.confirmacionPassword, required: true, autocomplete: 'new-password' })}
    </div>
    ${resumenRegistro(reg)}`;
}

export function viewRegistro({ controller, doc, appEl, state, rerender }) {
  const reg = controller.registro;
  if (reg.exito) {
    appEl.innerHTML = `
      <section class="form-shell stack-lg" aria-labelledby="reg-ok-heading">
        <div class="card stack-md state-block">
          ${icon('check')}
          <h1 id="reg-ok-heading" tabindex="-1">Cuenta creada</h1>
          <p>Registramos tu cuenta${reg.exito.correo ? ` para <strong>${escapeHtml(reg.exito.correo)}</strong>` : ''}. Inicia sesión con tu contraseña; te enviaremos un código OTP.</p>
          <button type="button" id="reg-go-login" class="btn btn-primary btn-lg btn-full">Ir a iniciar sesión</button>
        </div>
      </section>`;
    doc.getElementById('reg-go-login')?.addEventListener('click', () => controller.finalizarRegistro());
    return;
  }
  const ultimo = reg.paso === PASOS.length - 1;
  const steps = PASOS.map((t, i) => `<li class="${i < reg.paso ? 'done' : ''}" ${i === reg.paso ? 'aria-current="step"' : ''}><span class="sr-only">Paso ${i + 1} de ${PASOS.length}: </span>${escapeHtml(t)}</li>`).join('');
  const salir = state.confirmarSalida
    ? `<div class="status-banner status-pending" role="alertdialog" aria-labelledby="reg-exit-t">
         <div class="status-header"><span class="status-icon">${icon('alert')}</span><h2 id="reg-exit-t">¿Salir del registro?</h2></div>
         <p>Se descartarán los datos capturados, incluida la contraseña.</p>
         <div class="actions-wrap"><button type="button" id="reg-exit-stay" class="btn btn-secondary">Seguir editando</button><button type="button" id="reg-exit-ok" class="btn btn-primary">Salir y descartar</button></div>
       </div>`
    : '';
  appEl.innerHTML = `
    <section class="wide-shell stack-lg" aria-labelledby="reg-heading">
      <div class="card stack-md">
        <div class="stack-sm">
          <h1 id="reg-heading" tabindex="-1">Crear cuenta</h1>
          <p class="help-text">Paso ${reg.paso + 1} de ${PASOS.length}: ${escapeHtml(PASOS[reg.paso])}. Los campos con <span aria-hidden="true">*</span><span class="sr-only">asterisco</span> son obligatorios.</p>
          <ol class="stepper" aria-label="Progreso del registro">${steps}</ol>
        </div>
        ${renderBanner(reg.feedback)}
        ${salir}
        <form id="reg-form" class="stack-md" novalidate>
          ${registroPaso(reg, reg.paso)}
          <div class="actions-wrap actions-between">
            <button type="button" id="reg-cancel" class="btn btn-text" ${reg.isSubmitting ? 'disabled' : ''}>Cancelar</button>
            <div class="actions-wrap">
              ${reg.paso > 0 ? `<button type="button" id="reg-prev" class="btn btn-secondary" ${reg.isSubmitting ? 'disabled' : ''}>Anterior</button>` : ''}
              <button type="submit" class="btn btn-primary btn-lg" ${reg.isSubmitting || !controller.isOnline ? 'disabled' : ''}>${reg.isSubmitting ? 'Creando cuenta…' : ultimo ? 'Crear cuenta' : 'Continuar'}</button>
            </div>
          </div>
        </form>
        <p class="help-text">¿Ya tienes cuenta? <a href="${ROUTES.login.path}" data-route>Inicia sesión</a></p>
      </div>
    </section>`;

  bindPasswordToggles(appEl);
  for (const campo of Object.keys(CAMPOS)) {
    const el = doc.getElementById(`reg-${campo}`);
    if (!el) continue;
    if (campo === 'codigoPostal') {
      el.addEventListener('input', () => reg.cambiarCodigoPostal(el.value));
    } else if (el.tagName === 'SELECT') {
      el.addEventListener('change', () => {
        reg.setValor(campo, el.value);
        applyFieldError(doc, `reg-${campo}`, reg.validarCampo(campo));
      });
    } else {
      el.addEventListener('input', () => reg.setValor(campo, el.value));
    }
    el.addEventListener('blur', () => {
      if (reg.isSubmitting || campo === 'codigoPostal' || el.tagName === 'SELECT') return;
      if (el.value === '' && !el.required) { applyFieldError(doc, `reg-${campo}`, ''); return; }
      applyFieldError(doc, `reg-${campo}`, reg.validarCampo(campo));
    });
  }
  const catMap = { 'reg-sexoId': 'sexos', 'reg-nacionalidadId': 'nacionalidades', 'reg-estadoCivilId': 'estadosCiviles', 'reg-paisId': 'paises' };
  appEl.querySelectorAll('[data-retry]').forEach((b) => b.addEventListener('click', () => reg.reintentarCatalogo(catMap[b.dataset.retry])));
  appEl.querySelector('[data-retry-cp]')?.addEventListener('click', () => reg.reintentarAsentamientos());
  appEl.querySelectorAll('[data-reg-edit]').forEach((b) => b.addEventListener('click', () => reg.irAPaso(Number(b.dataset.regEdit))));
  doc.getElementById('reg-prev')?.addEventListener('click', () => reg.anterior());
  doc.getElementById('reg-cancel')?.addEventListener('click', () => {
    if (reg.hayDatosCapturados) { state.confirmarSalida = true; rerender(); } else controller.salirDeRegistro();
  });
  doc.getElementById('reg-exit-stay')?.addEventListener('click', () => { state.confirmarSalida = false; rerender(); });
  doc.getElementById('reg-exit-ok')?.addEventListener('click', () => { state.confirmarSalida = false; controller.salirDeRegistro(); });
  doc.getElementById('reg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const malo = ultimo ? await reg.enviar() : reg.siguiente();
    if (malo) doc.getElementById(`reg-${malo}`)?.focus();
  });
}
