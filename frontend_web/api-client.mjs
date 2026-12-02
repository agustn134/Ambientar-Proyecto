import { PRINCIPAL_BASE_URL, entornoDeBaseUrl } from './environments.mjs';

export const DEFAULT_PUBLIC_API_BASE_URL = PRINCIPAL_BASE_URL;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const UNSUPPORTED_SYNC_ROUTES = new Set([
  '/api/gestopago/productos/sincronizar',
  '/api/gestopago/productos/forzar-sincronizacion',
  '/api/gestopago/productos/consultar-externo',
]);

/**
 * Redactor defensivo para trazas y mensajes de error del cliente Web.
 */
export const GpagoLogRedactor = {
  redact(input) {
    if (input === null || input === undefined) return '';
    let sanitized = String(input);
    if (!sanitized) return sanitized;
    sanitized = sanitized.replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]');
    sanitized = sanitized.replace(/eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, '[JWT_REDACTED]');
    sanitized = sanitized.replace(
      /"(password|accessToken|codigoOtp|tokenConfirmacion|telefono|referencia|numeroCuenta)"\s*:\s*"[^"]*"/gi,
      (_, field) => `"${field}":"[REDACTED]"`,
    );
    sanitized = sanitized.replace(
      /\b(password|accessToken|codigoOtp|tokenConfirmacion|telefono|referencia|numeroCuenta)\s*[=:]\s*([^\s,;]+)/gi,
      (_, field) => `${field}=[REDACTED]`,
    );
    sanitized = sanitized.replace(/\b\d{10,20}\b/g, '[DIGITS_REDACTED]');
    return sanitized;
  },
};

export class GpagoWebApiException extends Error {
  constructor({
    statusCode = 0,
    codigo = 'ERROR_HTTP',
    mensaje = 'No fue posible completar la solicitud.',
    errores = [],
    conflictoSesion = null,
    isNetworkError = false,
  }) {
    super(GpagoLogRedactor.redact(mensaje));
    this.name = 'GpagoWebApiException';
    this.statusCode = statusCode;
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.errores = Array.isArray(errores) ? errores : [];
    this.conflictoSesion = conflictoSesion;
    this.isNetworkError = Boolean(isNetworkError);
  }

  get esNoAutenticado() {
    return this.statusCode === 401 && !this.isNetworkError;
  }

  get esConflictoSesion() {
    return this.statusCode === 409 && this.codigo === 'CONFLICTO_SESION_ACTIVA';
  }

  get esOtpExpirado() {
    return this.codigo === 'OTP_EXPIRADO';
  }

  get esOtpBloqueado() {
    return this.codigo === 'OTP_BLOQUEADO';
  }

  toString() {
    return `GpagoWebApiException(${this.statusCode}, ${GpagoLogRedactor.redact(this.codigo)}, ${GpagoLogRedactor.redact(this.mensaje)})`;
  }
}

/**
 * Exige HTTPS fuera de loopback local de desarrollo; rechaza credenciales incrustadas.
 */
export function validateSecureBaseUri(rawBaseUrl, { allowLoopbackHttp = true } = {}) {
  const normalized = String(rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (!normalized) {
    throw new TypeError('La URL del servidor GPago es obligatoria.');
  }
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new TypeError('La URL del servidor GPago no tiene un formato válido.');
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    throw new TypeError('La URL base debe incluir host válido sin credenciales incrustadas.');
  }
  const protocol = parsed.protocol.toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  if (protocol === 'https:') {
    return parsed.toString().replace(/\/+$/, '');
  }
  if (protocol === 'http:' && allowLoopbackHttp && isLoopback) {
    return parsed.toString().replace(/\/+$/, '');
  }
  throw new TypeError('Por seguridad financiera solo se permite transporte HTTPS fuera de loopback local.');
}

