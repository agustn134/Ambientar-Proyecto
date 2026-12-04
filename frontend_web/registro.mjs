/**
 * Reglas de "Crear cuenta" de GPago Web.
 * Reflejan las validaciones reales del backend (`RegistroClienteRequest`,
 * `PasswordValidator`, `ValidacionDatosCliente`) y la implementación equivalente de
 * `gpago_app/lib/validation/registro_validators.dart`. El servidor sigue siendo la
 * autoridad: unicidad de correo/CURP/RFC, pertenencia a catálogos e integridad del
 * domicilio solo se resuelven allí.
 */

export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_MIN_CHARS = 8;
export const EDAD_MINIMA = 18;

/** `apiKey` = ruta exacta usada por el backend en `errores[].campo` y en el JSON. */
export const CAMPOS = Object.freeze({
  nombre: { apiKey: 'nombre', paso: 0 },
  estadoNacimiento: { apiKey: null, paso: 1 },
  segundoNombre: { apiKey: 'segundoNombre', paso: 0 },
  apellidoPaterno: { apiKey: 'apellidoPaterno', paso: 0 },
  apellidoMaterno: { apiKey: 'apellidoMaterno', paso: 0 },
  fechaNacimiento: { apiKey: 'fechaNacimiento', paso: 1 },
  curp: { apiKey: 'curp', paso: 2 },
  rfc: { apiKey: 'rfc', paso: 2 },
  sexoId: { apiKey: 'sexoId', paso: 1 },
  nacionalidadId: { apiKey: 'nacionalidadId', paso: 1 },
  estadoCivilId: { apiKey: 'estadoCivilId', paso: 1 },
  correoElectronico: { apiKey: 'correoElectronico', paso: 4 },
  telefonoMovil: { apiKey: 'telefonoMovil', paso: 4 },
  telefonoAlternativo: { apiKey: 'telefonoAlternativo', paso: 4 },
  paisId: { apiKey: 'domicilio.paisId', paso: 3 },
  codigoPostal: { apiKey: 'domicilio.codigoPostal', paso: 3 },
  asentamientoId: { apiKey: 'domicilio.asentamientoId', paso: 3 },
  calle: { apiKey: 'domicilio.calle', paso: 3 },
  numeroExterior: { apiKey: 'domicilio.numeroExterior', paso: 3 },
  numeroInterior: { apiKey: 'domicilio.numeroInterior', paso: 3 },
  ocupacion: { apiKey: 'informacionLaboral.ocupacion', paso: 5 },
  empresa: { apiKey: 'informacionLaboral.empresa', paso: 5 },
  ingresoMensual: { apiKey: 'informacionLaboral.ingresoMensual', paso: 5 },
  password: { apiKey: 'password', paso: 6 },
  confirmacionPassword: { apiKey: null, paso: 6 },
});

/**
 * Ocupaciones de respaldo: las mismas que publica `GET /catalogos/ocupaciones`. Se usan solo si
 * el catálogo no responde, para que el formulario siga siendo utilizable.
 */
export const OCUPACIONES_RESPALDO = Object.freeze([
  'Estudiante', 'Empleado del sector privado', 'Empleado del sector público', 'Comerciante',
  'Profesionista independiente', 'Trabajador por cuenta propia', 'Docente', 'Personal de salud',
  'Agricultor o ganadero', 'Operador o conductor', 'Trabajador de la construcción',
  'Trabajo del hogar y cuidados', 'Jubilado o pensionado', 'En búsqueda de empleo', 'Otra ocupación',
].map((descripcion, i) => Object.freeze({ id: i + 1, descripcion })));

const fmtMxn0 = (n) => `$${Number(n).toLocaleString('es-MX', { maximumFractionDigits: 0 })}`;

/** Rangos contiguos de ingreso mensual (MXN) a partir de sus cortes superiores. */
function construirRangos(cortes) {
  const rangos = [];
  cortes.forEach((corte, i) => {
    const previo = i === 0 ? 0 : cortes[i - 1];
    rangos.push(Object.freeze({
      id: `r${i}`, min: i === 0 ? 0.01 : previo + 0.01, max: corte,
      etiqueta: i === 0 ? `Hasta ${fmtMxn0(corte)}` : `${fmtMxn0(previo + 1)} a ${fmtMxn0(corte)}`,
    }));
  });
  const ultimo = cortes[cortes.length - 1];
  rangos.push(Object.freeze({ id: `r${cortes.length}`, min: ultimo + 0.01, max: null, etiqueta: `Más de ${fmtMxn0(ultimo)}` }));
  return Object.freeze(rangos);
}

