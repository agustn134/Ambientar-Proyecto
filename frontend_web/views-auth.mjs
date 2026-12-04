import { formatMxn, formatServerTimestamp } from './api-client.mjs';
import { aplicarFiltroInput, CAMPOS, etiquetaSueldoMensual, filtrarCaptura, Normalizador, OCUPACIONES_RESPALDO, PASOS, TABULADOR_SUELDOS_MENSUALES } from './registro.mjs';
import { ROUTES } from './router.mjs';
import { escapeHtml, icon, renderBanner } from './ui.mjs';
import { mountLandingMotion } from './landing-motion.mjs';
import { renderLandingContent, mountFeatureSwitcher } from './landing-content.mjs';

/* ───────────── Piezas de formulario accesibles ───────────── */

/** Etiqueta visible SIEMPRE encima del control (nunca superpuesta); pista y error enlazados. */
export function fieldHtml({
  id, label, name = id, type = 'text', value = '', error = '', hint = '', autocomplete = '',
  inputmode = '', maxlength = '', required = false, readonly = false, disabled = false,
  placeholder = '', extra = '', rightAction = '',
}) {
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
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
    described ? `aria-describedby="${described}"` : '',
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
    const hint = doc.getElementById?.(`${id}-hint`);
    const described = [hint ? `${id}-hint` : '', message ? `${id}-error` : ''].filter(Boolean).join(' ');
    if (described) input.setAttribute('aria-describedby', described);
    else input.removeAttribute('aria-describedby');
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

/* ───────────── Landing pública ("/") ───────────── */

export function viewLanding({ controller, appEl, win }) {
  // El aviso de entorno de simulación se mantiene oculto para la demostración;
  // controller.esSimulacion sigue determinando el enrutamiento real/simulación sin cambios.
  const simulacion = '';
  appEl.innerHTML = `
    <div class="landing-page">
      ${simulacion}
      <section class="landing-hero landing-cinema" data-motion-hero aria-labelledby="landing-heading">
        <div class="landing-cinema-stage">
        <div class="landing-film" aria-hidden="true">
          <video data-src="/assets/gpago-landing.mp4" poster="/assets/gpago-access.png" autoplay muted loop playsinline preload="metadata" tabindex="-1" disablepictureinpicture></video>
        </div>
        <div class="landing-hero-copy">
          <span class="landing-eyebrow">${icon('shield', { cls: 'icon-sm' })}<span>Pagos de servicios y recargas</span></span>
          <h1 id="landing-heading" tabindex="-1">Tus servicios.<br>Tus recargas.<br><em>Tu día, más simple.</em></h1>
          <p class="landing-lead">
            Elige tu servicio, revisa los datos y consulta el resultado. Tu historial y tus comprobantes, en un solo lugar.
          </p>
          <div class="actions-wrap">
            <a class="btn btn-primary btn-lg" href="${ROUTES.registro.path}" data-route>Crear cuenta</a>
            <a class="btn btn-secondary btn-lg" href="${ROUTES.login.path}" data-route>Iniciar sesión</a>
            <button type="button" class="btn btn-on-dark btn-lg landing-install hidden" data-install-app>Instalar app en tu celular</button>
          </div>
        </div>
        <div class="landing-film-controls"><span>Todo empieza con un paso.</span><button type="button" class="btn btn-on-dark" data-video-toggle aria-pressed="false" hidden>Reproducir video</button></div>
        <span class="landing-scroll-hint" aria-hidden="true">Descubre GPago ↓</span>
        </div>
      </section>

      ${renderLandingContent()}
    </div>`;
  const stopMotion = mountLandingMotion(appEl, win);
  const stopFeatures = mountFeatureSwitcher(appEl);
  return () => { stopMotion(); stopFeatures(); };
}

/* ───────────── Autenticación ───────────── */

/** Aviso centrado de sesión terminada (misma presentación que la confirmación de cierre de sesión). */
export function syncSessionExpiredDialog(controller, doc) {
  const existente = doc.getElementById('session-expired-dialog');
  if (!controller.sessionExpiredNotice || controller.stage !== 'login') { existente?.remove(); return; }
  if (existente) return;
  const detalle = controller.avisoSesion?.description
    || 'Por seguridad cerramos tu sesión en esta pestaña. Inicia sesión de nuevo para continuar.';
  const host = doc.createElement('div');
  host.id = 'session-expired-dialog';
  host.className = 'dialog-backdrop';
  host.setAttribute('data-testid', 'session-expired-card');
  host.innerHTML = `
    <div class="dialog-card stack-md" role="alertdialog" aria-modal="true" aria-labelledby="session-expired-t" aria-describedby="session-expired-d">
      <h2 id="session-expired-t">Tu sesión ha dejado de estar activa</h2>
      <p id="session-expired-d" class="help-text">${escapeHtml(detalle)}</p>
      <div class="actions-wrap"><button type="button" class="btn btn-primary" id="ack-expired-btn">Entendido</button></div>
    </div>`;
  doc.body.appendChild(host);
  const cerrar = () => controller.descartarAvisoSesionExpirada();
  host.addEventListener('click', (e) => { if (e.target === host) cerrar(); });
  host.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Escape') cerrar(); } });
  host.querySelector('#ack-expired-btn').addEventListener('click', cerrar);
  host.querySelector('#ack-expired-btn').focus();
}

export function viewLogin({ controller, doc, appEl, state }) {
  const email = state.loginEmail || controller.loginEmailPrefill || '';
  appEl.innerHTML = `
    <section class="auth-experience" aria-labelledby="login-heading">
      <div class="auth-panel stack-md">
        <a class="breadcrumb" id="login-back-home" href="${ROUTES.landing.path}" data-route>${icon('back', { cls: 'icon-sm' })}Volver al inicio</a>
        <div class="stack-sm">
          <div class="auth-brand"><span class="brand-mark" aria-hidden="true">G</span><span>GPago</span></div>
          <p class="auth-welcome">¡Qué bueno tenerte aquí!</p>
          <h1 id="login-heading" tabindex="-1">Iniciar sesión</h1>
          <p class="help-text">Ingresa con tu correo y contraseña. Te enviaremos un código de verificación de 6 dígitos a tu correo.</p>
        </div>
        ${renderBanner(controller.feedback)}
        <form id="login-form" class="stack-md" novalidate>
          ${fieldHtml({ id: 'login-email', name: 'correo', label: 'Correo electrónico', type: 'email', value: email, autocomplete: 'username', maxlength: 100, required: true, placeholder: 'usuario@dominio.com', disabled: controller.isBusy })}
          ${fieldHtml({ id: 'login-password', name: 'password', label: 'Contraseña', type: 'password', autocomplete: 'current-password', maxlength: 72, required: true, disabled: controller.isBusy, rightAction: passwordToggle('login-password') })}
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>${controller.isBusy ? 'Validando acceso…' : 'Continuar'}</button>
        </form>
        <p class="help-text" style="text-align:center">¿Aún no tienes cuenta?</p>
        <a class="btn btn-secondary btn-full" href="${ROUTES.registro.path}" data-route>Crear cuenta</a>
        <a href="${ROUTES.restablecimiento.path}" data-route>¿Olvidaste tu contraseña?</a>
        <p class="auth-footnote">Tus servicios, en un solo lugar.</p>
      </div>
      <div class="auth-story" aria-hidden="true"><span>Tu día, más simple.</span><p>Servicios y recargas.<br>Todo desde GPago.</p></div>
    </section>`;

  bindPasswordToggles(appEl);
  syncSessionExpiredDialog(controller, doc);
  doc.getElementById('login-email')?.addEventListener('input', (e) => {
    state.loginEmail = aplicarFiltroInput(e.target, 'correo');
  });
  doc.getElementById('login-password')?.addEventListener('input', (e) => {
    aplicarFiltroInput(e.target, 'password');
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
    controller.iniciarLogin({ correo, password });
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
          ${fieldHtml({ id: 'otp-code', name: 'codigoOtp', label: 'Código de verificación (6 dígitos)', inputmode: 'numeric', maxlength: 6, required: true, placeholder: '000000', autocomplete: 'one-time-code', hint: 'Solo números. Puedes pegar el código con el botón.' })}
          <div class="actions-wrap">
            <button type="button" id="otp-paste-btn" class="btn btn-secondary">Pegar código</button>
            <button type="button" id="otp-resend-btn" class="btn btn-text" ${controller.isBusy || d.reenviosRestantes <= 0 ? 'disabled' : ''}>Reenviar (${escapeHtml(d.reenviosRestantes)})</button>
          </div>
          <button type="submit" class="btn btn-primary btn-lg btn-full" ${controller.isBusy || !controller.isOnline ? 'disabled' : ''}>Verificar código</button>
          <button type="button" id="otp-back-btn" class="btn btn-secondary btn-full">Volver al inicio de sesión</button>
        </form>
      </div>
    </section>`;
  doc.getElementById('otp-code')?.addEventListener('input', (e) => {
    aplicarFiltroInput(e.target, 'codigoOtp');
  });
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
    const err = !code ? 'Ingresa el código de verificación' : (!/^[0-9]{6}$/.test(code) ? 'El código debe tener exactamente 6 dígitos' : '');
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
    <div class="reg-review stack-md">
      <h2>Revisa tus datos</h2>
      ${bloque('Nombres', 0, [['Nombre', nombre]])}
      ${bloque('Nacimiento y nacionalidad', 1, [['Nacimiento', v.fechaNacimiento], ['Sexo', nombreDe(reg.catalogos.sexos.items, v.sexoId)], ['Nacionalidad', nombreDe(reg.catalogos.nacionalidades.items, v.nacionalidadId)]])}
      ${bloque('CURP y RFC', 2, [['CURP', v.curp.toUpperCase()], ['RFC', v.rfc.toUpperCase()]])}
      ${bloque('Domicilio', 3, [['Domicilio', [v.calle, v.numeroExterior, v.numeroInterior].filter(Boolean).join(' ')], ['Colonia', col?.colonia], ['Municipio y estado', col ? `${col.municipio}, ${col.estado}` : ''], ['C. P.', v.codigoPostal]])}
      ${bloque('Contacto', 4, [['Correo', v.correoElectronico.toLowerCase()], ['Móvil', v.telefonoMovil]])}
      ${bloque('Información laboral', 5, [
        ['Ocupación', v.ocupacion],
        ['Ingreso mensual', etiquetaSueldoMensual(v.ingresoMensual) || (v.ingresoMensual ? formatMxn(Number(String(v.ingresoMensual).replace(',', '.'))) : '')],
        ['Empresa', Normalizador.opcional(v.empresa) ?? 'No indicada'],
      ])}
    </div>`;
}

function registroPaso(reg, paso) {
  const v = reg.valores, e = reg.erroresVisibles(), cat = reg.catalogos;
  const texto = (campo, label, extra = {}) => fieldHtml({ id: `reg-${campo}`, label, value: v[campo], error: e[campo], required: true, maxlength: 100, ...extra });
  const lista = (campo, label, catalogo) => selectHtml({ id: `reg-${campo}`, label, options: cat[catalogo].items, value: v[campo], error: e[campo], state: cat[catalogo] });
  let campos = '';
  if (paso === 0) campos = texto('nombre', 'Nombre', { autocomplete: 'given-name', maxlength: 38 }) + texto('segundoNombre', 'Segundo nombre', { required: false, maxlength: 38 }) + texto('apellidoPaterno', 'Apellido paterno', { maxlength: 50 }) + texto('apellidoMaterno', 'Apellido materno', { maxlength: 50 });
  else if (paso === 1) campos = texto('fechaNacimiento', 'Fecha de nacimiento', { type: 'date', autocomplete: 'bday', hint: 'Debes tener al menos 18 años.' }) + lista('sexoId', 'Sexo', 'sexos') + lista('nacionalidadId', 'Nacionalidad', 'nacionalidades') + lista('estadoCivilId', 'Estado civil', 'estadosCiviles') + lista('estadoNacimiento', 'Entidad de nacimiento (para sugerir CURP)', 'entidadesNacimiento') + '<p class="help-text">La entidad de nacimiento puede ser distinta a la de tu domicilio.</p>';
  else if (paso === 2) campos = '<p role="note" class="help-text">Sugerencia parcial: completa los últimos 3 caracteres del RFC y los últimos 2 de la CURP con tus documentos oficiales. Verifica la información; no es una consulta a SAT o RENAPO. Puedes corregir el texto sin perder lo que ya capturaste.</p>' + texto('curp', 'CURP', { maxlength: 18, readonly: Boolean(reg.edicion), extra: 'autocapitalize="characters" spellcheck="false"' }) + texto('rfc', 'RFC', { maxlength: 13, readonly: Boolean(reg.edicion), extra: 'autocapitalize="characters" spellcheck="false"' });
  else if (paso === 3) {
    const a = reg.asentamientos, col = reg.asentamientoSeleccionado;
    campos = lista('paisId', 'País', 'paises') + texto('codigoPostal', 'Código postal', { maxlength: 5, inputmode: 'numeric', autocomplete: 'postal-code', hint: 'Escribe 5 dígitos para consultar colonias, municipio y estado.' })
      + (a.loading ? '<p role="status">Buscando colonias…</p>' : a.error ? `<p role="alert">${escapeHtml(a.error.description)}</p><button type="button" data-retry-cp>Reintentar</button>` : a.consultado && !a.items.length ? '<p role="status">No se encontraron colonias para este código postal.</p>' : '')
      + selectHtml({ id: 'reg-asentamientoId', label: 'Colonia', options: a.items.map(x => ({ id: x.id, etiqueta: x.tipo ? `${x.colonia} (${x.tipo})` : x.colonia })), value: v.asentamientoId, error: e.asentamientoId, disabled: !a.items.length, placeholder: 'Selecciona tu colonia' })
      + (col ? `<p class="help-text">${escapeHtml(col.municipio)}, ${escapeHtml(col.estado)}</p>` : '')
      + texto('calle', 'Calle', { autocomplete: 'address-line1' })
      + texto('numeroExterior', 'Número exterior', { maxlength: 20, hint: 'Escribe el número y, si corresponde, una letra al final. Ejemplo: 843A' })
      + texto('numeroInterior', 'Número interior', { required: false, maxlength: 20, hint: 'Escribe el número y, si corresponde, una letra al final. Ejemplo: 843A' });
  } else if (paso === 4) campos = texto('correoElectronico', 'Correo electrónico', { type: 'email', readonly: Boolean(reg.edicion), autocomplete: 'email' }) + (reg.verificandoCorreo ? '<p role="status">Verificando disponibilidad del correo…</p>' : '') + texto('telefonoMovil', 'Teléfono móvil', { type: 'tel', inputmode: 'numeric', maxlength: 10, hint: '10 dígitos, sin espacios.' }) + texto('telefonoAlternativo', 'Teléfono alternativo', { type: 'tel', inputmode: 'numeric', maxlength: 10, required: false });
  else if (paso === 5) {
    const base = cat.ocupaciones.items.length ? cat.ocupaciones.items : OCUPACIONES_RESPALDO;
    const opcionesOcupacion = base.map((o) => ({ id: o.descripcion, descripcion: o.descripcion }));
    if (v.ocupacion && !opcionesOcupacion.some((o) => o.id === v.ocupacion)) opcionesOcupacion.push({ id: v.ocupacion, descripcion: v.ocupacion });
    const opcionesIngreso = TABULADOR_SUELDOS_MENSUALES.map((t) => ({ id: t.id, descripcion: t.etiqueta }));
    if (v.ingresoMensual && !opcionesIngreso.some((o) => o.id === String(v.ingresoMensual))) {
      opcionesIngreso.push({ id: String(v.ingresoMensual), descripcion: formatMxn(Number(String(v.ingresoMensual).replace(',', '.'))) });
    }
    campos = selectHtml({ id: 'reg-ocupacion', label: 'Ocupación', options: opcionesOcupacion, value: v.ocupacion, error: e.ocupacion, state: { loading: cat.ocupaciones.loading }, placeholder: 'Selecciona tu ocupación' })
      + selectHtml({ id: 'reg-ingresoMensual', label: 'Ingreso mensual (MXN)', options: opcionesIngreso, value: String(v.ingresoMensual ?? ''), error: e.ingresoMensual, placeholder: 'Selecciona un tabulador mensual', hint: 'Tabulador mensual aproximado en pesos mexicanos.' })
      + texto('empresa', 'Empresa', { required: false });
  }
  else campos = (reg.edicion ? '' : texto('password', 'Contraseña', { type: 'password', autocomplete: 'new-password', hint: 'Mínimo 8 caracteres con mayúscula, minúscula, número y símbolo.', rightAction: passwordToggle('reg-password') }) + texto('confirmacionPassword', 'Confirmar contraseña', { type: 'password', autocomplete: 'new-password', rightAction: passwordToggle('reg-confirmacionPassword') })) + resumenRegistro(reg) + '<p role="note">Revisa que tu información sea correcta. Antes de cada pago verifica también el servicio, la referencia y el importe.</p>';
  return `<div class="form-grid two">${campos}</div>`;
}
export function viewRegistro({ controller, doc, appEl, state, rerender }) {
  const reg = controller.registro;
  if (reg.exito) {
    appEl.innerHTML = `
      <section class="form-shell stack-lg" aria-labelledby="reg-ok-heading">
        <div class="card stack-md state-block">
          ${icon('check')}
          <h1 id="reg-ok-heading" tabindex="-1">${reg.edicion ? 'Cliente actualizado' : 'Cuenta creada'}</h1>
          <p>${reg.edicion ? 'Se guardaron los datos permitidos del cliente. El correo de acceso y los identificadores permanecen iguales.' : 'Registramos tu cuenta'}${reg.exito.correo ? ` para <strong>${escapeHtml(reg.exito.correo)}</strong>` : ''}. Inicia sesión con tu contraseña; te enviaremos un código de verificación a tu correo.</p>
          <button type="button" id="reg-go-login" class="btn btn-primary btn-lg btn-full">${reg.edicion ? 'Volver a Gestión' : 'Continuar'}</button>
        </div>
      </section>`;
    doc.getElementById('reg-go-login')?.addEventListener('click', () => controller.finalizarRegistro());
    return;
  }
  const ultimo = reg.paso === PASOS.length - 1;
  const ayudas = [
    ['Empecemos por tu nombre', 'Escribe tus nombres y apellidos como aparecen en tu identificación.'],
    ['Cuéntanos un poco de ti', 'Completa tus datos de nacimiento y nacionalidad.'],
    ['Tu identidad, bien registrada', 'Revisa las sugerencias de CURP y RFC y completa los caracteres que faltan.'],
    ['¿Cuál es tu domicilio?', 'Empieza con tu código postal para encontrar tu colonia, municipio y estado.'],
    ['Mantengámonos en contacto', 'Usa un correo al que tengas acceso: ahí recibirás tu código de verificación.'],
    ['Tu información laboral', 'Indica tu ocupación y los datos de tu actividad actual.'],
    ['Todo listo para revisar', 'Comprueba tus datos antes de guardar. Puedes volver a cualquier sección para corregirlos.'],
  ];
  const [tituloPaso, ayudaPaso] = ayudas[reg.paso];
  const steps = PASOS.map((t, i) => `<li class="reg-step" data-done="${i < reg.paso}" ${i === reg.paso ? 'aria-current="step"' : ''}><span class="reg-step-number" aria-hidden="true">${i < reg.paso ? '✓' : i + 1}</span><span class="reg-step-label"><span class="sr-only">Paso ${i + 1} de ${PASOS.length}: </span>${escapeHtml(t)}</span></li>`).join('');
  const salir = state.confirmarSalida
    ? `<div class="status-banner status-pending" role="alertdialog" aria-labelledby="reg-exit-t">
         <div class="status-header"><span class="status-icon">${icon('alert')}</span><h2 id="reg-exit-t">¿Salir del registro?</h2></div>
         <p>Se descartarán los datos capturados, incluida la contraseña.</p>
         <div class="actions-wrap"><button type="button" id="reg-exit-stay" class="btn btn-secondary">Seguir editando</button><button type="button" id="reg-exit-ok" class="btn btn-primary">Salir y descartar</button></div>
       </div>`
    : '';
  appEl.innerHTML = `
    <section class="reg-shell" aria-labelledby="reg-heading">
      ${reg.edicion ? '' : `<a class="breadcrumb" id="reg-back-home" href="${ROUTES.landing.path}" data-route>${icon('back', { cls: 'icon-sm' })}Volver al inicio</a>`}
      <div class="reg-layout">
        <aside class="reg-guide">
          <p class="reg-eyebrow">TU CUENTA GPAGO</p>
          <h1 id="reg-heading" tabindex="-1">${reg.edicion ? 'Editar cliente' : 'Crear cuenta'}</h1>
          <p class="reg-guide-copy">Tus servicios y recargas empiezan aquí. Completa tu información, paso a paso.</p>
          <p class="reg-progress-caption">Paso ${reg.paso + 1} de ${PASOS.length}</p>
          <div class="progress-track" role="progressbar" aria-label="Progreso del registro" aria-valuemin="1" aria-valuemax="${PASOS.length}" aria-valuenow="${reg.paso + 1}"><div class="progress-fill" style="width:${Math.round(((reg.paso + 1) / PASOS.length) * 100)}%"></div></div>
          <ol class="reg-steps" aria-label="Progreso del registro">${steps}</ol>
        </aside>
        <div class="reg-panel">
          <header class="reg-panel-heading"><p class="reg-eyebrow">${escapeHtml(PASOS[reg.paso])}</p><h2>${escapeHtml(tituloPaso)}</h2><p>${escapeHtml(ayudaPaso)}</p><p class="reg-required">Los campos con <span aria-hidden="true">*</span><span class="sr-only">asterisco</span> son obligatorios.</p></header>
        ${renderBanner(reg.feedback)}
        ${salir}
        <form id="reg-form" class="stack-md" novalidate>
          ${registroPaso(reg, reg.paso)}
          <div class="reg-actions actions-wrap actions-between">
            <button type="button" id="reg-cancel" class="btn btn-text" ${reg.isSubmitting ? 'disabled' : ''}>Cancelar</button>
            <div class="actions-wrap">
              ${reg.paso > 0 ? `<button type="button" id="reg-prev" class="btn btn-secondary" ${reg.isSubmitting ? 'disabled' : ''}>Anterior</button>` : ''}
              <button type="submit" class="btn btn-primary btn-lg" ${reg.isSubmitting || reg.verificandoCorreo || !controller.isOnline ? 'disabled' : ''}>${reg.isSubmitting ? 'Guardando…' : ultimo ? (reg.edicion ? 'Guardar cambios' : 'Crear cuenta') : 'Continuar'}</button>
            </div>
          </div>
        </form>
        <p class="reg-login help-text">¿Ya tienes cuenta? <a href="${ROUTES.login.path}" data-route>Inicia sesión</a></p>
        </div>
      </div>
    </section>`;

  bindPasswordToggles(appEl);
  for (const campo of Object.keys(CAMPOS)) {
    const el = doc.getElementById(`reg-${campo}`);
    if (!el) continue;
    if (campo === 'codigoPostal') {
      el.addEventListener('input', () => reg.cambiarCodigoPostal(aplicarFiltroInput(el, 'codigoPostal')));
    } else if (el.tagName === 'SELECT') {
      el.addEventListener('change', () => {
        reg.setValor(campo, el.value);
        applyFieldError(doc, `reg-${campo}`, reg.errorVisible(campo));
        if (campo === 'ocupacion') rerender(); // actualiza el importe sugerido según la ocupación
      });
    } else {
      el.addEventListener('input', () => {
        reg.setValor(campo, el.value);
        if (el.value !== reg.valores[campo]) {
          const quitados = el.value.length - reg.valores[campo].length;
          const pos = Math.max(0, (el.selectionStart ?? el.value.length) - quitados);
          el.value = reg.valores[campo];
          try { el.setSelectionRange(pos, pos); } catch { /* tipos sin selección (email) */ }
        }
        applyFieldError(doc, `reg-${campo}`, reg.errorVisible(campo));
      });
    }
    el.addEventListener('blur', () => {
      if (reg.isSubmitting || campo === 'codigoPostal' || el.tagName === 'SELECT') return;
      // Un campo vacío que nunca se escribió no se marca al pasar de largo; sí tras pulsar Continuar.
      if (el.value === '' && (!el.required || !reg.intentados.has(CAMPOS[campo].paso))) { applyFieldError(doc, `reg-${campo}`, reg.errorVisible(campo)); return; }
      reg.mostrar.add(campo);
      applyFieldError(doc, `reg-${campo}`, reg.validarCampo(campo));
      if (campo === 'correoElectronico' && !reg.edicion) reg.verificarCorreo();
    });
  }
  const catMap = { 'reg-sexoId': 'sexos', 'reg-nacionalidadId': 'nacionalidades', 'reg-estadoCivilId': 'estadosCiviles', 'reg-paisId': 'paises', 'reg-estadoNacimiento': 'entidadesNacimiento', 'reg-ocupacion': 'ocupaciones' };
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
    const malo = ultimo ? await reg.enviar() : await reg.avanzar();
    if (malo) doc.getElementById(`reg-${malo}`)?.focus();
  });
}
