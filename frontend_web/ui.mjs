/**
 * Utilidades de presentación compartidas (sin dependencias del DOM global).
 * Iconos: trazos propios de 24x24 (sin librerías ni CDN, compatibles con modo offline).
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICON_PATHS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14-4L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4l2-2"/><path d="M20 20v-5h-5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.8"/><path d="M6.6 6.7C3.6 8.6 2 12 2 12s3.6 7 10 7c1.5 0 2.8-.3 4-.9"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.2v.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wifiOff: '<path d="M3 3l18 18"/><path d="M5 12.5a10 10 0 0 1 4-2.3M16 11a10 10 0 0 1 3 1.5"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M12 19.5v.1"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  logout: '<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  bank: '<path d="M3 9 12 4l9 5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h12v4"/><path d="M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z"/><path d="M16 14.5h.1"/>',
  box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 10h5M16 10h5M3 14h5M16 14h5"/>',
  drop: '<path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3z"/>',
  toll: '<path d="M4 20V9l8-5 8 5v11"/><path d="M8 20v-6h8v6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.1M15.5 8.5h.1M12 12h.1M8.5 15.5h.1M15.5 15.5h.1"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M8.7 16a5.5 5.5 0 0 1 6.6 0"/><path d="M12 19.5v.1"/>',
  sim: '<path d="M7 3h7l4 4v14H7z"/><rect x="9.5" y="11" width="5" height="7" rx="1"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><path d="M7.5 8h.1"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9V3"/><path d="M7.5 15h9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
};

export function icon(name, { cls = '', label = null } = {}) {
  const paths = ICON_PATHS[name] ?? ICON_PATHS.info;
  const a11y = label
    ? `role="img" aria-label="${escapeHtml(label)}"`
    : 'aria-hidden="true" focusable="false"';
  return `<svg class="icon ${escapeHtml(cls)}" viewBox="0 0 24 24" ${a11y}>${paths}</svg>`;
}

/**
 * Nombres de categoría `idCatTipoServicio`: mismo mapeo documentado que
 * `gpago_app/lib/models/catalog_categories.dart` (colección Postman PuntoRed).
 * Un id fuera de la tabla se rotula "Otros servicios"; nunca se inventa un nombre.
 */
const CATEGORY_NAMES = {
  1: 'Movistar', 2: 'Telcel', 3: 'AT&T', 4: 'Unefon', 5: 'Pago de servicios',
  6: 'Nextel', 7: 'Impuestos y gobierno', 8: 'Productos financieros',
  9: 'Productos por catálogo', 10: 'Servicios de prepago', 11: 'Entretenimiento',
  12: 'Virgin', 13: 'Otras recargas', 14: 'Seguros', 15: 'Derechos de agua',
  16: 'Juegos y sorteos', 17: 'MazTiempo', 18: 'Autopistas y transportes',
  19: 'Internet de prepago',
};

const CATEGORY_ICONS = {
  1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 5: 'receipt', 6: 'phone',
  7: 'bank', 8: 'wallet', 9: 'box', 10: 'sim', 11: 'film', 12: 'phone',
  13: 'plus', 14: 'shield', 15: 'drop', 16: 'dice', 17: 'clock', 18: 'toll',
  19: 'wifi',
};

export function nombreCategoria(id) {
  if (id === null || id === undefined) return 'Sin categoría';
  return CATEGORY_NAMES[id] ?? 'Otros servicios';
}

export function iconoCategoria(id) {
  return CATEGORY_ICONS[id] ?? 'tag';
}

/** Iniciales para el respaldo visual de un servicio (sin logos de terceros sin verificar). */
export function iniciales(texto) {
  const words = String(texto || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'G';
  const first = words[0][0] ?? '';
  const second = words.length > 1 ? words[1][0] : '';
  return (first + second).toUpperCase();
}

/** Visual de servicio: icono de categoría documentada o iniciales. */
export function serviceVisual(producto) {
  const catId = producto?.idCatTipoServicio;
  if (catId !== null && catId !== undefined && CATEGORY_ICONS[catId]) {
    return `<span class="service-visual">${icon(CATEGORY_ICONS[catId])}</span>`;
  }
  return `<span class="service-visual" aria-hidden="true">${escapeHtml(iniciales(producto?.producto || producto?.servicio))}</span>`;
}

/** Banner de estado: distinguible por icono y texto, no solo por color. */
export function renderBanner(fb) {
  if (!fb) return '';
  const map = {
    success: ['status-success', 'check', 'Éxito'],
    rejected: ['status-rejected', 'alert', 'Error'],
    network: ['status-network', 'wifiOff', 'Comunicación'],
    simulacion: ['status-simulacion', 'flask', 'Simulación'],
    pending: ['status-pending', 'clock', 'Pendiente'],
  };
  const [cls, iconName, sr] = map[fb.tone] ?? map.pending;
  const role = fb.tone === 'rejected' || fb.tone === 'network' ? 'alert' : 'status';
  return `
    <div class="status-banner ${cls}" role="${role}" data-tone="${escapeHtml(fb.tone || 'pending')}">
      <div class="status-header">
        <span class="status-icon">${icon(iconName)}<span class="sr-only">${sr}: </span></span>
        <h2>${escapeHtml(fb.title)}</h2>
      </div>
      <p>${escapeHtml(fb.description)}</p>
    </div>
  `;
}

export function renderLoading(texto = 'Cargando…') {
  return `
    <div class="card" role="status" aria-live="polite" data-state="loading">
      <p class="help-text">${escapeHtml(texto)}</p>
      <span class="skeleton" aria-hidden="true" style="width: 70%"></span>
      <span class="skeleton" aria-hidden="true" style="width: 45%"></span>
    </div>
  `;
}

export function renderEmpty({ titulo, descripcion, iconName = 'info', accion = '' }) {
  return `
    <div class="card state-block stack-sm" data-state="empty">
      ${icon(iconName)}
      <h2>${escapeHtml(titulo)}</h2>
      <p class="help-text">${escapeHtml(descripcion)}</p>
      ${accion}
    </div>
  `;
}