/** Tabulador de referencia por ocupación (rangos de ingreso mensual, MXN). */
export const TABULADOR_INGRESOS = Object.freeze({
  'Estudiante': construirRangos([2000, 5000, 10000]),
  'Empleado del sector privado': construirRangos([9000, 15000, 25000, 50000, 100000]),
  'Empleado del sector público': construirRangos([10000, 18000, 30000, 60000]),
  'Comerciante': construirRangos([8000, 15000, 30000, 60000, 120000]),
  'Profesionista independiente': construirRangos([10000, 25000, 50000, 100000]),
  'Trabajador por cuenta propia': construirRangos([6000, 12000, 20000, 40000]),
  'Docente': construirRangos([10000, 18000, 30000]),
  'Personal de salud': construirRangos([12000, 22000, 40000, 80000]),
  'Agricultor o ganadero': construirRangos([5000, 10000, 20000, 50000]),
  'Operador o conductor': construirRangos([8000, 14000, 22000]),
  'Trabajador de la construcción': construirRangos([8000, 14000, 25000]),
  'Trabajo del hogar y cuidados': construirRangos([4000, 8000, 15000]),
  'Jubilado o pensionado': construirRangos([6000, 12000, 25000, 50000]),
  'En búsqueda de empleo': construirRangos([3000, 6000, 12000]),
});
export const TABULADOR_GENERICO = construirRangos([5000, 10000, 20000, 40000, 80000]);

/** Tabulador desplegable de sueldos mensuales (MXN) a partir de $5,000. */
export const TABULADOR_SUELDOS_MENSUALES = Object.freeze([
  Object.freeze({ id: '5000', min: 1, max: 5000, etiqueta: 'Hasta $5,000' }),
  Object.freeze({ id: '10000', min: 5001, max: 10000, etiqueta: '$5,001 a $10,000' }),
  Object.freeze({ id: '15000', min: 10001, max: 15000, etiqueta: '$10,001 a $15,000' }),
  Object.freeze({ id: '25000', min: 15001, max: 25000, etiqueta: '$15,001 a $25,000' }),
  Object.freeze({ id: '50000', min: 25001, max: 50000, etiqueta: '$25,001 a $50,000' }),
  Object.freeze({ id: '60000', min: 50001, max: null, etiqueta: '$50,001 en adelante' }),
]);
export const etiquetaSueldoMensual = (valor) => {
  const s = String(valor ?? '').trim();
  const exacto = TABULADOR_SUELDOS_MENSUALES.find((t) => t.id === s);
  if (exacto) return exacto.etiqueta;
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return '';
  return TABULADOR_SUELDOS_MENSUALES.find((t) => n >= t.min && (t.max === null || n <= t.max))?.etiqueta ?? '';
};

/** Importe orientativo precargado al elegir una ocupación (corresponde a un rango del tabulador). */
export const INGRESOS_SUGERIDOS_OCUPACION = Object.freeze({
  'Estudiante': '5000',
  'Empleado del sector privado': '15000',
  'Empleado del sector público': '15000',
  'Comerciante': '15000',
  'Profesionista independiente': '25000',
  'Trabajador por cuenta propia': '10000',
  'Docente': '15000',
  'Personal de salud': '25000',
  'Agricultor o ganadero': '10000',
  'Operador o conductor': '15000',
  'Trabajador de la construcción': '15000',
  'Trabajo del hogar y cuidados': '10000',
  'Jubilado o pensionado': '10000',
  'En búsqueda de empleo': '5000',
});
export const ingresoSugeridoParaOcupacion = (ocupacion) => INGRESOS_SUGERIDOS_OCUPACION[String(ocupacion ?? '').trim()] ?? '';

export const rangosDeIngreso = (ocupacion) => TABULADOR_INGRESOS[String(ocupacion ?? '').trim()] ?? TABULADOR_GENERICO;
export const rangoPorId = (ocupacion, id) => rangosDeIngreso(ocupacion).find((r) => r.id === id) ?? null;
export const rangoParaMonto = (ocupacion, monto) => {
  const n = Number(monto);
  if (!Number.isFinite(n) || n <= 0) return null;
  return rangosDeIngreso(ocupacion).find((r) => n >= r.min && (r.max === null || n <= r.max)) ?? null;
};