export function createUuidV4(cryptoObj = globalThis.crypto) {
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function formatMxn(monto) {
  const value = Number(monto || 0);
  const negative = value < 0;
  const [intPart, decPart] = Math.abs(value).toFixed(2).split('.');
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}$${formatted}.${decPart} MXN`;
}

export function formatServerTimestamp(raw) {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(parsed);
}

export function maskAccount(numero) {
  const clean = String(numero || '').trim();
  if (clean.length <= 4) return clean;
  return `**** ${clean.slice(-4)}`;
}

export function agruparCatalogoPorCategoria(productos) {
  const groups = new Map();
  for (const item of productos || []) {
    const key = item.idCatTipoServicio ?? 'SIN_CATEGORIA';
    if (!groups.has(key)) {
      groups.set(key, {
        idCatTipoServicio: item.idCatTipoServicio ?? null,
        etiqueta:
          item.idCatTipoServicio !== null && item.idCatTipoServicio !== undefined
            ? `Categoría #${item.idCatTipoServicio}`
            : 'Sin categoría',
        productos: [],
      });
    }
    groups.get(key).productos.push(item);
  }
  return Array.from(groups.values());
}

/** Conserva solo campos conocidos; nunca propaga respuestas crudas del proveedor. */
export function normalizarOperacionHistorial(item) {
  const texto = (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);
  return {
    id: item?.id,
    cuentaId: item?.cuentaId,
    idServicio: item?.idServicio,
    servicio: texto(item?.servicio),
    idProducto: item?.idProducto,
    simulado: item?.simulado === true,
    estadoCorreo: texto(item?.estadoCorreo),
    producto: texto(item?.producto),
    monto: item?.monto,
    estado: String(item?.estado || '').toUpperCase(),
    referenciaInternaUpc: texto(item?.referenciaInternaUpc),
    referenciaEnmascarada: texto(item?.referenciaEnmascarada),
    folioExternoDisponible: texto(item?.folioProveedorIdTx),
    tipoDocumento: texto(item?.tipoDocumento),
    leyenda: texto(item?.leyenda),
    leyendaProducto: texto(item?.leyendaProducto),
    codigoProveedor: texto(item?.codigoProveedor),
    requiereRevisionManual: item?.requiereRevisionManual === true,
    creadoEn: item?.creadoEn ?? null,
    capturadoEn: item?.capturadoEn ?? null,
    actualizadoEn: item?.actualizadoEn ?? null,
  };
}

export class GpagoWebApiClient {
  constructor({
    baseUrl = DEFAULT_PUBLIC_API_BASE_URL,
    fetchImpl = globalThis.fetch?.bind(globalThis),
    plataforma = 'WEB',
    allowLoopbackHttp = true,
    timeoutMs = 15000,
  } = {}) {
    this.baseUrl = validateSecureBaseUri(baseUrl, { allowLoopbackHttp });
    this.fetchImpl = fetchImpl;
    this.plataforma = plataforma;
    this.timeoutMs = timeoutMs;
  }

  setBaseUrl(newBaseUrl, { allowLoopbackHttp = true } = {}) {
    this.baseUrl = validateSecureBaseUri(newBaseUrl, { allowLoopbackHttp });
  }

