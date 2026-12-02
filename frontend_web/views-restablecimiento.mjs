import { aplicarFiltroInput } from './registro.mjs';
import { fieldHtml } from './views-auth.mjs';
import { escapeHtml } from './ui.mjs';

export function viewRestablecimiento({ controller, doc, appEl }) {
  const r = controller.recuperacion;
  appEl.innerHTML = `<section class="form-shell card stack-md"><h1 tabindex="-1">Restablecer contraseña</h1>
    <p>Solicita un código y pégalo aquí desde el correo recibido. No lo compartas.</p>
    ${r.mensaje ? `<p role="status">${escapeHtml(r.mensaje)}</p>` : ''}${r.error ? `<p class="field-error" role="alert">${escapeHtml(r.error)}</p>` : ''}
    <form id="reset-solicitar" class="stack-sm">${fieldHtml({ id: 'reset-correo', label: 'Correo electrónico', type: 'email', value: r.correo, required: true, maxlength: 100 })}
      <button class="btn btn-secondary" ${r.busy ? 'disabled' : ''}>Enviar código</button></form>
    <form id="reset-completar" class="stack-sm">${fieldHtml({ id: 'reset-token', label: 'Código de restablecimiento', value: r.token, required: true, maxlength: 128, autocomplete: 'off' })}
      ${fieldHtml({ id: 'reset-password', label: 'Contraseña nueva', type: 'password', value: r.password, required: true, autocomplete: 'new-password', hint: 'Al menos 8 caracteres, mayúscula, minúscula, número y símbolo.' })}
      ${fieldHtml({ id: 'reset-confirmar', label: 'Confirmar contraseña', type: 'password', value: r.confirmar, required: true, autocomplete: 'new-password' })}
      <button class="btn btn-primary" ${r.busy ? 'disabled' : ''}>Guardar contraseña</button></form>
    <a href="/login" data-route>Volver a iniciar sesión</a></section>`;
  for (const [id, campo] of [['reset-correo', 'correo'], ['reset-token', 'tokenRestablecimiento'], ['reset-password', 'password'], ['reset-confirmar', 'confirmarPassword']]) {
    doc.getElementById(id)?.addEventListener('input', (e) => aplicarFiltroInput(e.target, campo));
  }
  const valores = () => Object.fromEntries(['correo', 'token', 'password', 'confirmar'].map(k => [k, doc.getElementById(`reset-${k}`).value]));
  doc.getElementById('reset-solicitar').addEventListener('submit', e => { e.preventDefault(); controller.restablecerPassword(false, valores()); });
  doc.getElementById('reset-completar').addEventListener('submit', e => { e.preventDefault(); controller.restablecerPassword(true, valores()); });
}