export const PASOS = Object.freeze(['Nombres', 'Nacimiento y nacionalidad', 'CURP y RFC', 'Domicilio', 'Contacto', 'Ocupación', 'Seguridad y revisión']);

export function campoDesdeApi(ruta) {
  for (const [nombre, def] of Object.entries(CAMPOS)) {
    if (def.apiKey && def.apiKey === ruta) return nombre;
  }
  return null;
}

export function camposDelPaso(paso) {
  return Object.entries(CAMPOS).filter(([, d]) => d.paso === paso).map(([n]) => n);
}

// ── Normalización (igual que `TextoEstricto` del servidor) ───────────────────

const ESPACIOS = /[\p{Z}\s]+/gu;

export const Normalizador = {
  texto: (v) => String(v ?? '').trim().replace(ESPACIOS, ' ').trim(),
  curp: (v) => Normalizador.texto(v).toUpperCase(),
  rfc: (v) => Normalizador.texto(v).toUpperCase(),
  correo: (v) => Normalizador.texto(v).toLowerCase(),
  /** Opcional vacío → null (no se serializa). */
  opcional: (v) => {
    const t = Normalizador.texto(v);
    return t.length === 0 ? null : t;
  },
};


// ── Filtros de captura: bloquean al teclear/pegar lo que el campo no admite ──
/** Emojis, pictogramas y sus modificadores: nunca son válidos en ningún campo. */
export const EMOJI_RE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0e\ufe0f]/gu;
export const quitarEmojis = (v) => String(v ?? '').replace(EMOJI_RE, '');
const soloLetras = (v) => String(v ?? '').replace(/[^\p{L} ]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ');
const soloDigitos = (v, max) => String(v ?? '').replace(/\D/gu, '').slice(0, max);
const soloAlfanum = (v, re, max) => String(v ?? '').toUpperCase().replace(re, '').slice(0, max);
const textoDireccion = (v, max) => String(v ?? '').replace(/[^\p{L}\p{Nd} .,#°'\-/]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, max);
function textoNumeroDomicilio(v, anterior = '') {
  const s = String(v ?? '').toUpperCase().replace(/\s+/g, '').slice(0, 20);
  if (!s) return '';
  if (/^[0-9]+[A-Z]?$/.test(s)) return s;
  const prev = String(anterior ?? '').toUpperCase();
  if (prev && s.startsWith(prev) && s.length === prev.length + 1) return prev;
  // Si pega un valor ambiguo con dígitos separados (ej. 84A3 o 843-A), se conserva para avisar en validación.
  if (/[0-9][^0-9]+[0-9]/.test(s) || (s.length > prev.length + 1 && /[0-9]/.test(s))) return s;
  const limpio = s.replace(/[^0-9A-Z]/g, '');
  const m = limpio.match(/^[0-9]+[A-Z]?/);
  return m ? m[0].slice(0, 20) : '';
}
const textoEmpresa = (v, max) => String(v ?? '').replace(/[^\p{L}\p{Nd} .,&'’()\-/]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, max);
function soloImporte(v) {
  let s = String(v ?? '').replace(',', '.').replace(/[^0-9.]/g, '');
  const i = s.indexOf('.');
  if (i === -1) return s.slice(0, 13);
  return s.slice(0, i).slice(0, 13) + '.' + s.slice(i + 1).replace(/\./g, '').slice(0, 2);
}
/** Devuelve el valor depurado según el tipo de dato del campo; campos sin regla pasan igual. */
export const FiltrosCaptura = Object.freeze({
  nombre: (v) => soloLetras(v).slice(0, 38),
  segundoNombre: (v) => soloLetras(v).slice(0, 38),
  apellidoPaterno: (v) => soloLetras(v).slice(0, 50),
  apellidoMaterno: (v) => soloLetras(v).slice(0, 50),
  curp: (v) => soloAlfanum(v, /[^A-Z0-9]/g, 18),
  rfc: (v) => soloAlfanum(v, /[^A-ZÑ&0-9]/g, 13),
  codigoPostal: (v) => soloDigitos(v, 5),
  telefonoMovil: (v) => soloDigitos(v, 10),
  telefonoAlternativo: (v) => soloDigitos(v, 10),
  calle: (v) => textoDireccion(v, 100),
  numeroExterior: (v, anterior) => textoNumeroDomicilio(v, anterior),
  numeroInterior: (v, anterior) => textoNumeroDomicilio(v, anterior),
  empresa: (v) => textoEmpresa(v, 100),
  ingresoMensual: soloImporte,
  correoElectronico: (v) => String(v ?? '').replace(/[^A-Za-z0-9._%+\-@]/g, '').slice(0, 100),
  password: (v) => quitarEmojis(v).replace(/[\s\p{Z}\p{Cc}]/gu, '').slice(0, 72),
  confirmacionPassword: (v) => quitarEmojis(v).replace(/[\s\p{Z}\p{Cc}]/gu, '').slice(0, 72),
  correo: (v) => String(v ?? '').replace(/[^A-Za-z0-9._%+\-@]/g, '').slice(0, 100),
  codigoOtp: (v) => soloDigitos(v, 6),
  tokenRestablecimiento: (v) => quitarEmojis(v).replace(/[\s\p{Z}\p{Cc}]/gu, '').slice(0, 128),
  confirmarPassword: (v) => quitarEmojis(v).replace(/[\s\p{Z}\p{Cc}]/gu, '').slice(0, 72),
  telefonoRecarga: (v) => soloDigitos(v, 10),
  referenciaPago: (v) => String(v ?? '').replace(/[^\p{L}\p{Nd}\-._/ ]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, 100),
  montoPago: soloImporte,
  busquedaCatalogo: (v) => quitarEmojis(v).replace(/[\p{Cc}]/gu, '').slice(0, 100),
  nombreFiltro: (v) => soloLetras(v).slice(0, 50),
  idCliente: (v) => soloDigitos(v, 15),
  folioUuid: (v) => String(v ?? '').replace(/[^0-9a-fA-F-]/g, '').slice(0, 36),
  motivo: (v) => quitarEmojis(v).replace(/[\p{Cc}]/gu, '').slice(0, 140),
  referenciaFondeo: (v) => quitarEmojis(v).replace(/[\p{Cc}]/gu, '').slice(0, 60),
});
export const filtrarCaptura = (campo, valor, anterior = '') => (FiltrosCaptura[campo] ? FiltrosCaptura[campo](valor, anterior) : quitarEmojis(valor));

/** Depura un `<input>` en vivo sin mover el cursor si el filtro eliminó caracteres. */
export function aplicarFiltroInput(el, campoOFilter) {
  if (!el) return '';
  const raw = String(el.value ?? '');
  const filtrar = typeof campoOFilter === 'function' ? campoOFilter : (v) => filtrarCaptura(campoOFilter, v);
  const depurado = filtrar(raw);
  if (raw !== depurado) {
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : null;
    const pos = start === null ? null : Math.min(depurado.length, filtrar(raw.slice(0, start)).length);
    el.value = depurado;
    if (pos !== null && typeof el.setSelectionRange === 'function') {
      try { el.setSelectionRange(pos, pos); } catch { }
    }
  }
  return depurado;
}
const LETRAS_Y_ESPACIOS = /^[\p{L} ]+$/u;
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const CURP = /^[A-Z][AEIOUX][A-Z]{2}[0-9]{6}[HM](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9][0-9]$/;
const RFC = /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/;
const DIEZ_DIGITOS = /^[0-9]{10}$/;
const CINCO_DIGITOS = /^[0-9]{5}$/;
const NUMERO_DOMICILIO = /^[0-9]+[A-Z]?$/;
const INGRESO = /^\d{1,13}(\.\d{1,2})?$/;
const ESPACIO_O_CONTROL = /[\s\p{Z}\p{Cc}]/u;
const MAYUSCULA = /\p{Lu}/u;
const MINUSCULA = /\p{Ll}/u;
const LETRA_O_DIGITO = /[\p{L}\p{Nd}]/u;
const CORREO = /^[^\s@]+@[^\s@]+$/;
export const CORREO_MAX = 100;

function nombrePropio(raw, { etiqueta, min, max, obligatorio }) {
  const v = Normalizador.texto(raw);
  if (v.length === 0) return obligatorio ? `El ${etiqueta} es obligatorio` : null;
  const len = [...v].length;
  if (len < min || len > max) return `El ${etiqueta} debe tener entre ${min} y ${max} caracteres`;
  if (!LETRAS_Y_ESPACIOS.test(v)) return `El ${etiqueta} solo puede contener letras y espacios`;
  return null;
}

function textoLibre(raw, { etiqueta, max, obligatorio, femenino = false }) {
  const v = Normalizador.texto(raw);
  if (v.length === 0) {
    if (!obligatorio) return null;
    return `${etiqueta} es obligatori${femenino ? 'a' : 'o'}`;
  }
  if ([...v].length > max) return `${etiqueta} no debe exceder ${max} caracteres`;
  return null;
}

/** Interpreta `YYYY-MM-DD` como fecha real sin hora; `null` si no lo es. */
export function parseFecha(raw) {
  const v = String(raw ?? '').trim();
  if (!FECHA_ISO.test(v)) return null;
  const y = Number(v.slice(0, 4));
  const m = Number(v.slice(5, 7));
  const d = Number(v.slice(8, 10));
  const fecha = new Date(Date.UTC(y, m - 1, d));
  if (fecha.getUTCFullYear() !== y || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null;
  return { y, m, d };
}

const esBisiesto = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const claveFecha = ({ y, m, d }) => y * 10000 + m * 100 + d;

function fechaIdentificadorValida(aammdd) {
  const y = 2000 + Number(aammdd.slice(0, 2));
  const m = Number(aammdd.slice(2, 4));
  const d = Number(aammdd.slice(4, 6));
  const fecha = new Date(Date.UTC(y, m - 1, d));
  return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

export function hoyLocal(ahora = new Date()) {
  return { y: ahora.getFullYear(), m: ahora.getMonth() + 1, d: ahora.getDate() };
}

export const Validadores = {
  nombre: (raw) => nombrePropio(raw, { etiqueta: 'nombre', min: 3, max: 38, obligatorio: true }),
  segundoNombre: (raw) => nombrePropio(raw, { etiqueta: 'segundo nombre', min: 3, max: 38, obligatorio: false }),
  apellidoPaterno: (raw) => nombrePropio(raw, { etiqueta: 'apellido paterno', min: 2, max: 50, obligatorio: true }),
  apellidoMaterno: (raw) => nombrePropio(raw, { etiqueta: 'apellido materno', min: 2, max: 50, obligatorio: true }),

  /** Fecha real pasada y mayoría de edad (29-feb cumple el 28 en años no bisiestos). */
  fechaNacimiento(raw, hoy = hoyLocal()) {
    const v = String(raw ?? '').trim();
    if (!v) return 'La fecha de nacimiento es obligatoria';
    const fecha = parseFecha(v);
    if (!fecha) return 'Ingresa una fecha real con formato AAAA-MM-DD';
    if (claveFecha(fecha) >= claveFecha(hoy)) return 'La fecha de nacimiento debe ser una fecha pasada';
    const anio = fecha.y + EDAD_MINIMA;
    const dia = fecha.m === 2 && fecha.d === 29 && !esBisiesto(anio) ? 28 : fecha.d;
    if (claveFecha({ y: anio, m: fecha.m, d: dia }) > claveFecha(hoy)) {
      return `Debes tener al menos ${EDAD_MINIMA} años`;
    }
    return null;
  },

  curp(raw) {
    const v = Normalizador.curp(raw);
    if (!v) return 'La CURP es obligatoria';
    if (!CURP.test(v)) return 'La CURP no tiene un formato válido';
    if (!fechaIdentificadorValida(v.slice(4, 10))) return 'La CURP contiene una fecha inválida';
    return null;
  },

  rfc(raw) {
    const v = Normalizador.rfc(raw);
    if (!v) return 'El RFC es obligatorio';
    if (!RFC.test(v)) return 'El RFC no tiene un formato válido';
    if (!fechaIdentificadorValida(v.slice(v.length - 9, v.length - 3))) return 'El RFC contiene una fecha inválida';
    return null;
  },

  seleccion(idTexto, opcionesValidas, { etiqueta, articulo = 'el' }) {
    const texto = String(idTexto ?? '').trim();
    const id = /^\d+$/.test(texto) ? Number(texto) : null;
    if (id === null) return `Selecciona ${articulo} ${etiqueta}`;
    if (!opcionesValidas.includes(id)) return `Selecciona una opción válida de ${etiqueta}`;
    return null;
  },

  correoElectronico(raw) {
    const v = Normalizador.correo(raw);
    if (!v) return 'El correo electrónico es obligatorio';
    if (v.length > CORREO_MAX) return `El correo no puede superar ${CORREO_MAX} caracteres`;
    if (!CORREO.test(v)) return 'Ingresa un correo electrónico válido';
    return null;
  },

  telefonoMovil(raw) {
    const v = Normalizador.texto(raw);
    if (!v) return 'El teléfono móvil es obligatorio';
    if (!DIEZ_DIGITOS.test(v)) return 'El teléfono móvil debe contener exactamente 10 dígitos';
    return null;
  },

  telefonoAlternativo(raw) {
    const v = Normalizador.texto(raw);
    if (!v) return null;
    if (!DIEZ_DIGITOS.test(v)) return 'El teléfono alternativo debe contener exactamente 10 dígitos';
    return null;
  },

  codigoPostal(raw) {
    const v = Normalizador.texto(raw);
    if (!v) return 'El código postal es obligatorio';
    if (!CINCO_DIGITOS.test(v)) return 'El código postal debe contener exactamente 5 dígitos';
    return null;
  },

  calle: (raw) => textoLibre(raw, { etiqueta: 'La calle', max: 100, obligatorio: true, femenino: true }),
  numeroExterior(raw) {
    const v = Normalizador.texto(raw).toUpperCase();
    if (!v) return 'El número exterior es obligatorio';
    if ([...v].length > 20) return 'El número exterior no debe exceder 20 caracteres';
    if (!NUMERO_DOMICILIO.test(v)) return 'Escribe solo dígitos y, si corresponde, una letra al final (ej. 843A)';
    return null;
  },
  numeroInterior(raw) {
    const v = Normalizador.texto(raw).toUpperCase();
    if (!v) return null;
    if ([...v].length > 20) return 'El número interior no debe exceder 20 caracteres';
    if (!NUMERO_DOMICILIO.test(v)) return 'Escribe solo dígitos y, si corresponde, una letra al final (ej. 843A)';
    return null;
  },
  ocupacion: (raw) => textoLibre(raw, { etiqueta: 'La ocupación', max: 100, obligatorio: true, femenino: true }),
  empresa: (raw) => textoLibre(raw, { etiqueta: 'La empresa', max: 100, obligatorio: false, femenino: true }),

  /** Ingreso en centavos enteros o `null` si el texto no es un importe válido. */
  parseIngresoCentavos(raw) {
    const v = String(raw ?? '').trim();
    if (!INGRESO.test(v)) return null;
    const [enteros, dec = ''] = v.split('.');
    return Number(enteros) * 100 + Number(dec.padEnd(2, '0'));
  },

  ingresoMensual(raw) {
    const v = String(raw ?? '').trim().replace(',', '.');
    if (!v) return 'El ingreso mensual es obligatorio';
    const centavos = Validadores.parseIngresoCentavos(v);
    if (centavos === null) return 'Usa solo números, hasta 13 enteros y 2 decimales (ej. 12500.50)';
    if (centavos <= 0) return 'El ingreso mensual debe ser mayor a cero';
    return null;
  },

  /** `rango === undefined` = formulario sin tabulador (compatibilidad); '' = falta elegirlo. */
  rangoIngreso(ocupacion, rango) {
    if (rango === undefined) return null;
    if (!String(ocupacion ?? '').trim()) return 'Primero elige tu ocupación';
    if (!rango) return 'Selecciona un rango de ingreso mensual';
    return rangoPorId(ocupacion, rango) ? null : 'Ese rango no corresponde a la ocupación elegida';
  },

  /** Política real de `PasswordValidator`. No recorta ni altera la contraseña. */
  password(valor) {
    const p = String(valor ?? '');
    if (!p) return 'La contraseña es obligatoria';
    const caracteres = [...p];
    if (caracteres.length < PASSWORD_MIN_CHARS) return `La contraseña debe tener al menos ${PASSWORD_MIN_CHARS} caracteres`;
    if (new TextEncoder().encode(p).length > PASSWORD_MAX_BYTES) {
      return `La contraseña no puede superar ${PASSWORD_MAX_BYTES} bytes (UTF-8)`;
    }
    if (caracteres.some((c) => ESPACIO_O_CONTROL.test(c))) return 'La contraseña no puede contener espacios ni caracteres de control';
    if (!caracteres.some((c) => MAYUSCULA.test(c))) return 'La contraseña debe incluir una mayúscula';
    if (!caracteres.some((c) => MINUSCULA.test(c))) return 'La contraseña debe incluir una minúscula';
    if (!caracteres.some((c) => /^[0-9]$/.test(c))) return 'La contraseña debe incluir un número';
    if (caracteres.every((c) => LETRA_O_DIGITO.test(c))) return 'La contraseña debe incluir un carácter especial';
    return null;
  },

  confirmacionPassword(password, confirmacion) {
    if (!confirmacion) return 'Confirma tu contraseña';
    if (password !== confirmacion) return 'Las contraseñas no coinciden';
    return null;
  },
};

/**
 * Valida los campos de un paso. `valores` son los textos tal como se escribieron;
 * `catalogos` = { sexos, nacionalidades, estadosCiviles, paises, asentamientos } con arreglos de {id}.
 * Devuelve { campo: mensaje } solo con los campos inválidos.
 */
export function validarPaso(paso, valores, catalogos = {}, hoy = hoyLocal()) {
  const ids = (lista) => (lista || []).map((o) => o.id);
  const v = valores;
  const reglas = {
    estadoNacimiento: () => v.estadoNacimiento ? Validadores.seleccion(v.estadoNacimiento, ids(catalogos.entidadesNacimiento), { etiqueta: 'entidad de nacimiento', articulo: 'la' }) : null,
    nombre: () => Validadores.nombre(v.nombre),
    segundoNombre: () => Validadores.segundoNombre(v.segundoNombre),
    apellidoPaterno: () => Validadores.apellidoPaterno(v.apellidoPaterno),
    apellidoMaterno: () => Validadores.apellidoMaterno(v.apellidoMaterno),
    fechaNacimiento: () => Validadores.fechaNacimiento(v.fechaNacimiento, hoy),
    curp: () => Validadores.curp(v.curp),
    rfc: () => Validadores.rfc(v.rfc),
    sexoId: () => Validadores.seleccion(v.sexoId, ids(catalogos.sexos), { etiqueta: 'sexo' }),
    nacionalidadId: () => Validadores.seleccion(v.nacionalidadId, ids(catalogos.nacionalidades), { etiqueta: 'nacionalidad', articulo: 'la' }),
    estadoCivilId: () => Validadores.seleccion(v.estadoCivilId, ids(catalogos.estadosCiviles), { etiqueta: 'estado civil', articulo: 'el' }),
    correoElectronico: () => Validadores.correoElectronico(v.correoElectronico),
    telefonoMovil: () => Validadores.telefonoMovil(v.telefonoMovil),
    telefonoAlternativo: () => Validadores.telefonoAlternativo(v.telefonoAlternativo),
    paisId: () => Validadores.seleccion(v.paisId, ids(catalogos.paises), { etiqueta: 'país', articulo: 'el' }),
    codigoPostal: () => Validadores.codigoPostal(v.codigoPostal),
    asentamientoId: () => Validadores.seleccion(v.asentamientoId, ids(catalogos.asentamientos), { etiqueta: 'colonia', articulo: 'la' }),
    calle: () => Validadores.calle(v.calle),
    numeroExterior: () => Validadores.numeroExterior(v.numeroExterior),
    numeroInterior: () => Validadores.numeroInterior(v.numeroInterior),
    ocupacion: () => Validadores.ocupacion(v.ocupacion),
    empresa: () => Validadores.empresa(v.empresa),
    ingresoMensual: () => Validadores.ingresoMensual(v.ingresoMensual),
    password: () => Validadores.password(v.password),
    confirmacionPassword: () => Validadores.confirmacionPassword(v.password, v.confirmacionPassword),
  };
  const errores = {};
  for (const campo of camposDelPaso(paso)) {
    const msg = reglas[campo]();
    if (msg) errores[campo] = msg;
  }
  return errores;
}

/**
 * Cuerpo de `POST /clientes`. Opcionales vacíos NO se serializan (el backend rechaza
 * cadenas vacías en segundoNombre/telefonoAlternativo). La contraseña se envía tal cual
 * se escribió y la confirmación nunca viaja.
 */
export function construirSolicitudRegistro(v) {
  const segundoNombre = Normalizador.opcional(v.segundoNombre);
  const telefonoAlternativo = Normalizador.opcional(v.telefonoAlternativo);
  const numeroInterior = Normalizador.opcional(v.numeroInterior);
  const centavos = Validadores.parseIngresoCentavos(v.ingresoMensual);
  return {
    nombre: Normalizador.texto(v.nombre),
    ...(segundoNombre !== null ? { segundoNombre } : {}),
    apellidoPaterno: Normalizador.texto(v.apellidoPaterno),
    apellidoMaterno: Normalizador.texto(v.apellidoMaterno),
    fechaNacimiento: String(v.fechaNacimiento).trim(),
    curp: Normalizador.curp(v.curp),
    rfc: Normalizador.rfc(v.rfc),
    sexoId: Number(v.sexoId),
    nacionalidadId: Number(v.nacionalidadId),
    estadoCivilId: Number(v.estadoCivilId),
    correoElectronico: Normalizador.correo(v.correoElectronico),
    telefonoMovil: Normalizador.texto(v.telefonoMovil),
    ...(telefonoAlternativo !== null ? { telefonoAlternativo } : {}),
    domicilio: {
      calle: Normalizador.texto(v.calle),
      numeroExterior: Normalizador.texto(v.numeroExterior),
      ...(numeroInterior !== null ? { numeroInterior } : {}),
      asentamientoId: Number(v.asentamientoId),
      codigoPostal: Normalizador.texto(v.codigoPostal),
      paisId: Number(v.paisId),
    },
    informacionLaboral: {
      ocupacion: Normalizador.texto(v.ocupacion),
      empresa: Normalizador.opcional(v.empresa),
      // El backend exige un número JSON; ≤15 cifras significativas no pierde precisión.
      ingresoMensual: centavos / 100,
    },
    password: String(v.password ?? ''),
  };
}

/** Clasifica el resultado de `POST /clientes` (sin reintentos automáticos: no es idempotente). */
export function clasificarErrorRegistro(err, { edicion = false } = {}) {
  const sinRespuesta = !err || err.isNetworkError || err.statusCode === 0;
  const s = err?.statusCode;
  if (err?.codigo === 'CONFLICTO_VERSION') return {
    kind: 'version', tone: 'pending', title: 'El expediente cambió',
    description: 'Otra persona guardó cambios. Sal del formulario y consulta el expediente actualizado antes de editar de nuevo.',
  };
  if (edicion && (sinRespuesta || s >= 500)) return {
    kind: 'no-confirmado', tone: 'network', title: 'No confirmamos la actualización',
    description: 'Consulta de nuevo el expediente para comprobar si se guardaron los cambios. No los reenviaremos automáticamente.',
  };
  if (sinRespuesta || s === 502 || s === 503 || s === 504 || (err?.codigo === 'RESPUESTA_INVALIDA' && s >= 500)) {
    return {
      kind: 'no-confirmado',
      tone: 'network',
      title: 'No pudimos confirmar el resultado',
      description:
        'No sabemos si tu cuenta llegó a crearse. Tus datos se conservan en pantalla. Intenta iniciar sesión con tu correo y contraseña; si no puedes entrar, vuelve a enviar el formulario.',
    };
  }
  if (s === 409) {
    return {
      kind: 'duplicado',
      tone: 'rejected',
      title: 'No pudimos crear la cuenta con estos datos',
      description: 'Revisa los datos marcados. Si ya tienes una cuenta, inicia sesión.',
    };
  }
  if (s === 400 || s === 422) {
    return { kind: 'validacion', tone: 'rejected', title: 'Revisa los datos', description: 'Alguno de los datos no es válido.' };
  }
  return {
    kind: 'desconocido',
    tone: 'rejected',
    title: 'No se pudo completar la operación',
    description: 'No fue posible completar esta solicitud. Inténtalo de nuevo más tarde.',
  };
}

/** Lecturas públicas previas (catálogos / CP): nunca cierran sesión ni insinúan alta creada. */
export function clasificarErrorConsultaPublica(err) {
  if (err?.isNetworkError || err?.statusCode === 0) {
    return { tone: 'network', title: 'Sin comunicación', description: 'No pudimos cargar estas opciones. Revisa tu conexión e inténtalo de nuevo.' };
  }
  return { tone: 'rejected', title: 'No se pudo cargar la información', description: 'No fue posible cargar estas opciones. Inténtalo de nuevo.' };
}