  async iniciarLogin({ correo, password }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/auth/login',
      body: {
        correo: String(correo || '').trim(),
        password: String(password || ''),
        plataforma: this.plataforma,
      },
    });
    return env.datos;
  }

  async verificarOtp({ desafioId, codigoOtp }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/auth/otp/verificar',
      body: {
        desafioId,
        codigoOtp: String(codigoOtp || '').trim(),
        plataforma: this.plataforma,
      },
    });
    return env.datos;
  }

  async reenviarOtp({ desafioId }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/auth/otp/reenviar',
      body: { desafioId },
    });
    return env.datos;
  }

  async reemplazarSesion({ desafioId, tokenConfirmacion, confirmarCierre = true }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/auth/sesion/reemplazar',
      body: {
        desafioId,
        tokenConfirmacion,
        confirmarCierre,
      },
    });
    return env.datos;
  }

  async logout({ accessToken }) {
    await this.#requestEnvelope({
      method: 'POST',
      path: '/auth/logout',
      accessToken,
    });
  }

  async consultarPerfilAuth({ accessToken }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: '/auth/me',
      accessToken,
    });
    return env.datos;
  }

  async consultarClientePropio({ accessToken }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: '/clientes/me',
      accessToken,
    });
    return env.datos?.cliente ?? env.datos;
  }

  async consultarDisponibilidadCorreo({correo}) {
    const r=await this.#requestEnvelope({method:'POST',path:'/clientes/correo-disponible',body:{correo}});
    return r.datos?.disponible === true;
  }

  async consultarCuentasPropias({ accessToken }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: '/cuentas/me',
      accessToken,
    });
    const cuentas = Array.isArray(env.datos) ? env.datos : [];
    if(!this.esSimulacion) return cuentas;
    return Promise.all(cuentas.map(async c => ({...c,saldo:(await this.consultarSaldoFinanciero({accessToken,cuentaId:c.cuentaId})).contabilizado,simulado:true})));
  }

  get esSimulacion() { return entornoDeBaseUrl(this.baseUrl) === 'simulacion'; }

  async consultarCatalogoProductos({ accessToken }) {
    if (this.esSimulacion) {
      const env = await this.#requestEnvelope({method:'GET',path:'/api/simulacion/productos',accessToken});
      return (Array.isArray(env.datos) ? env.datos : []).map(p => ({...p, activo:true, simulado:true,
        precio:Number(p.minimo) === Number(p.maximo) ? Number(p.minimo) : null,
        reglasCompra:p.reglasCompra ?? {habilitado:true,destino:p.requiereReferencia ? 'REFERENCIA' : 'TELEFONO',requiereReferencia:p.requiereReferencia,
          referenciaMinima:4,referenciaMaxima:20,montoMinimo:p.minimo,montoMaximo:p.maximo,
          montoFijo:Number(p.minimo) === Number(p.maximo) ? Number(p.minimo) : null}}));
    }
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: '/api/gestopago/productos',
      accessToken,
    });
    return Array.isArray(env.datos) ? env.datos : [];
  }

  async validarPagoLocal({ accessToken, pago }) {
    // The simulation endpoint validates atomically on creation, not through the real provider contract.
    if(this.esSimulacion) {
      try { return (await this.#requestEnvelope({method:'POST',path:'/api/simulacion/pagos/validar',accessToken,body:pago})).datos; }
      catch (err) {
        // Despliegues anteriores de la simulación no exponen /pagos/validar (404/405): la validación definitiva ocurre al confirmar.
        if (err?.statusCode === 404 || err?.statusCode === 405) return {contratoLocalValido:true, simulado:true, validacionDefinitivaAlConfirmar:true};
        throw err;
      }
    }
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/api/gestopago/pagos/validar',
      accessToken,
      body: pago,
    });
    return env.datos;
  }

  async crearPagoIdempotente({ accessToken, idempotencyKey, solicitud }) {
    if(this.esSimulacion) {
      const env=await this.#requestEnvelope({method:'POST',path:'/api/simulacion/pagos',accessToken,
        extraHeaders:{'Idempotency-Key':idempotencyKey},body:{...solicitud,escenario:'EXITO'}});
      return env.datos;
    }
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/api/gestopago/pagos',
      accessToken,
      extraHeaders: { 'Idempotency-Key': idempotencyKey },
      body: solicitud,
    });
    return {
      ...env.datos,
      serverTimestamp: env.timestamp || null,
      serverMessage: env.mensaje || null,
    };
  }

  async procesarPagoSimulado({accessToken,pagoId}) {
    await this.#requestEnvelope({method:'POST',path:`/api/simulacion/pagos/${encodeURIComponent(pagoId)}/procesar`,accessToken});
    return this.consultarPago({accessToken,pagoId});
  }
  async consultarPago({ accessToken, pagoId }) {
    if(this.esSimulacion) return this.consultarDetalleHistorialPago({accessToken,pagoId});
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `/api/gestopago/pagos/${encodeURIComponent(pagoId)}`,
      accessToken,
    });
    return {
      ...env.datos,
      serverTimestamp: env.timestamp || null,
      serverMessage: env.mensaje || null,
    };
  }

  async conciliarPago({ accessToken, pagoId }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: `${this.esSimulacion ? '/api/simulacion' : '/api/gestopago'}/pagos/${encodeURIComponent(pagoId)}/conciliar`,
      accessToken,
    });
    return {
      ...env.datos,
      serverTimestamp: env.timestamp || null,
      serverMessage: env.mensaje || null,
    };
  }

  async consultarSaldoFinanciero({ accessToken, cuentaId }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `${this.esSimulacion ? '/api/simulacion' : '/api/gestopago'}/cuentas/${encodeURIComponent(cuentaId)}/saldo`,
      accessToken,
    });
    return env.datos;
  }

  /**
   * Historial propio en cualquier estado. `estado`: CAPTURED | FAILED | UNKNOWN | PENDIENTE (reservada, en proceso o incierta).
   * `desde`/`hasta`: AAAA-MM-DD. El servidor filtra por propietario; aquí no se descarta ningún estado.
   */
  async consultarHistorialPagos({ accessToken, page = 0, size = 10, estado = null, desde = null, hasta = null }) {
    const query = new URLSearchParams({ page: String(Number(page)), size: String(Number(size)) });
    if (estado) query.set('estado', String(estado));
    if (desde) query.set('desde', String(desde));
    if (hasta) query.set('hasta', String(hasta));
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `${this.esSimulacion ? '/api/simulacion' : '/api/gestopago'}/pagos/historial?${query.toString()}`,
      accessToken,
    });
    const payload = env.datos || {};
    const contenido = (Array.isArray(payload.contenido) ? payload.contenido : []).map(normalizarOperacionHistorial);
    return {
      contenido,
      page: Number(payload.page ?? page),
      size: Number(payload.size ?? size),
      totalElementos: Number(payload.totalElementos ?? contenido.length),
      totalPaginas: Number(payload.totalPaginas ?? 0),
    };
  }

  async consultarDetalleHistorialPago({ accessToken, pagoId }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `${this.esSimulacion ? '/api/simulacion' : '/api/gestopago'}/pagos/historial/${encodeURIComponent(pagoId)}`,
      accessToken,
    });
    if (!env.datos || typeof env.datos !== 'object') {
      throw new GpagoWebApiException({
        statusCode: 404,
        codigo: 'RECURSO_NO_ENCONTRADO',
        mensaje: 'La constancia solicitada no existe.',
      });
    }
    return normalizarOperacionHistorial(env.datos);
  }

  /** Recuperación de solo lectura cuando se perdió la respuesta del POST. 404 = nunca se registró. */
  async consultarPagoPorClave({ accessToken, idempotencyKey }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: this.esSimulacion ? '/api/simulacion/pagos/por-clave' : '/api/gestopago/pagos/por-clave',
      accessToken,
      extraHeaders: { 'Idempotency-Key': idempotencyKey },
    });
    return { ...env.datos, serverTimestamp: env.timestamp || null, serverMessage: env.mensaje || null };
  }

  /** Búsqueda de clientes para el flujo de fondeo (solo EJECUTIVO con permiso explícito). */
  async buscarClientesEjecutivo({ accessToken, filtro = {} }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/clientes/listar',
      accessToken,
      body: { page: 0, size: 10, ordenarPor: 'id', direccion: 'ASC', ...filtro },
    });
    const payload = env.datos || {};
    return {
      contenido: Array.isArray(payload.contenido) ? payload.contenido : [],
      page: Number(payload.page ?? 0),
      size: Number(payload.size ?? 10),
      totalElementos: Number(payload.totalElementos ?? 0),
      totalPaginas: Number(payload.totalPaginas ?? 0),
    };
  }

  /** Cuentas activas o no de un cliente localizado por el ejecutivo (vista administrativa). */
  async consultarCuentasDeClienteEjecutivo({ accessToken, clienteId }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/clientes/cuentas',
      accessToken,
      body: { id: clienteId },
    });
    return Array.isArray(env.datos) ? env.datos : [];
  }

  /**
   * Registra un abono administrativo de demostración. Idempotente por clave: repetir la misma
   * clave con el mismo contenido devuelve el mismo folio; con contenido distinto, 409.
   */
  async registrarAbonoDemo({ accessToken, idempotencyKey, cuentaId, monto, motivo, referencia, cuentaPropia = false }) {
    if (this.esSimulacion) {
      // En simulación no existe /ejecutivo/abonos: el saldo ficticio vive en /api/simulacion.
      const ruta = cuentaPropia ? `/api/simulacion/cuentas/${cuentaId}/fondear` : `/api/simulacion/ejecutivo/cuentas/${cuentaId}/fondear`;
      const sim = await this.#requestEnvelope({ method: 'POST', path: ruta, accessToken, body: { monto: Number(monto) } });
      const datos = sim.datos ?? {};
      const saldo = datos.saldo ?? datos;
      return {
        folio: datos.folio != null ? String(datos.folio) : 'No aplica (simulación)',
        origen: 'SIMULACION', monto: Number(monto), motivo, referenciaEnmascarada: null,
        saldoDisponible: saldo.disponible, creadoEnServidor: null, simulado: true,
        leyenda: 'Abono ficticio de simulación · no es un depósito real ni se envía a GestoPago',
      };
    }
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/ejecutivo/abonos',
      accessToken,
      extraHeaders: { 'Idempotency-Key': idempotencyKey },
      body: { cuentaId, monto, motivo, ...(referencia ? { referencia } : {}) },
    });
    return env.datos;
  }

  /** Vista del ejecutivo de un abono ya registrado (constancia). */
  async consultarAbonoComoEjecutivo({ accessToken, folio }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `/ejecutivo/abonos/${encodeURIComponent(folio)}`,
      accessToken,
    });
    return env.datos;
  }

  /** Abonos propios del cliente autenticado, paginados. */
  async listarAbonosPropios({ accessToken, page = 0, size = 10 }) {
    // La simulación no tiene /abonos/me: sin historial de abonos propio, no se inventa ninguno.
    if (this.esSimulacion) return { contenido: [], page: 0, size: Number(size), totalElementos: 0, totalPaginas: 0 };
    const query = new URLSearchParams({ page: String(Number(page)), size: String(Number(size)) });
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `/abonos/me?${query.toString()}`,
      accessToken,
    });
    const payload = env.datos || {};
    return {
      contenido: Array.isArray(payload.contenido) ? payload.contenido : [],
      page: Number(payload.page ?? page),
      size: Number(payload.size ?? size),
      totalElementos: Number(payload.totalElementos ?? 0),
      totalPaginas: Number(payload.totalPaginas ?? 0),
    };
  }

  /** Detalle de un abono propio (vista del cliente dueño de la cuenta). */
  async consultarAbonoPropio({ accessToken, folio }) {
    const env = await this.#requestEnvelope({
      method: 'GET',
      path: `/abonos/${encodeURIComponent(folio)}`,
      accessToken,
    });
    return env.datos;
  }

  // ---- Administración de clientes y usuarios (Unidad II, Tarea 3) ----

  /** Perfil propio (rol + los 5 permisos administrativos), nunca contraseña/hash/OTP/tokens. */
  async consultarUsuarioPropio({ accessToken }) {
    const env = await this.#requestEnvelope({ method: 'GET', path: '/usuarios/me', accessToken });
    return env.datos;
  }

  /** Detalle de un cliente localizado por el ejecutivo (para editar). Igual autorización que /clientes/consultar. */
  async consultarClienteEjecutivo({ accessToken, clienteId }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/clientes/consultar',
      accessToken,
      body: { id: clienteId },
    });
    return env.datos;
  }

  async buscarCuentasEjecutivo({accessToken, filtro}) {
    const env=await this.#requestEnvelope({method:'POST',path:'/cuentas/listar',accessToken,body:filtro});
    return env.datos;
  }

  /**
   * Actualiza los datos editables de un cliente. `version` debe ser la que se leyó al
   * consultar; si otro ejecutivo ya lo editó, el servidor responde 409 CONFLICTO_VERSION
   * y hay que volver a consultar antes de reintentar.
   */
  async actualizarCliente({ accessToken, clienteId, datos }) {
    const env = await this.#requestEnvelope({
      method: 'PUT',
      path: '/clientes',
      accessToken,
      body: { id: clienteId, datos },
    });
    return env.datos;
  }

  async desactivarCliente({ accessToken, clienteId }) {
    await this.#requestEnvelope({ method: 'DELETE', path: '/clientes', accessToken, body: { id: clienteId } });
  }

  async reactivarCliente({ accessToken, clienteId }) {
    await this.#requestEnvelope({ method: 'POST', path: '/clientes/reactivar', accessToken, body: { id: clienteId } });
  }

  /** Búsqueda paginada de usuarios (solo EJECUTIVO ve a todos; un CLIENTE solo se ve a sí mismo). */
  async buscarUsuarios({ accessToken, filtro = {} }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/usuarios/buscar',
      accessToken,
      body: { page: 0, size: 20, ...filtro },
    });
    const payload = env.datos || {};
    return {
      contenido: Array.isArray(payload.contenido) ? payload.contenido : [],
      page: Number(payload.page ?? 0),
      size: Number(payload.size ?? 20),
      totalElementos: Number(payload.totalElementos ?? 0),
      totalPaginas: Number(payload.totalPaginas ?? 0),
    };
  }

  /**
   * Reemplaza el rol y los 5 permisos administrativos de un usuario (requiere permiso de
   * gestión de roles). Siempre envía el estado COMPLETO deseado: no hay parches parciales.
   */
  async asignarRolPermisos({ accessToken, usuarioId, rol, permisoEdicionClientes, permisoHistorialAjeno,
      permisoFondeoDemo, permisoRestablecimiento, permisoGestionRoles, permisoConsultaClientes = false }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/ejecutivo/usuarios/permisos',
      accessToken,
      body: { usuarioId, rol, permisoEdicionClientes, permisoHistorialAjeno, permisoFondeoDemo, permisoRestablecimiento, permisoGestionRoles, permisoConsultaClientes },
    });
    return env.datos;
  }

  /** El ejecutivo inicia un restablecimiento; nunca recibe el token ni la contraseña nueva. */
  async iniciarRestablecimientoEjecutivo({ accessToken, usuarioId }) {
    await this.#requestEnvelope({ method: 'POST', path: '/ejecutivo/usuarios/restablecimiento', accessToken, body: { usuarioId } });
  }

  /** Autoservicio público "olvidé mi contraseña". Responde igual exista o no la cuenta. */
  async solicitarRestablecimientoPublico({ correo }) {
    await this.#requestEnvelope({ method: 'POST', path: '/auth/restablecimiento/solicitar', body: { correo } });
  }

  /** Completa el restablecimiento con el token recibido por correo y la contraseña nueva. */
  async completarRestablecimientoPublico({ token, passwordNueva }) {
    await this.#requestEnvelope({ method: 'POST', path: '/auth/restablecimiento/completar', body: { token, passwordNueva } });
  }

  /** Historial de pagos de un cliente distinto del propio (requiere permiso específico; queda auditado). */
  async consultarHistorialAjeno({ accessToken, clienteId, page = 0, size = 10, estado, desde, hasta }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/ejecutivo/clientes/historial',
      accessToken,
      body: { clienteId, page, size, ...(estado ? { estado } : {}), ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) },
    });
    const payload = env.datos || {};
    return {
      contenido: Array.isArray(payload.contenido) ? payload.contenido : [],
      page: Number(payload.page ?? page),
      size: Number(payload.size ?? size),
      totalElementos: Number(payload.totalElementos ?? 0),
      totalPaginas: Number(payload.totalPaginas ?? 0),
    };
  }

  /** Revierte (cargo compensatorio) un abono de demostración. Idempotente por clave. */
  async revertirAbonoDemo({ accessToken, idempotencyKey, abonoFolio, motivo }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/ejecutivo/abonos/revertir',
      accessToken,
      extraHeaders: { 'Idempotency-Key': idempotencyKey },
      body: { abonoFolio, motivo },
    });
    return env.datos;
  }

  get entorno() {
    return entornoDeBaseUrl(this.baseUrl);
  }

  /** Alta pública de cliente. NO es idempotente: el cliente jamás la reenvía solo. */
  async registrarCliente({ solicitud }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/clientes',
      body: solicitud,
    });
    return env.datos;
  }

  /** Catálogos públicos: sexos | nacionalidades | estados-civiles | paises → [{id, descripcion}]. */
  async consultarOpcionesCatalogo({ catalogo }) {
    if (!['sexos', 'nacionalidades', 'estados-civiles', 'paises','entidades-nacimiento','ocupaciones'].includes(catalogo)) {
      throw new TypeError('Catálogo no soportado.');
    }
    const env = await this.#requestEnvelope({ method: 'GET', path: `/catalogos/${catalogo}` });
    const lista = Array.isArray(env.datos) ? env.datos : [];
    return lista.filter((o) => Number.isInteger(o?.id) && typeof o?.descripcion === 'string');
  }

  /** Asentamientos de un código postal de 5 dígitos. */
  async consultarAsentamientos({ codigoPostal }) {
    const env = await this.#requestEnvelope({
      method: 'POST',
      path: '/catalogos/codigos-postales/consultar',
      body: { codigoPostal },
    });
    const lista = Array.isArray(env.datos) ? env.datos : [];
    return lista.filter((a) => Number.isInteger(a?.id) && typeof a?.colonia === 'string');
  }

  async #requestEnvelope({ method, path, body = null, accessToken = null, extraHeaders = {} }) {
    const pathOnly = path.split('?')[0];
    if (UNSUPPORTED_SYNC_ROUTES.has(pathOnly)) {
      throw new GpagoWebApiException({
        statusCode: 403,
        codigo: 'RUTA_OPERATIVA_BLOQUEADA',
        mensaje: 'Las rutas de sincronización sujetas a cuota están prohibidas en clientes.',
      });
    }
    const entorno = entornoDeBaseUrl(this.baseUrl);
    if (entorno === 'simulacion' && pathOnly.startsWith('/api/gestopago/')) {
      throw new GpagoWebApiException({
        statusCode: 403,
        codigo: 'ENTORNO_SIMULACION_BLOQUEADO',
        mensaje:
          'El entorno de simulación no usa los endpoints de pagos reales. La Web no envía operaciones ficticias a /api/gestopago.',
      });
    }
    if (entorno !== 'simulacion' && pathOnly.startsWith('/api/simulacion')) {
      throw new GpagoWebApiException({
        statusCode: 403,
        codigo: 'ENTORNO_PRINCIPAL_BLOQUEADO',
        mensaje: 'Las rutas /api/simulacion solo se usan en el entorno de simulación.',
      });
    }
    if (typeof this.fetchImpl !== 'function') {
      throw new GpagoWebApiException({
        statusCode: 0,
        codigo: 'ERROR_COMUNICACION',
        mensaje: 'El entorno no dispone de cliente HTTP fetch.',
        isNetworkError: true,
      });
    }

    const headers = {
      Accept: 'application/json',
      'X-Client-Platform': this.plataforma,
      'X-Requested-With': 'GPago-Web-PWA',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    };
    if (body !== null) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
    }
    if (accessToken) {
      if (/[\r\n]/.test(accessToken)) {
        throw new GpagoWebApiException({
          statusCode: 401,
          codigo: 'NO_AUTENTICADO',
          mensaje: 'Token de sesión con formato inválido.',
        });
      }
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        credentials: 'omit',
        signal: controller ? controller.signal : undefined,
      });
    } catch {
      throw new GpagoWebApiException({
        statusCode: 0,
        codigo: 'ERROR_COMUNICACION',
        mensaje: 'No se pudo conectar con el servidor GPago. Conserva tu referencia antes de reintentar.',
        isNetworkError: true,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (response.status === 204) {
      return { statusCode: 204, datos: null, timestamp: null, mensaje: null };
    }

    const rawText = await response.text();
    if (response.status === 202 && rawText.trim() === '') {
      return { statusCode: 202, datos: null, timestamp: null, mensaje: null };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new GpagoWebApiException({
        statusCode: response.status,
        codigo: 'RESPUESTA_INVALIDA',
        mensaje: `El servidor devolvió una respuesta ilegible (HTTP ${response.status}).`,
        isNetworkError: response.status === 0 || response.status >= 500,
      });
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new GpagoWebApiException({
        statusCode: response.status,
        codigo: 'RESPUESTA_INVALIDA',
        mensaje: `Estructura JSON inesperada (HTTP ${response.status}).`,
        isNetworkError: response.status === 0 || response.status >= 500,
      });
    }

    if (response.status >= 200 && response.status < 300) {
      return {
        statusCode: response.status,
        datos: Object.prototype.hasOwnProperty.call(parsed, 'datos') ? parsed.datos : parsed,
        timestamp: parsed.timestamp || null,
        mensaje: parsed.mensaje || null,
      };
    }

    const codigo = String(parsed.codigo || 'ERROR_HTTP');
    const mensaje = String(
      parsed.mensaje || `No fue posible completar la solicitud (HTTP ${response.status}).`,
    );
    const errores = Array.isArray(parsed.errores) ? parsed.errores : [];
    const conflictoSesion =
      response.status === 409 && codigo === 'CONFLICTO_SESION_ACTIVA' && parsed.datos && typeof parsed.datos === 'object'
        ? parsed.datos
        : null;

    throw new GpagoWebApiException({
      statusCode: response.status,
      codigo,
      mensaje,
      errores,
      conflictoSesion,
      isNetworkError: false,
    });
  }
}
