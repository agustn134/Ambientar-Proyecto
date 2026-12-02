import { mensajeCliente } from './mensajes-cliente.mjs';
import { FILTROS_INICIALES, filtrarProductos, filtrosActivos, ordenarProductos } from './catalog-filtros.mjs';
import { reglasCompra } from './purchase-rules.mjs';
import {
  DEFAULT_PUBLIC_API_BASE_URL,
  GpagoWebApiClient,
  GpagoWebApiException,
  agruparCatalogoPorCategoria,
  createUuidV4,
  formatMxn,
  formatServerTimestamp,
  maskAccount,
} from './api-client.mjs';
import { WebSecureSessionStore } from './session-store.mjs';
import { entornoDeBaseUrl } from './environments.mjs';
import { GpagoRegistroController } from './registro-controller.mjs';
import { Validadores } from './registro.mjs';

export class GpagoWebController {
  #listeners = new Set();
  #clock;
  #uuidGen;

  constructor({
    apiClient = null,
    sessionStore = null,
    clock = () => Date.now(),
    uuidGen = () => createUuidV4(),
    isOnline = true,
  } = {}) {
    this.api = apiClient || new GpagoWebApiClient({ baseUrl: DEFAULT_PUBLIC_API_BASE_URL });
    this.sessionStore = sessionStore || new WebSecureSessionStore();
    this.#clock = clock;
    this.#uuidGen = uuidGen;

    this.isOnline = isOnline;
    this.stage = 'login'; // 'login' | 'register' | 'otp' | 'conflict' | 'home'
    this.activeTab = 'home'; // 'home' | 'catalog' | 'purchase' | 'history' | 'profile'
    this.registro = new GpagoRegistroController({ api: this.api, notify: () => this.#notify() });
    this.loginEmailPrefill = '';
    this.isBusy = false;
    this.feedback = null; // { tone: 'success'|'rejected'|'pending'|'network', title, description }
    this.sessionExpiredNotice = false;
    this.avisoSesion = null; // { title, description } del diálogo de sesión terminada

    this.desafio = null;
    this.conflicto = null;
    this.session = null;
    this.perfil = null;
    this.cliente = null;
    this.cuentas = [];

    // Catálogo M2
    this.catalog = {
      isLoading: false,
      hasLoaded: false,
      error: null,
      productos: [],
      searchQuery: '',
      page: 0,
      pageSize: 12,
      selectedCategoryId: null,
      filterAll: true,
      precio: 'TODOS',
      destino: 'TODOS',
      soloDisponibles: false,
      orden: 'RELEVANCIA',
      acordeones: { buscar: true, categorias: true, precio: true, tipo: false },
      selectedProduct: null,
      detailId: null, // id de producto cuando se muestra la página de detalle
      detailNotFound: false,
    };

    // Compra M3
    this.purchase = {
      stage: 'capture', // 'capture' | 'review' | 'result'
      producto: null,
      selectedCuentaId: null,
      saldoFinanciero: null,
      isLoadingSaldo: false,
      isSubmitting: false,
      localValidationError: null,
      error: null,
      validacion: null,
      solicitudConfirmada: null,
      idempotencyKey: null,
      operacion: null,
      outcomeKind: null, // 'captured' | 'rejected' | 'pending' | 'uncertain'
      pollAttempts: 0,
      maxPolls: 5,
    };

    // Historial M4
    this.history = {
      isLoading: false,
      hasLoaded: false,
      error: null,
      items: [],
      page: 0,
      size: 10,
      totalElementos: 0,
      totalPaginas: 0,
      isLoadingDetail: false,
      detailError: null,
      selectedDetail: null,
      detailId: null, // id de pago cuando se muestra la página del comprobante
      filtro: { estado: 'TODOS', desde: '', hasta: '' },
    };


    // Fondeo administrativo de demostración M-EXTRA (solo EJECUTIVO con permiso explícito;
    // el backend revalida el permiso en cada petición, la UI nunca es la autorización real).
    this.fondeo = this.#estadoInicialFondeo();

    // Administración de clientes y usuarios (Unidad II, Tarea 3). Mismo principio que
    // fondeo: ocultar la pestaña o el botón nunca sustituye la autorización real, que
    // siempre revalida el backend contra la base de datos en cada petición.
    this.gestion = this.#estadoInicialGestion();
    this.recuperacion = { correo: '', token: '', password: '', confirmar: '', busy: false, mensaje: '', error: '' };

    this.modal = null; // { kind: 'catalog-detail'|'history-detail' }
    this.confirmandoCierre = false; // diálogo de confirmación al cerrar sesión
  }

  #estadoInicialGestion() {
    return {
      stage: 'menu', // 'menu' | 'clientes' | 'detalle-cliente' | 'usuarios' | 'detalle-usuario'
      permisosPropios: null, // UsuarioResponse propio, cargado perezosamente desde /usuarios/me
      isLoadingPermisos: false,
      error: null,
      mensaje: null,
      clientesFiltro: { nombre: '', correo: '', curp: '' },
      clientesResultados: [],
      clientesBusquedaHecha: false,
      isLoadingClientes: false,
      clienteSeleccionado: null, // DetalleCliente completo, incluye version
      isLoadingDetalleCliente: false,
      historial: { isLoading: false, hasLoaded: false, error: null, items: [], page: 0, totalPaginas: 0 },
      usuariosFiltro: { correo: '' },
      usuariosResultados: [],
      usuariosBusquedaHecha: false,
      isLoadingUsuarios: false,
      usuarioSeleccionado: null,
      cuentas: {clienteId:'',items:[],page:0,totalPaginas:0,busy:false,error:null},
      formPermisos: { rol: 'CLIENTE', permisoEdicionClientes: false, permisoHistorialAjeno: false,
          permisoFondeoDemo: false, permisoRestablecimiento: false, permisoGestionRoles: false, permisoConsultaClientes: false },
      isSubmittingPermisos: false,
      isSubmittingRestablecimiento: false,
      reversionFolio: '',
      reversionMotivo: '',
      isSubmittingReversion: false,
      reversionKey: null, reversionPayload: null,
      clientesPage: 0, clientesTotalPaginas: 0, usuariosPage: 0, usuariosTotalPaginas: 0,
      editor: null,
      acordeones: { clientes: true, usuarios: false, cuentas: false }, // estado abierto/cerrado de los acordeones del tablero
    };
  }

  #estadoInicialFondeo() {
    return {
      stage: 'buscar', // 'buscar' | 'cuentas' | 'formulario' | 'confirmar' | 'constancia'
      isLoading: false,
      error: null,
      filtro: { nombre: '', correo: '', curp: '' },
      resultados: [],
      busquedaHecha: false,
      clienteSeleccionado: null, // { clienteId, nombre, correo, estatus }
      cuentas: [],
      cuentaSeleccionadaId: null,
      form: { monto: '', motivo: '', referencia: '' },
      erroresForm: {},
      idempotencyKey: null,
      isSubmitting: false,
      abono: null,
      misAbonos: { isLoading: false, hasLoaded: false, error: null, items: [], page: 0, totalPaginas: 0 },
    };
  }

  subscribe(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  #notify() {
    for (const fn of this.#listeners) {
      fn(this);
    }
  }

  setOnline(online) {
    const next = Boolean(online);
    if (this.isOnline !== next) {
      this.isOnline = next;
      this.#notify();
    }
  }

  descartarAvisoSesionExpirada() {
    if (!this.sessionExpiredNotice) return;
    this.sessionExpiredNotice = false;
    this.avisoSesion = null;
    this.#notify();
  }

  #requireOnline(actionLabel = 'realizar esta operación') {
    if (this.isOnline) return true;
    this.feedback = {
      tone: 'network',
      title: 'Sin conexión a Internet',
      description: `No es posible ${actionLabel} sin conexión a Internet. Conéctate e intenta de nuevo.`,
    };
    this.#notify();
    return false;
  }

  async verificarVigenciaLocal(descripcion = null) {
    const s = this.session || this.sessionStore.read();
    if (s && s.accessToken) {
      const expMs = Date.parse(s.expiresAt);
      if (!Number.isNaN(expMs) && expMs > this.#clock()) {
        return true;
      }
    }
    this.#expulsarLocalmente({
      tone: 'pending',
      title: 'Sesión expirada',
      description: descripcion || 'Tu sesión Web venció por tiempo de seguridad. Inicia sesión de nuevo con tu correo y un código de verificación.',
    });
    return false;
  }

  #expulsarLocalmente(feedback) {
    this.sessionStore.clear();
    this.session = null;
    this.perfil = null;
    this.cliente = null;
    this.cuentas = [];
    this.desafio = null;
    this.conflicto = null;
    this.modal = null;
    this.#resetProtectedModules();
    this.sessionExpiredNotice = true;
    this.avisoSesion = feedback ? { title: feedback.title, description: feedback.description } : null;
    this.stage = 'login';
    this.activeTab = 'home';
    this.feedback = null; // el aviso se muestra una sola vez, en el diálogo
    this.#notify();
  }

  #resetProtectedModules() {
    this.catalog = {
      isLoading: false,
      hasLoaded: false,
      error: null,
      productos: [],
      searchQuery: '',
      page: 0,
      pageSize: 12,
      selectedCategoryId: null,
      filterAll: true,
      precio: 'TODOS',
      destino: 'TODOS',
      soloDisponibles: false,
      orden: 'RELEVANCIA',
      acordeones: { buscar: true, categorias: true, precio: true, tipo: false },
      selectedProduct: null,
      detailId: null,
      detailNotFound: false,
    };
    this.purchase = {
      stage: 'capture',
      producto: null,
      selectedCuentaId: null,
      saldoFinanciero: null,
      isLoadingSaldo: false,
      isSubmitting: false,
      localValidationError: null,
      error: null,
      validacion: null,
      solicitudConfirmada: null,
      idempotencyKey: null,
      operacion: null,
      outcomeKind: null,
      pollAttempts: 0,
      maxPolls: 5,
    };
    this.history = {
      isLoading: false,
      hasLoaded: false,
      error: null,
      items: [],
      page: 0,
      size: 10,
      totalElementos: 0,
      totalPaginas: 0,
      isLoadingDetail: false,
      detailError: null,
      selectedDetail: null,
      detailId: null,
      filtro: { estado: 'TODOS', desde: '', hasta: '' },
    };
    this.fondeo = this.#estadoInicialFondeo();
    this.gestion = this.#estadoInicialGestion();
  }

  /** El aviso global solo se ve en la pantalla/servicio donde ocurrió; al cambiar de contexto desaparece. */
  #ambitoFeedback() {
    if (this.stage !== 'home') return null; // login/registro/OTP: el aviso pertenece a todo el flujo
    return `${this.activeTab}|${this.catalog?.detailId ?? ''}|${this.purchase?.producto?.idProducto ?? ''}`;
  }

  get feedback() {
    if (!this._feedback) return null;
    return this._feedbackAmbito == null || this._feedbackAmbito === this.#ambitoFeedback() ? this._feedback : null;
  }

  set feedback(valor) {
    this._feedback = valor ?? null;
    this._feedbackAmbito = valor ? this.#ambitoFeedback() : null;
  }

  async #handleApiError(err, fallbackTitle, { local = false, sesion = null } = {}) {
    // Solo 401 (NO_AUTENTICADO) expulsa la sesión. Un 403 es falta de permiso: la sesión sigue vigente.
    if (err instanceof GpagoWebApiException && err.esNoAutenticado) {
      this.#expulsarLocalmente({
        tone: 'pending',
        title: 'Sesión revocada o expirada',
        description:
          sesion || 'Tu sesión dejó de ser válida (pudo cerrarse desde Android u otra pestaña, o expirar). Vuelve a iniciar sesión.',
      });
      return true;
    }
    if (!local) this.feedback = this.#feedbackFromError(err, fallbackTitle);
    this.#notify();
    return false;
  }

  #feedbackFromError(err, fallbackTitle) {
    if (err?.codigo === 'ENTORNO_SIMULACION_BLOQUEADO' || err?.codigo === 'ENTORNO_PRINCIPAL_BLOQUEADO') {
      return { tone: 'simulacion', title: 'Operación no disponible en este entorno', description: err.mensaje };
    }
    if (err?.statusCode === 403 && !err?.isNetworkError) {
      return {
        tone: 'rejected',
        title: 'Acceso denegado',
        description: 'No tienes permiso para esta operación. Tu sesión sigue activa.',
      };
    }
    if (err?.isNetworkError) {
      return {
        tone: 'network',
        title: 'Sin conexión con GPago',
        description: 'No pudimos comunicarnos con GPago. Revisa tu conexión e intenta de nuevo.',
      };
    }
    if (err?.esOtpExpirado) {
      return { tone: 'pending', title: 'El código de verificación venció', description: err.mensaje };
    }
    if (err?.statusCode === 429) {
      return { tone: 'pending', title: 'Límite de solicitudes alcanzado', description: err.mensaje };
    }
    const amigable = mensajeCliente(err);
    if (amigable) return { tone: 'rejected', title: amigable.title || fallbackTitle, description: amigable.description };
    const detail = err?.errores?.length
      ? err.errores.map((e) => e.mensaje).join(' ')
      : err?.mensaje || 'Ocurrió un problema inesperado. Intenta de nuevo en unos momentos.';
    return { tone: 'rejected', title: fallbackTitle, description: detail };
  }

  get entorno() {
    return entornoDeBaseUrl(this.api.baseUrl);
  }

  get esSimulacion() {
    return this.entorno === 'simulacion';
  }

  #bloquearSiSimulacion(accion) {
    if (!this.esSimulacion) return false;
    this.feedback = {
      tone: 'simulacion',
      title: 'No disponible en simulación',
      description: `${accion} usa el contrato de pagos reales (/api/gestopago). En simulación esas rutas están bloqueadas: no se envía ninguna operación ficticia desde la Web.`,
    };
    this.#notify();
    return true;
  }

  async iniciarLogin({ correo, password }) {
    if (this.isBusy || !this.#requireOnline('iniciar sesión')) return;
    this.isBusy = true;
    this.feedback = null;
    this.sessionExpiredNotice = false;
    this.#notify();
    try {
      this.desafio = await this.api.iniciarLogin({ correo, password });
      this.conflicto = null;
      this.stage = 'otp';
    } catch (err) {
      this.feedback = this.#feedbackFromError(err, 'No se pudo iniciar sesión');
    } finally {
      this.isBusy = false;
      this.#notify();
    }
  }

  async verificarOtp(codigoOtp) {
    if (this.isBusy || !this.desafio || !this.#requireOnline('verificar el código')) return;
    this.isBusy = true;
    this.feedback = null;
    this.#notify();
    try {
      const tokens = await this.api.verificarOtp({
        desafioId: this.desafio.desafioId,
        codigoOtp,
      });
      await this.#finalizarAutenticacion(tokens);
    } catch (err) {
      if (err instanceof GpagoWebApiException && err.esConflictoSesion && err.conflictoSesion) {
        this.conflicto = err.conflictoSesion;
        this.stage = 'conflict';
      } else {
        if (err?.esOtpBloqueado || err?.esOtpExpirado) {
          this.desafio = {
            ...this.desafio,
            intentosRestantes: err.esOtpBloqueado
              ? 0
              : Math.max(0, Number(this.desafio.intentosRestantes || 0) - 1),
          };
        } else if (err?.codigo === 'OTP_INVALIDO' && this.desafio.intentosRestantes > 0) {
          this.desafio = {
            ...this.desafio,
            intentosRestantes: this.desafio.intentosRestantes - 1,
          };
        }
        this.feedback = this.#feedbackFromError(err, 'No se pudo verificar el código');
      }
    } finally {
      this.isBusy = false;
      this.#notify();
    }
  }

  async reenviarOtp() {
    if (this.isBusy || !this.desafio || !this.#requireOnline('reenviar OTP')) return;
    this.isBusy = true;
    this.feedback = null;
    this.#notify();
    try {
      this.desafio = await this.api.reenviarOtp({ desafioId: this.desafio.desafioId });
      this.feedback = {
        tone: 'success',
        transient: true,
        title: 'Nuevo código enviado',
        description: 'Te enviamos un código de verificación a tu correo. El anterior ya no sirve.',
      };
    } catch (err) {
      this.feedback = this.#feedbackFromError(err, 'No fue posible reenviar el código');
    } finally {
      this.isBusy = false;
      this.#notify();
    }
  }

  async confirmarReemplazoSesion() {
    if (this.isBusy || !this.conflicto || !this.#requireOnline('reemplazar la sesión anterior')) return;
    this.isBusy = true;
    this.feedback = null;
    this.#notify();
    try {
      const tokens = await this.api.reemplazarSesion({
        desafioId: this.conflicto.desafioId,
        tokenConfirmacion: this.conflicto.tokenConfirmacion,
        confirmarCierre: true,
      });
      await this.#finalizarAutenticacion(tokens);
    } catch (err) {
      this.feedback = this.#feedbackFromError(err, 'No se pudo reemplazar la sesión anterior');
      if (err?.codigo === 'CONFIRMACION_SESION_INVALIDA') {
        this.conflicto = null;
        this.desafio = null;
        this.stage = 'login';
      }
    } finally {
      this.isBusy = false;
      this.#notify();
    }
  }

  cancelarConflicto() {
    this.conflicto = null;
    this.desafio = null;
    this.feedback = {
      tone: 'pending',
      title: 'Inicio cancelado',
      description: 'Se conservó la sesión activa anterior sin cambios.',
    };
    this.stage = 'login';
    this.#notify();
  }

  volverALogin() {
    this.conflicto = null;
    this.desafio = null;
    this.feedback = null;
    this.stage = 'login';
    this.#notify();
  }

  async #finalizarAutenticacion(tokens) {
    this.sessionStore.save(tokens);
    this.session = this.sessionStore.read();
    this.sessionExpiredNotice = false;
    this.desafio = null;
    this.conflicto = null;
    try {
      await this.#cargarPerfilYCuentas(this.session.accessToken);
      this.stage = 'home';
      this.activeTab = 'home';
    } catch (err) {
      await this.#handleApiError(err, 'No se pudo cargar tu perfil');
    }
  }

  async #cargarPerfilYCuentas(accessToken) {
    const [perfil, cliente, cuentas] = await Promise.all([
      this.api.consultarPerfilAuth({ accessToken }),
      this.api.consultarClientePropio({ accessToken }),
      this.api.consultarCuentasPropias({ accessToken }),
    ]);
    this.perfil = perfil;
    this.cliente = cliente;
    this.cuentas = cuentas;
  }

  async refrescarPerfilYSesion() {
    if (this.isBusy || !this.#requireOnline('verificar tu sesión')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.isBusy = true;
    this.feedback = null;
    this.#notify();
    try {
      await this.#cargarPerfilYCuentas(this.session.accessToken);
      this.feedback = {
        tone: 'success',
        transient: true,
        title: 'Sesión verificada',
        description: 'Tu sesión y tus cuentas están actualizadas.',
      };
    } catch (err) {
      await this.#handleApiError(err, 'No se pudo verificar la sesión');
    } finally {
      this.isBusy = false;
      this.#notify();
    }
  }

  /** Primer paso del cierre de sesión: abre la confirmación; no revoca nada todavía. */
  pedirCerrarSesion() {
    if (this.isBusy || !this.session) return;
    this.confirmandoCierre = true;
    this.#notify();
  }

  cancelarCierreSesion() {
    if (!this.confirmandoCierre) return;
    this.confirmandoCierre = false;
    this.#notify();
  }

  async cerrarSesion() {
    if (this.isBusy) return;
    this.confirmandoCierre = false;
    this.isBusy = true;
    const token = this.session?.accessToken;
    this.#notify();
    try {
      if (token && this.isOnline) {
        await this.api.logout({ accessToken: token });
      }
    } catch {
      // Aunque falle la red, se revoca localmente por seguridad.
    } finally {
      this.sessionStore.clear();
      this.session = null;
      this.perfil = null;
      this.cliente = null;
      this.cuentas = [];
      this.desafio = null;
      this.conflicto = null;
      this.modal = null;
      this.#resetProtectedModules();
      this.sessionExpiredNotice = false;
      this.feedback = {
        tone: 'success',
        transient: true,
        title: 'Sesión cerrada',
        description: 'Cerraste tu sesión. Vuelve a ingresar cuando quieras.',
      };
      this.stage = 'login';
      this.activeTab = 'home';
      this.isBusy = false;
      this.#notify();
    }
  }

  async seleccionarTab(tab) {
    if (this.stage !== 'home') return;
    if (!(await this.verificarVigenciaLocal())) return;
    if (tab === 'fondeo' && !this.esEjecutivo) return; // ocultar no autoriza; el backend igual revalida
    if (tab === 'gestion' && !this.esEjecutivo) return; // ídem: la pestaña nunca es la autorización
    this.activeTab = tab;
    this.modal = null;
    if (tab !== 'catalog') this.catalog.detailId = null;
    if (tab !== 'history') this.history.detailId = null;
    if (tab === 'catalog') this.catalog.detailId = null;
    if (tab === 'history') this.history.detailId = null;
    this.#notify();
    if (tab === 'catalog' && !this.catalog.hasLoaded) {
      await this.cargarCatalogo();
    } else if (tab === 'history' && !this.history.hasLoaded) {
      await this.cargarHistorial(0);
      await this.cargarAbonosPropios(0);
    } else if (tab === 'fondeo' && !this.fondeo.busquedaHecha) {
      await this.buscarClientesFondeo();
    } else if (tab === 'gestion') {
      if (!this.gestion.permisosPropios) await this.cargarPermisosPropiosGestion();
      if (!this.gestion.usuariosBusquedaHecha) await this.buscarUsuariosGestion(0);
    }
  }

  get esEjecutivo() {
    return this.perfil?.rol === 'EJECUTIVO';
  }

  // ---- Enrutamiento (la vista sincroniza la URL con esto) ----
  /** Ruta lógica que corresponde al estado actual. */
  get rutaActual() {
    if (this.stage === 'landing') return { name: 'landing', params: {} };
    if (this.stage === 'reset') return { name: 'restablecimiento', params: {} };
    switch (this.stage) {
      case 'otp': return { name: 'otp', params: {} };
      case 'conflict': return { name: 'conflicto', params: {} };
      case 'register': return { name: 'registro', params: {} };
      case 'home':
        if (this.activeTab === 'catalog') {
          return this.catalog.detailId !== null
            ? { name: 'detalle', params: { id: this.catalog.detailId } }
            : { name: 'servicios', params: {} };
        }
        if (this.activeTab === 'purchase') return { name: 'pagar', params: {} };
        if (this.activeTab === 'history') {
          return this.history.detailId
            ? { name: 'comprobante', params: { id: this.history.detailId } }
            : { name: 'historial', params: {} };
        }
        if (this.activeTab === 'profile') return { name: 'perfil', params: {} };
        if (this.activeTab === 'fondeo') return { name: 'fondeo', params: {} };
        if (this.activeTab === 'gestion') return { name: 'gestion', params: {} };
        return { name: 'inicio', params: {} };
      default:
        return { name: 'login', params: {} };
    }
  }

  /** Aplica una ruta (ya validada por el guardián) al estado del controlador. */
  async aplicarRuta({ name, params = {} }) {
    if(this.stage === 'reset' && name !== 'restablecimiento') {
      this.recuperacion = {correo:'',token:'',password:'',confirmar:'',busy:false,mensaje:'',error:''};
    }
    if (this.stage !== 'home') {
      if (name === 'landing') {
        if (this.stage === 'register') this.salirDeRegistro();
        this.stage = 'landing';
        this.#notify();
        return;
      }
      if (name === 'restablecimiento') { this.stage = 'reset'; this.#notify(); return; }
      if (name === 'login' && (this.stage === 'reset' || this.stage === 'landing')) {
        this.recuperacion = { correo: '', token: '', password: '', confirmar: '', busy: false, mensaje: '', error: '' };
        this.stage = 'login'; this.#notify(); return;
      }
      if (name === 'registro') this.irARegistro();
      else if (name === 'login' && (this.stage === 'register' || this.stage === 'otp' || this.stage === 'conflict')) {
        if (this.stage === 'register') this.salirDeRegistro();
        else this.volverALogin();
      }
      return;
    }
    if (name === 'detalle') return this.seleccionarProductoPorId(params.id);
    if (name === 'comprobante') {
      if (!this.history.hasLoaded) this.cargarHistorial(0);
      return this.abrirDetalleHistorial(params.id, { modal: false });
    }
    if (name === 'pagar' && !this.purchase.producto) return this.seleccionarTab('catalog');
    const tab = { inicio: 'home', servicios: 'catalog', pagar: 'purchase', historial: 'history', perfil: 'profile', fondeo: 'fondeo', gestion: 'gestion' }[name];
    if (tab) return this.seleccionarTab(tab);
    return this.seleccionarTab('home');
  }

  // ---- Crear cuenta ----
  irARegistro() {
    if (this.stage === 'home' || this.isBusy) return;
    this.registro.reiniciar();
    this.conflicto = null;
    this.desafio = null;
    this.feedback = null;
    this.stage = 'register';
    this.#notify();
    this.registro.cargarCatalogos();
  }

  salirDeRegistro() {
    this.registro.descartar();
    if (this.stage === 'register') this.stage = 'login';
    this.#notify();
  }

  /** Tras un alta exitosa: vuelve al login con el correo precargado (nunca la contraseña). */
  finalizarRegistro() {
    const correo = this.registro.exito?.correo ?? '';
    this.registro.descartar();
    this.loginEmailPrefill = correo;
    this.feedback = {
      tone: 'success',
      transient: true,
      title: 'Cuenta creada',
      description: 'Ya puedes iniciar sesión. Te enviaremos un código de verificación a tu correo.',
    };
    this.stage = 'login';
    this.#notify();
  }

  // ---- M2 Catálogo ----
  get catalogCategorias() {
    return agruparCatalogoPorCategoria(this.catalog.productos);
  }

  get catalogFiltrados() {
    return ordenarProductos(filtrarProductos(this.catalog.productos, this.catalog), this.catalog.orden);
  }

  get catalogFiltrosActivos() { return filtrosActivos(this.catalog); }

  /** Cambia un filtro del catálogo (precio, destino, soloDisponibles, orden) y vuelve a la primera página. */
  actualizarFiltroCatalogo(campo, valor) {
    if (!['precio', 'destino', 'soloDisponibles', 'orden'].includes(campo)) return;
    this.catalog[campo] = campo === 'soloDisponibles' ? Boolean(valor) : String(valor);
    this.catalog.page = 0;
    this.#notify();
  }

  limpiarFiltrosCatalogo() {
    Object.assign(this.catalog, { ...FILTROS_INICIALES });
    this.catalog.page = 0;
    this.#notify();
  }

  alternarAcordeonCatalogo(clave, abierto) {
    if (clave in this.catalog.acordeones) this.catalog.acordeones[clave] = Boolean(abierto);
  }

  get catalogTotalPaginas() { return Math.ceil(this.catalogFiltrados.length / this.catalog.pageSize); }
  get catalogPaginaActual() { return Math.min(this.catalog.page || 0, Math.max(0, this.catalogTotalPaginas - 1)); }
  get catalogPaginaProductos() {
    const inicio = this.catalogPaginaActual * this.catalog.pageSize;
    return this.catalogFiltrados.slice(inicio, inicio + this.catalog.pageSize);
  }
  cambiarPaginaCatalogo(page) {
    if (this.catalog.isLoading || !Number.isInteger(page) || page < 0 || page >= this.catalogTotalPaginas) return;
    this.catalog.page = page;
    this.#notify();
  }

  actualizarBusquedaCatalogo(q) {
    this.catalog.searchQuery = String(q || '');
    this.catalog.page = 0;
    this.#notify();
  }

  seleccionarCategoriaCatalogo(catId) {
    this.catalog.page = 0;
    this.catalog.filterAll = false;
    this.catalog.selectedCategoryId = catId;
    this.#notify();
  }

  seleccionarTodasCategoriasCatalogo() {
    this.catalog.page = 0;
    this.catalog.filterAll = true;
    this.catalog.selectedCategoryId = null;
    this.#notify();
  }

  abrirDetalleCatalogo(idProducto) {
    const found = this.catalog.productos.find((p) => Number(p.idProducto) === Number(idProducto));
    if (!found) return;
    this.catalog.selectedProduct = found;
    this.modal = { kind: 'catalog-detail' };
    this.#notify();
  }

  /** Detalle como página (`/servicios/:id`): carga el catálogo si hace falta. */
  async seleccionarProductoPorId(idProducto) {
    if (this.stage !== 'home') return;
    this.activeTab = 'catalog';
    this.modal = null;
    this.catalog.detailId = Number(idProducto);
    this.catalog.detailNotFound = false;
    this.#notify();
    if (!this.catalog.hasLoaded) await this.cargarCatalogo();
    const found = this.catalog.productos.find((p) => Number(p.idProducto) === Number(idProducto)) ?? null;
    this.catalog.selectedProduct = found;
    this.catalog.detailNotFound = !found && this.catalog.hasLoaded;
    this.#notify();
  }

  cerrarModal() {
    this.modal = null;
    this.#notify();
  }

  async cargarCatalogo() {
    if (this.catalog.isLoading || !this.#requireOnline('consultar el catálogo')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.catalog.isLoading = true;
    this.catalog.error = null;
    this.#notify();
    try {
      const items = await this.api.consultarCatalogoProductos({ accessToken: this.session.accessToken });
      this.catalog.productos = items;
      this.catalog.page = 0;
      this.catalog.hasLoaded = true;
    } catch (err) {
      if (await this.#handleApiError(err, 'No pudimos cargar los servicios')) return;
      this.catalog.error = this.#feedbackFromError(err, 'Catálogo no disponible');
    } finally {
      this.catalog.isLoading = false;
      this.#notify();
    }
  }

  // ---- M3 Compra e idempotencia ----
  get cuentaActivaCompra() {
    return (
      this.cuentas.find((c) => Number(c.cuentaId) === Number(this.purchase.selectedCuentaId)) ||
      this.cuentas.find((c) => c.cuentaId > 0 && String(c.estatus).toUpperCase() === 'ACTIVA') ||
      null
    );
  }

  async iniciarCompra(producto) {
    if (!(await this.verificarVigenciaLocal())) return;
    if (!producto || !producto.activo) return;
    const activa = this.cuentas.find((c) => c.cuentaId > 0 && String(c.estatus).toUpperCase() === 'ACTIVA');
    if (!activa) {
      this.feedback = {
        tone: 'pending',
        title: 'Cuenta financiera requerida',
        description: 'No tienes una cuenta propia activa entregada por el servidor para realizar pagos.',
      };
      this.#notify();
      return;
    }
    this.modal = null;
    this.feedback = null;
    this.activeTab = 'purchase';
    this.purchase = {
      stage: 'capture',
      producto,
      selectedCuentaId: activa.cuentaId,
      saldoFinanciero: null,
      isLoadingSaldo: false,
      isSubmitting: false,
      localValidationError: null,
      error: null,
      validacion: null,
      solicitudConfirmada: null,
      idempotencyKey: null,
      operacion: null,
      outcomeKind: null,
      pollAttempts: 0,
      maxPolls: 5,
    };
    this.#notify();
    await this.cargarSaldoCompra();
  }

  async cargarSaldoCompra() {
    const cuentaId = this.purchase.selectedCuentaId;
    if (!cuentaId || !this.isOnline || !this.session?.accessToken) return;
    this.purchase.isLoadingSaldo = true;
    this.#notify();
    try {
      const saldo = await this.api.consultarSaldoFinanciero({
        accessToken: this.session.accessToken,
        cuentaId,
      });
      this.purchase.saldoFinanciero = saldo;
    } catch (err) {
      await this.#handleApiError(err, 'No se pudo consultar el saldo');
    } finally {
      this.purchase.isLoadingSaldo = false;
      this.#notify();
    }
  }

  seleccionarCuentaCompra(cuentaId) {
    this.purchase.selectedCuentaId = Number(cuentaId);
    this.purchase.saldoFinanciero = null;
    this.#notify();
    return this.cargarSaldoCompra();
  }

  async prevalidarYRevisar({ montoRaw, telefonoRaw, referenciaRaw, destinoRaw }) {
    if (this.purchase.isSubmitting || !this.#requireOnline('prevalidar el pago')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    const cuenta = this.cuentaActivaCompra;
    const p = this.purchase.producto;
    if (!cuenta || !p || String(cuenta.estatus).toUpperCase() !== 'ACTIVA') {
      this.purchase.localValidationError = 'Selecciona una cuenta propia activa.';
      this.#notify();
      return;
    }
    const cleanMonto = String(montoRaw ?? '').trim().replace(',', '.');
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(cleanMonto) || Number(cleanMonto) < 0.01) {
      this.purchase.localValidationError = 'Ingresa un importe válido mayor a 0.00 (máximo 2 decimales).';
      this.#notify();
      return;
    }
    const reglas = reglasCompra(p);
    const fail = (message) => { this.purchase.localValidationError = message; this.#notify(); };
    if (!reglas.habilitado) { fail('Este producto todavía no tiene una regla de compra habilitada.'); return; }
    const telefono = reglas.telefono ? String(telefonoRaw ?? destinoRaw ?? '').trim() : null;
    const referencia = reglas.referencia ? String(referenciaRaw ?? (!reglas.telefono ? destinoRaw : '') ?? '').trim() : null;
    if (reglas.telefono && !/^\d{10}$/.test(telefono)) { fail('El teléfono debe contener exactamente 10 dígitos numéricos.'); return; }
    if (reglas.referencia && (!/^[A-Za-z0-9-]+$/.test(referencia) || referencia.length < (reglas.referenciaMinima ?? 1) || referencia.length > (reglas.referenciaMaxima ?? 100))) { fail('Revisa la referencia de tu recibo: su formato o longitud no corresponde al servicio.'); return; }
    if ((reglas.montoFijo != null && Number(cleanMonto) !== Number(reglas.montoFijo)) || Number(cleanMonto) < Number(reglas.montoMinimo) || Number(cleanMonto) > Number(reglas.montoMaximo)) { fail('El importe no corresponde al permitido para este producto.'); return; }

    const pagoReq = {
      idServicio: p.idServicio,
      idProducto: p.idProducto,
      montoPago: Number(cleanMonto),
      telefono,
      referencia,
    };

    this.purchase.isSubmitting = true;
    this.purchase.localValidationError = null;
    this.purchase.error = null;
    this.#notify();
    try {
      const validacion = await this.api.validarPagoLocal({
        accessToken: this.session.accessToken,
        pago: pagoReq,
      });
      if (!validacion?.contratoLocalValido) {
        this.purchase.localValidationError = 'El servidor no autorizó el contrato local para este producto.';
        return;
      }
      this.purchase.validacion = validacion;
      this.purchase.solicitudConfirmada = { cuentaId: cuenta.cuentaId, pago: pagoReq };
      this.purchase.idempotencyKey = this.#uuidGen();
      this.purchase.operacion = null;
      this.purchase.outcomeKind = null;
      this.purchase.pollAttempts = 0;
      this.purchase.stage = 'review';
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo prevalidar la operación', { local: true })) return;
      this.purchase.error = this.#feedbackFromError(err, 'Validación rechazada');
    } finally {
      this.purchase.isSubmitting = false;
      this.#notify();
    }
  }

  volverACapturaCompra() {
    if (this.purchase.isSubmitting) return;
    this.purchase.stage = 'capture';
    this.purchase.error = null;
    this.#notify();
  }

  async confirmarYEnviarPago() {
    if (
      this.purchase.isSubmitting ||
      !this.purchase.solicitudConfirmada ||
      !this.purchase.idempotencyKey ||
      !this.#requireOnline('confirmar el pago')
    ) {
      return;
    }
    if (!(await this.verificarVigenciaLocal('Tu sesión venció antes de confirmar el pago. Inicia sesión y revisa tu Historial antes de repetirlo.')) || this.purchase.isSubmitting) return;
    this.purchase.isSubmitting = true;
    this.purchase.error = null;
    this.purchase.noRegistrada = false;
    this.#notify();
    try {
      let op = await this.api.crearPagoIdempotente({
        accessToken: this.session.accessToken,
        idempotencyKey: this.purchase.idempotencyKey,
        solicitud: this.purchase.solicitudConfirmada,
      });
      if(this.esSimulacion && op?.id) {
        this.purchase.operacion = op; // Keep the persistent ID even if processing loses its response.
        op = await this.api.procesarPagoSimulado({accessToken:this.session.accessToken,pagoId:op.id});
      }
      await this.#aplicarEstadoOperacion(op);
    } catch (err) {
      if (await this.#handleApiError(err, 'No pudimos confirmar tu pago', { local: true, sesion: 'Tu sesión venció antes de confirmar el pago. Inicia sesión y revisa tu Historial antes de repetirlo.' })) return;
      if (this.#esIncertidumbreComunicacion(err)) {
        this.purchase.error = this.#feedbackFromError(err, 'Comunicación incierta');
        this.purchase.outcomeKind = 'uncertain';
        this.purchase.stage = 'result';
      } else {
        this.purchase.error = this.#feedbackFromError(err, 'No se pudo completar el pago');
        this.purchase.outcomeKind = 'rejected';
        this.purchase.stage = 'result';
      }
    } finally {
      this.purchase.isSubmitting = false;
      this.#notify();
    }
  }

  async consultarEstadoORecuperarCompra() {
    if (this.purchase.isSubmitting || !this.#requireOnline('consultar el estado del pago')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.purchase.isSubmitting = true;
    this.purchase.error = null;
    this.#notify();
    try {
      if (this.purchase.operacion?.id) {
        if (this.purchase.pollAttempts >= this.purchase.maxPolls) {
          this.purchase.error = {
            tone: 'pending',
            title: 'Límite de consultas alcanzado',
            description: 'Se alcanzó el límite acotado de consultas manuales en esta vista.',
          };
          return;
        }
        this.purchase.pollAttempts += 1;
        const op = await this.api.consultarPago({
          accessToken: this.session.accessToken,
          pagoId: this.purchase.operacion.id,
        });
        await this.#aplicarEstadoOperacion(op);
      } else if (this.purchase.idempotencyKey) {
        // Respuesta del POST perdida: se CONSULTA por la clave (GET). Nunca se vuelve a enviar la compra desde aquí.
        try {
          const op = await this.api.consultarPagoPorClave({
            accessToken: this.session.accessToken,
            idempotencyKey: this.purchase.idempotencyKey,
          });
          this.purchase.noRegistrada = false;
          await this.#aplicarEstadoOperacion(op);
        } catch (err) {
          if (err?.statusCode === 404 && err?.codigo === 'RECURSO_NO_ENCONTRADO') {
            this.purchase.noRegistrada = true;
            this.purchase.error = {
              tone: 'pending',
              title: 'El servidor no registró la operación',
              description: 'No hay una operación con esta clave, por lo que no se reservó ni cobró nada. Puedes confirmar de nuevo: se usa la misma clave y no se duplicará el pago.',
            };
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo consultar la operación', { local: true })) return;
      if (this.#esIncertidumbreComunicacion(err)) {
        this.purchase.error = this.#feedbackFromError(err, 'Comunicación incierta');
        this.purchase.outcomeKind = 'uncertain';
        this.purchase.stage = 'result';
      } else {
        this.purchase.error = this.#feedbackFromError(err, 'Error al verificar operación');
      }
    } finally {
      this.purchase.isSubmitting = false;
      this.#notify();
    }
  }

  async conciliarOperacionUnknown() {
    if (this.purchase.isSubmitting || !this.purchase.operacion?.id || !this.#requireOnline('conciliar el pago')) {
      return;
    }
    if (!(await this.verificarVigenciaLocal())) return;
    this.purchase.isSubmitting = true;
    this.purchase.error = null;
    this.#notify();
    try {
      const op = await this.api.conciliarPago({
        accessToken: this.session.accessToken,
        pagoId: this.purchase.operacion.id,
      });
      await this.#aplicarEstadoOperacion(op);
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo conciliar la operación', { local: true })) return;
      if (this.#esIncertidumbreComunicacion(err)) {
        this.purchase.error = this.#feedbackFromError(err, 'Comunicación incierta');
        this.purchase.outcomeKind = 'uncertain';
      } else {
        this.purchase.error = this.#feedbackFromError(err, 'No se pudo completar la conciliación');
      }
    } finally {
      this.purchase.isSubmitting = false;
      this.#notify();
    }
  }

  async #aplicarEstadoOperacion(op) {
    this.purchase.operacion = op;
    this.purchase.stage = 'result';
    const estado = String(op?.estado || '').toUpperCase();
    if (estado === 'CAPTURED') {
      this.purchase.outcomeKind = 'captured';
      await this.cargarSaldoCompra();
      if (this.purchase.saldoFinanciero) {
        this.cuentas = this.cuentas.map((c) =>
          Number(c.cuentaId) === Number(this.purchase.saldoFinanciero.cuentaId)
            ? { ...c, saldo: this.purchase.saldoFinanciero.contabilizado }
            : c,
        );
      }
    } else if (estado === 'FAILED') {
      this.purchase.outcomeKind = 'rejected';
    } else {
      this.purchase.outcomeKind = 'pending';
    }
  }

  #esIncertidumbreComunicacion(err) {
    if (!err) return true;
    if (err.isNetworkError) return true;
    if (err.codigo === 'RESPUESTA_INVALIDA') return true;
    if (err.statusCode >= 500 && err.codigo !== 'REFERENCIA_NO_CONCLUYENTE') return true;
    return false;
  }

  // ---- M4 Historial ----
  async cargarHistorial(page = 0) {
    if (this.history.isLoading || page < 0 || !this.#requireOnline('consultar el historial')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.history.isLoading = true;
    this.history.error = null;
    this.#notify();
    try {
      const f = this.history.filtro;
      const res = await this.api.consultarHistorialPagos({
        accessToken: this.session.accessToken,
        page,
        size: this.history.size,
        estado: f.estado && f.estado !== 'TODOS' ? f.estado : null,
        desde: f.desde || null,
        hasta: f.hasta || null,
      });
      this.history.items = res.contenido;
      this.history.page = res.page;
      this.history.totalElementos = res.totalElementos;
      this.history.totalPaginas = res.totalPaginas;
      this.history.hasLoaded = true;
    } catch (err) {
      if (await this.#handleApiError(err, 'No pudimos cargar tu historial')) return;
      this.history.error = this.#feedbackFromError(err, 'No pudimos cargar tu historial');
    } finally {
      this.history.isLoading = false;
      this.#notify();
    }
  }

  /** Cambia el filtro del historial y recarga desde la primera página. */
  async aplicarFiltroHistorial({ estado = 'TODOS', desde = '', hasta = '' } = {}) {
    const validos = new Set(['TODOS', 'CAPTURED', 'FAILED', 'PENDIENTE']);
    const f = {
      estado: validos.has(estado) ? estado : 'TODOS',
      desde: /^\d{4}-\d{2}-\d{2}$/.test(desde || '') ? desde : '',
      hasta: /^\d{4}-\d{2}-\d{2}$/.test(hasta || '') ? hasta : '',
    };
    if (f.desde && f.hasta && f.desde > f.hasta) {
      this.history.error = { tone: 'rejected', title: 'Rango de fechas no válido', description: 'La fecha inicial no puede ser posterior a la final.' };
      this.#notify();
      return;
    }
    this.history.filtro = f;
    await this.cargarHistorial(0);
  }

  async abrirDetalleHistorial(pagoId, { modal = true } = {}) {
    const initial = this.history.items.find((i) => i.id === pagoId) || (this.history.selectedDetail?.id === pagoId ? this.history.selectedDetail : null);
    if (modal && !initial) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.history.selectedDetail = initial;
    this.history.detailError = null;
    this.history.isLoadingDetail = true;
    this.history.detailId = modal ? null : pagoId;
    if (!modal) this.activeTab = 'history';
    this.modal = modal ? { kind: 'history-detail' } : null;
    this.#notify();
    if (!this.isOnline) {
      this.history.isLoadingDetail = false;
      this.history.detailError = {
        tone: 'network',
        title: 'Sin conexión',
        description: 'No fue posible actualizar el detalle desde el servidor.',
      };
      this.#notify();
      return;
    }
    try {
      this.history.selectedDetail = await this.api.consultarDetalleHistorialPago({
        accessToken: this.session.accessToken,
        pagoId,
      });
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo cargar el detalle')) return;
      this.history.detailError = this.#feedbackFromError(err, 'No se pudo refrescar el detalle');
    } finally {
      this.history.isLoadingDetail = false;
      this.#notify();
    }
  }

  // ---- Fondeo administrativo de demostración (M-EXTRA, solo EJECUTIVO) ----

  /** Valida en el cliente lo mismo que el servidor (espejo, nunca sustituto): la autorización
   * y la verdad financiera siempre se revalidan en el backend. */
  #validarCampoMonto(raw) {
    const texto = String(raw ?? '').trim().replace(',', '.');
    if (!texto) return 'El importe es obligatorio.';
    if (!/^\d+(\.\d{1,2})?$/.test(texto)) return 'Usa un importe en pesos con máximo dos decimales.';
    const valor = Number(texto);
    if (!(valor > 0)) return 'El importe debe ser mayor a cero.';
    return null;
  }

  #validarCampoMotivo(raw) {
    const texto = String(raw ?? '').trim();
    if (!texto) return 'El motivo es obligatorio.';
    if (texto.length > 140) return 'El motivo no puede exceder 140 caracteres.';
    return null;
  }

  #validarCampoReferencia(raw) {
    const texto = String(raw ?? '').trim();
    if (texto.length > 60) return 'La referencia no puede exceder 60 caracteres.';
    return null;
  }

  reiniciarFondeo() {
    // Nunca conserva datos de un cliente u operación anterior al salir del flujo.
    this.fondeo = { ...this.#estadoInicialFondeo(), misAbonos: this.fondeo.misAbonos };
    this.#notify();
  }

  actualizarFiltroFondeo(campo, valor) {
    if (!['nombre', 'correo', 'curp'].includes(campo)) return;
    this.fondeo.filtro = { ...this.fondeo.filtro, [campo]: valor };
    this.#notify();
  }

  async buscarClientesFondeo() {
    if (!this.esEjecutivo || this.fondeo.isLoading || !this.#requireOnline('buscar clientes')) return;
    this.fondeo.isLoading = true;
    this.fondeo.error = null;
    this.#notify();
    try {
      const filtro = {};
      const f = this.fondeo.filtro;
      if (f.correo.trim()) filtro.correo = f.correo.trim();
      if (f.curp.trim()) filtro.curp = f.curp.trim().toUpperCase();
      if (f.nombre.trim()) filtro.nombre = f.nombre.trim();
      const pagina = await this.api.buscarClientesEjecutivo({ accessToken: this.session.accessToken, filtro });
      this.fondeo.resultados = pagina.contenido;
      this.fondeo.busquedaHecha = true;
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo buscar clientes')) return;
      this.fondeo.error = this.#feedbackFromError(err, 'No se pudo buscar clientes');
    } finally {
      this.fondeo.isLoading = false;
      this.#notify();
    }
  }

  async seleccionarClienteFondeo(resumenCliente) {
    if (!this.esEjecutivo || this.fondeo.isLoading || !this.#requireOnline('consultar cuentas')) return;
    this.fondeo.isLoading = true;
    this.fondeo.error = null;
    this.#notify();
    try {
      const cuentas = await this.api.consultarCuentasDeClienteEjecutivo({
        accessToken: this.session.accessToken,
        clienteId: resumenCliente.clienteId,
      });
      this.fondeo.clienteSeleccionado = resumenCliente;
      this.fondeo.cuentas = cuentas.filter((cu) => String(cu.estatus).toUpperCase() === 'ACTIVA');
      this.fondeo.cuentaSeleccionadaId = null;
      this.fondeo.stage = 'cuentas';
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudieron consultar las cuentas')) return;
      this.fondeo.error = this.#feedbackFromError(err, 'No se pudieron consultar las cuentas');
    } finally {
      this.fondeo.isLoading = false;
      this.#notify();
    }
  }

  seleccionarCuentaFondeo(cuentaId) {
    const cuenta = this.fondeo.cuentas.find((c) => c.cuentaId === cuentaId);
    if (!cuenta) return;
    this.fondeo.cuentaSeleccionadaId = cuentaId;
    this.fondeo.form = { monto: '', motivo: '', referencia: '' };
    this.fondeo.erroresForm = {};
    this.fondeo.stage = 'formulario';
    this.#notify();
  }

  validarCampoAbono(campo, valor = this.fondeo.form[campo], { alSalir = true } = {}) {
    if (!['monto', 'motivo', 'referencia'].includes(campo)) return null;
    let err = null;
    if (campo === 'monto') {
      const texto = String(valor ?? '').trim().replace(',', '.');
      if (!alSalir && !this.fondeo.erroresForm.monto && (!texto || /^\d+\.$/.test(texto))) {
        err = null;
      } else {
        err = this.#validarCampoMonto(valor);
      }
    } else if (campo === 'motivo') {
      const texto = String(valor ?? '').trim();
      if (!alSalir && !this.fondeo.erroresForm.motivo && !texto) {
        err = null;
      } else {
        err = this.#validarCampoMotivo(valor);
      }
    } else if (campo === 'referencia') {
      err = this.#validarCampoReferencia(valor);
    }
    this.fondeo.erroresForm = { ...this.fondeo.erroresForm, [campo]: err };
    return err;
  }

  actualizarCampoAbono(campo, valor, { silent = false } = {}) {
    if (!['monto', 'motivo', 'referencia'].includes(campo)) return;
    this.fondeo.form = { ...this.fondeo.form, [campo]: valor };
    if (this.fondeo.erroresForm[campo]) {
      const err = this.validarCampoAbono(campo, valor, { alSalir: false });
      this.fondeo.erroresForm = { ...this.fondeo.erroresForm, [campo]: err };
    }
    if (!silent) this.#notify();
  }

  /** Paso de revisión explícita antes de enviar: nunca se registra un abono sin confirmación. */
  revisarAbono() {
    const errores = {
      monto: this.#validarCampoMonto(this.fondeo.form.monto),
      motivo: this.#validarCampoMotivo(this.fondeo.form.motivo),
      referencia: this.#validarCampoReferencia(this.fondeo.form.referencia),
    };
    this.fondeo.erroresForm = errores;
    if (Object.values(errores).some(Boolean)) {
      this.#notify();
      return;
    }
    if (!this.fondeo.idempotencyKey) this.fondeo.idempotencyKey = this.#uuidGen();
    this.fondeo.stage = 'confirmar';
    this.#notify();
  }

  volverAFormularioAbono() {
    this.fondeo.stage = 'formulario';
    this.#notify();
  }

  volverACuentasFondeo() {
    this.fondeo.stage = 'cuentas';
    this.fondeo.form = { monto: '', motivo: '', referencia: '' };
    this.fondeo.erroresForm = {};
    this.fondeo.idempotencyKey = null;
    this.#notify();
  }

  async confirmarYEnviarAbono() {
    if (this.fondeo.isSubmitting || !this.#requireOnline('registrar el abono')) return;
    if (!(await this.verificarVigenciaLocal('Tu sesión venció antes de confirmar el abono, por eso no se aplicó ningún abono. Inicia sesión y repite la operación.'))) return;
    this.fondeo.isSubmitting = true;
    this.fondeo.error = null;
    this.#notify();
    try {
      const f = this.fondeo.form;
      const abono = await this.api.registrarAbonoDemo({
        accessToken: this.session.accessToken,
        idempotencyKey: this.fondeo.idempotencyKey,
        cuentaId: this.fondeo.cuentaSeleccionadaId,
        monto: f.monto.trim().replace(',', '.'),
        motivo: f.motivo.trim(),
        referencia: f.referencia.trim() || null,
        cuentaPropia: this.cuentas.some((c) => c.cuentaId === this.fondeo.cuentaSeleccionadaId),
      });
      this.fondeo.abono = abono;
      this.fondeo.stage = 'constancia';
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudo registrar el abono', { sesion: 'Tu sesión venció antes de confirmar el abono, por eso no se aplicó ningún abono. Inicia sesión y repite la operación.' })) return;
      if (err?.codigo === 'SIN_PERMISO_FONDEO') {
        this.fondeo.error = { tone: 'rejected', title: 'Sin permiso de fondeo', description: 'Tu usuario no tiene el permiso de fondeo de demostración.' };
      } else if (err?.codigo === 'FONDEO_DEMO_DESHABILITADO') {
        this.fondeo.error = {
          tone: 'rejected',
          title: 'Fondeo de demostración deshabilitado',
          description: 'Este servidor no tiene habilitado el fondeo administrativo de demostración.',
        };
      } else if (err?.codigo === 'IDEMPOTENCIA_CONFLICTO') {
        this.fondeo.error = {
          tone: 'rejected',
          title: 'La solicitud cambió',
          description: 'Ya se envió un abono distinto con esta misma operación. Vuelve a capturar los datos.',
        };
        this.fondeo.idempotencyKey = this.#uuidGen();
      } else if (err?.codigo === 'REFERENCIA_DUPLICADA') {
        this.fondeo.error = {
          tone: 'rejected',
          title: 'Referencia ya acreditada',
          description: 'Esa referencia ya se usó para acreditar un abono. No se duplicó ningún depósito.',
        };
      } else if (err?.codigo === 'CUENTA_INACTIVA') {
        this.fondeo.error = { tone: 'rejected', title: 'Cuenta no disponible', description: 'La cuenta o el cliente ya no están activos.' };
      } else if (err?.codigo === 'IMPORTE_EXCEDE_LIMITE') {
        this.fondeo.error = { tone: 'rejected', title: 'Importe excede el límite', description: 'El importe supera el máximo permitido para abonos de demostración.' };
      } else {
        this.fondeo.error = this.#feedbackFromError(err, 'No se pudo registrar el abono');
      }
    } finally {
      this.fondeo.isSubmitting = false;
      this.#notify();
    }
  }

  volverABusquedaFondeo() {
    this.reiniciarFondeo();
  }

  /** Vista del cliente: sus propios abonos de demostración y el saldo que reflejan. */
  async cargarAbonosPropios(page = 0) {
    if (this.fondeo.misAbonos.isLoading || !this.isOnline) return;
    this.fondeo.misAbonos = { ...this.fondeo.misAbonos, isLoading: true, error: null };
    this.#notify();
    try {
      const pagina = await this.api.listarAbonosPropios({ accessToken: this.session.accessToken, page, size: 5 });
      this.fondeo.misAbonos = {
        isLoading: false, hasLoaded: true, error: null,
        items: pagina.contenido, page: pagina.page, totalPaginas: pagina.totalPaginas,
      };
    } catch (err) {
      if (await this.#handleApiError(err, 'No se pudieron cargar tus abonos')) return;
      this.fondeo.misAbonos = {
        ...this.fondeo.misAbonos, isLoading: false,
        error: this.#feedbackFromError(err, 'No se pudieron cargar tus abonos'),
      };
    } finally {
      this.#notify();
    }
  }

  // ---- Administración de clientes y usuarios (Unidad II, Tarea 3) ----
  // Mismo principio en todo este bloque: el panel solo refleja lo que el servidor permite;
  // nunca decide por sí mismo si una acción es válida. Cada método llama al backend y
  // reacciona a su respuesta (incluido 403 por falta de permiso explícito).

  /** Carga una sola vez los permisos administrativos propios (para mostrar/ocultar botones). */
  async cargarPermisosPropiosGestion() {
    const g=this.gestion;
    if (this.gestion.isLoadingPermisos || !this.isOnline) return;
    this.gestion.isLoadingPermisos = true;
    this.#notify();
    try {
      const permisos=await this.api.consultarUsuarioPropio({ accessToken: this.session.accessToken });
      if(this.gestion !== g) return;
      this.gestion.permisosPropios = permisos;
    } catch (err) {
      if(this.gestion !== g) return;
      await this.#handleApiError(err, 'No se pudieron cargar tus permisos');
    } finally {
      this.gestion.isLoadingPermisos = false;
      this.#notify();
    }
  }

  irAMenuGestion() {
    this.gestion.stage = 'menu';
    this.gestion.mensaje = null;
    this.gestion.error = null;
    this.#notify();
  }

  /** Recuerda si un acordeón del tablero está abierto; no re-renderiza (el <details> ya cambió solo). */
  alternarAcordeonGestion(clave, abierto) {
    if (clave in this.gestion.acordeones) this.gestion.acordeones[clave] = Boolean(abierto);
  }

  /** Baja lógica o reactivación de un cliente desde la tabla de usuarios (no hay borrado físico). */
  async cambiarEstadoClientePorId(clienteId, activar) {
    const g = this.gestion;
    if (!this.esEjecutivo || g.isCambiandoEstado || !this.#requireOnline(activar ? 'reactivar el cliente' : 'desactivar el cliente')) return;
    g.isCambiandoEstado = true; g.error = null; g.mensaje = null; this.#notify();
    try {
      const accion = activar ? this.api.reactivarCliente : this.api.desactivarCliente;
      await accion.call(this.api, { accessToken: this.session.accessToken, clienteId });
      if (this.gestion !== g) return;
      g.mensaje = activar
        ? { tone: 'success', title: 'Cliente reactivado', description: 'El cliente, su usuario y sus cuentas quedaron activos de nuevo.' }
        : { tone: 'success', title: 'Cliente desactivado', description: 'El cliente, su usuario y sus cuentas quedaron inactivos.' };
      g.isCambiandoEstado = false;
      g.usuariosBusquedaHecha = false;
      await this.buscarUsuariosGestion(g.usuariosPage);
    } catch (err) {
      if (this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo actualizar al cliente')) return;
      g.error = this.#feedbackFromError(err, 'No se pudo actualizar al cliente');
    } finally {
      if (this.gestion === g) { g.isCambiandoEstado = false; this.#notify(); }
    }
  }

  /** Restablecimiento de contraseña desde la fila de la tabla. */
  async restablecerDeUsuario(usuario) {
    if (!usuario) return;
    this.gestion.usuarioSeleccionado = usuario;
    await this.iniciarRestablecimientoDelSeleccionado();
  }

  abrirClientesGestion() {
    this.gestion.stage = 'clientes';
    this.gestion.error = null;
    this.#notify();
  }

  abrirUsuariosGestion() {
    this.gestion.stage = 'usuarios';
    this.gestion.error = null;
    this.#notify();
  }

  abrirCuentasGestion() { this.gestion.stage='cuentas'; this.#notify(); }

  async buscarCuentasGestion(page=0, clienteId=this.gestion.cuentas.clienteId) {
    if(!this.esEjecutivo || this.gestion.cuentas.busy || !this.#requireOnline('consultar cuentas')) return;
    const g=this.gestion; const c=g.cuentas;
    c.clienteId=clienteId; c.error=null;
    if(clienteId && !/^[1-9][0-9]{0,14}$/.test(clienteId)) {
      c.error={tone:'rejected',title:'Identificador inválido',description:'Escribe un número entero positivo.'};this.#notify();return;
    }
    c.busy=true;this.#notify();
    try {
      const r=await this.api.buscarCuentasEjecutivo({accessToken:this.session.accessToken,
        filtro:{page,size:10,...(clienteId?{clienteId:Number(clienteId)}:{})}});
      if(this.gestion !== g) return;
      c.items=r.contenido;c.page=r.page;c.totalPaginas=r.totalPaginas;
    } catch(err) {
      if(this.gestion !== g) return;
      if(await this.#handleApiError(err,'No se pudieron consultar las cuentas')) return;
      c.error=this.#feedbackFromError(err,'No se pudieron consultar las cuentas');
    } finally {c.busy=false;this.#notify();}
  }

  actualizarFiltroClientesGestion(campo, valor) {
    if (!['nombre', 'correo', 'curp'].includes(campo)) return;
    this.gestion.clientesFiltro = { ...this.gestion.clientesFiltro, [campo]: valor };
    this.#notify();
  }

  async buscarClientesGestion(page = 0) {
    const g=this.gestion;
    if (!this.esEjecutivo || this.gestion.isLoadingClientes || !this.#requireOnline('buscar clientes')) return;
    this.gestion.isLoadingClientes = true;
    this.gestion.error = null;
    this.#notify();
    try {
      const filtro = { page, size: 10 };
      const f = this.gestion.clientesFiltro;
      if (f.correo.trim()) filtro.correo = f.correo.trim();
      if (f.curp.trim()) filtro.curp = f.curp.trim().toUpperCase();
      if (f.nombre.trim()) filtro.nombre = f.nombre.trim();
      const pagina = await this.api.buscarClientesEjecutivo({ accessToken: this.session.accessToken, filtro });
      if(this.gestion !== g) return;
      this.gestion.clientesResultados = pagina.contenido;
      this.gestion.clientesPage = pagina.page;
      this.gestion.clientesTotalPaginas = pagina.totalPaginas;
      this.gestion.clientesBusquedaHecha = true;
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo buscar clientes')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo buscar clientes');
    } finally {
      this.gestion.isLoadingClientes = false;
      this.#notify();
    }
  }

  async seleccionarClienteGestion(resumenCliente) {
    const g=this.gestion;
    if (!this.esEjecutivo || this.gestion.isLoadingDetalleCliente || !this.#requireOnline('consultar el cliente')) return;
    this.gestion.isLoadingDetalleCliente = true;
    this.gestion.error = null;
    this.#notify();
    try {
      const detalle = await this.api.consultarClienteEjecutivo({
        accessToken: this.session.accessToken,
        clienteId: resumenCliente.clienteId,
      });
      if(this.gestion !== g) return;
      this.gestion.clienteSeleccionado = detalle;
      this.gestion.historial = { isLoading: false, hasLoaded: false, error: null, items: [], page: 0, totalPaginas: 0 };
      this.gestion.stage = 'detalle-cliente';
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo consultar el cliente')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo consultar el cliente');
    } finally {
      this.gestion.isLoadingDetalleCliente = false;
      this.#notify();
    }
  }

  async reactivarClienteSeleccionado() {
    const g=this.gestion;
    const cliente = this.gestion.clienteSeleccionado?.cliente;
    if (!cliente || !this.#requireOnline('reactivar el cliente')) return;
    try {
      await this.api.reactivarCliente({ accessToken: this.session.accessToken, clienteId: cliente.clienteId });
      if(this.gestion !== g) return;
      this.gestion.mensaje = { tone: 'success', title: 'Cliente reactivado', description: 'El cliente, su usuario y sus cuentas quedaron activos de nuevo.' };
      await this.seleccionarClienteGestion({ clienteId: cliente.clienteId });
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo reactivar al cliente')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo reactivar al cliente');
      this.#notify();
    }
  }

  async desactivarClienteSeleccionado() {
    const g=this.gestion;
    const cliente = this.gestion.clienteSeleccionado?.cliente;
    if (!cliente || !this.#requireOnline('desactivar el cliente')) return;
    try {
      await this.api.desactivarCliente({ accessToken: this.session.accessToken, clienteId: cliente.clienteId });
      if(this.gestion !== g) return;
      this.gestion.mensaje = { tone: 'success', title: 'Cliente desactivado', description: 'El cliente, su usuario y sus cuentas quedaron inactivos.' };
      await this.seleccionarClienteGestion({ clienteId: cliente.clienteId });
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo desactivar al cliente')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo desactivar al cliente');
      this.#notify();
    }
  }

  /** Historial de TODAS las cuentas del cliente seleccionado; requiere permiso_historial_ajeno
   * y queda registrado en auditoría en el servidor. */
  async verHistorialAjenoDelSeleccionado(page = 0) {
    const g=this.gestion;
    const cliente = this.gestion.clienteSeleccionado?.cliente;
    if (!cliente || this.gestion.historial.isLoading || !this.#requireOnline('consultar el historial')) return;
    this.gestion.historial = { ...this.gestion.historial, isLoading: true, error: null };
    this.#notify();
    try {
      const pagina = await this.api.consultarHistorialAjeno({
        accessToken: this.session.accessToken, clienteId: cliente.clienteId, page, size: 10,
      });
      if(this.gestion !== g) return;
      this.gestion.historial = {
        isLoading: false, hasLoaded: true, error: null,
        items: pagina.contenido, page: pagina.page, totalPaginas: pagina.totalPaginas,
      };
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo consultar el historial')) return;
      this.gestion.historial = {
        ...this.gestion.historial, isLoading: false,
        error: this.#feedbackFromError(err, 'No se pudo consultar el historial'),
      };
    } finally {
      this.#notify();
    }
  }

  actualizarFiltroUsuariosGestion(campo, valor) {
    if (campo !== 'correo') return;
    this.gestion.usuariosFiltro = { ...this.gestion.usuariosFiltro, correo: valor };
    this.#notify();
  }

  async buscarUsuariosGestion(page = 0) {
    const g=this.gestion;
    if (!this.esEjecutivo || this.gestion.isLoadingUsuarios || !this.#requireOnline('buscar usuarios')) return;
    this.gestion.isLoadingUsuarios = true;
    this.gestion.error = null;
    this.#notify();
    try {
      const filtro = { page, size: 10 };
      if (this.gestion.usuariosFiltro.correo.trim()) filtro.correo = this.gestion.usuariosFiltro.correo.trim();
      const pagina = await this.api.buscarUsuarios({ accessToken: this.session.accessToken, filtro });
      if(this.gestion !== g) return;
      this.gestion.usuariosResultados = pagina.contenido;
      this.gestion.usuariosPage = pagina.page;
      this.gestion.usuariosTotalPaginas = pagina.totalPaginas;
      this.gestion.usuariosBusquedaHecha = true;
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo buscar usuarios')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo buscar usuarios');
    } finally {
      this.gestion.isLoadingUsuarios = false;
      this.#notify();
    }
  }

  seleccionarUsuarioGestion(usuario) {
    this.gestion.usuarioSeleccionado = usuario;
    this.gestion.formPermisos = {
      rol: usuario.rol,
      permisoEdicionClientes: Boolean(usuario.permisoEdicionClientes),
      permisoHistorialAjeno: Boolean(usuario.permisoHistorialAjeno),
      permisoFondeoDemo: Boolean(usuario.permisoFondeoDemo),
      permisoRestablecimiento: Boolean(usuario.permisoRestablecimiento),
      permisoGestionRoles: Boolean(usuario.permisoGestionRoles),
      permisoConsultaClientes: Boolean(usuario.permisoConsultaClientes),
    };
    this.gestion.stage = 'detalle-usuario';
    this.gestion.mensaje = null;
    this.#notify();
  }

  actualizarCampoPermiso(campo, valor) {
    if (!(campo in this.gestion.formPermisos)) return;
    if (campo !== 'rol' && this.gestion.formPermisos.rol === 'CLIENTE' && valor === true) return;
    this.gestion.formPermisos = { ...this.gestion.formPermisos, [campo]: valor };
    if(campo === 'rol' && valor === 'CLIENTE') {
      for(const key of Object.keys(this.gestion.formPermisos)) if(key !== 'rol') this.gestion.formPermisos[key] = false;
    }
    this.#notify();
  }

  actualizarFormularioPermisos(valores) {
    const actual = this.gestion.formPermisos;
    for(const key of Object.keys(actual)) {
      actual[key] = key === 'rol' ? (valores.rol === 'EJECUTIVO' ? 'EJECUTIVO' : 'CLIENTE') : Boolean(valores[key]);
    }
    if(actual.rol === 'CLIENTE') for(const key of Object.keys(actual)) if(key !== 'rol') actual[key] = false;
    this.#notify();
  }

  /** Reemplaza el estado COMPLETO de rol + permisos del usuario seleccionado. El backend
   * rechaza autopromoción (403) y dejar el sistema sin ningún gestor de roles (409). */
  async confirmarAsignarPermisos() {
    const g=this.gestion;
    const usuario = this.gestion.usuarioSeleccionado;
    if (!usuario || this.gestion.isSubmittingPermisos || !this.#requireOnline('asignar permisos')) return;
    this.gestion.isSubmittingPermisos = true;
    this.gestion.error = null;
    this.#notify();
    try {
      const actualizado = await this.api.asignarRolPermisos({
        accessToken: this.session.accessToken, usuarioId: usuario.usuarioId, ...this.gestion.formPermisos,
      });
      if(this.gestion !== g) return;
      this.gestion.usuarioSeleccionado = actualizado;
      this.gestion.usuariosResultados = this.gestion.usuariosResultados.map((u) => (u.usuarioId === actualizado.usuarioId ? actualizado : u));
      this.gestion.mensaje = { tone: 'success', title: 'Permisos actualizados', description: 'El usuario deberá iniciar sesión de nuevo para que el cambio tome efecto.' };
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo actualizar los permisos')) return;
      if (err?.codigo === 'AUTOPROMOCION_NO_PERMITIDA') {
        this.gestion.error = { tone: 'rejected', title: 'No puedes modificarte a ti mismo', description: 'Pide a otro administrador que haga este cambio.' };
      } else if (err?.codigo === 'ULTIMO_GESTOR_DE_ROLES') {
        this.gestion.error = { tone: 'rejected', title: 'Quedaría sin administrador', description: 'Este usuario es el único con permiso de gestión de roles; concede el permiso a alguien más antes de quitárselo.' };
      } else {
        this.gestion.error = this.#feedbackFromError(err, 'No se pudo actualizar los permisos');
      }
    } finally {
      this.gestion.isSubmittingPermisos = false;
      this.#notify();
    }
  }

  /** El ejecutivo inicia el restablecimiento; nunca ve el token ni la contraseña nueva. */
  async iniciarRestablecimientoDelSeleccionado() {
    const g=this.gestion;
    const usuario = this.gestion.usuarioSeleccionado;
    if (!usuario || this.gestion.isSubmittingRestablecimiento || !this.#requireOnline('iniciar el restablecimiento')) return;
    this.gestion.isSubmittingRestablecimiento = true;
    this.gestion.error = null;
    this.#notify();
    try {
      await this.api.iniciarRestablecimientoEjecutivo({ accessToken: this.session.accessToken, usuarioId: usuario.usuarioId });
      if(this.gestion !== g) return;
      this.gestion.mensaje = {
        tone: 'success', title: 'Restablecimiento enviado',
        description: 'Se envió un correo al titular con instrucciones. Nunca verás el código ni la contraseña nueva.',
      };
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo iniciar el restablecimiento')) return;
      this.gestion.error = this.#feedbackFromError(err, 'No se pudo iniciar el restablecimiento');
    } finally {
      this.gestion.isSubmittingRestablecimiento = false;
      this.#notify();
    }
  }

  actualizarCampoReversion(campo, valor) {
    if (campo === 'folio') this.gestion.reversionFolio = valor;
    else if (campo === 'motivo') this.gestion.reversionMotivo = valor;
    this.#notify();
  }

  /** Reversión (cargo compensatorio) de un abono de demostración por su folio. Nunca borra
   * ni modifica el abono original; descuenta exactamente su monto de cuentas.saldo. */
  async confirmarRevertirAbono() {
    const g=this.gestion;
    if (this.gestion.isSubmittingReversion || !this.#requireOnline('revertir el abono')) return;
    const folio = this.gestion.reversionFolio.trim();
    const motivo = this.gestion.reversionMotivo.trim();
    if (!folio || !motivo) {
      this.gestion.error = { tone: 'rejected', title: 'Datos incompletos', description: 'Indica el folio del abono y el motivo de la reversión.' };
      this.#notify();
      return;
    }
    this.gestion.isSubmittingReversion = true;
    this.gestion.error = null;
    const payload = JSON.stringify({ folio, motivo });
    if (payload !== this.gestion.reversionPayload) {
      this.gestion.reversionPayload = payload;
      this.gestion.reversionKey = this.#uuidGen();
    }
    this.#notify();
    try {
      const reversion = await this.api.revertirAbonoDemo({
        accessToken: this.session.accessToken, idempotencyKey: this.gestion.reversionKey, abonoFolio: folio, motivo,
      });
      if(this.gestion !== g) return;
      this.gestion.mensaje = {
        tone: 'success', title: 'Abono revertido',
        description: `Se descontaron ${reversion.monto} del saldo ficticio de la cuenta ${reversion.cuentaId}.`,
      };
      this.gestion.reversionFolio = '';
      this.gestion.reversionMotivo = '';
      this.gestion.reversionKey = null; this.gestion.reversionPayload = null;
    } catch (err) {
      if(this.gestion !== g) return;
      if (await this.#handleApiError(err, 'No se pudo revertir el abono')) return;
      if (err?.codigo === 'ABONO_YA_REVERTIDO') {
        this.gestion.error = { tone: 'rejected', title: 'Ya fue revertido', description: 'Este abono ya tiene una reversión registrada; no se puede revertir dos veces.' };
      } else if (err?.codigo === 'CUENTA_CON_OPERACIONES_PENDIENTES') {
        this.gestion.error = { tone: 'rejected', title: 'Cuenta con operaciones pendientes', description: 'Hay un pago real reservado, en proceso o incierto sobre esta cuenta; espera a que se resuelva.' };
      } else if (err?.codigo === 'SALDO_INSUFICIENTE_PARA_REVERTIR') {
        this.gestion.error = { tone: 'rejected', title: 'Saldo insuficiente', description: 'El cliente ya usó parte de ese dinero ficticio; no es posible revertir sin dejar el saldo en negativo.' };
      } else {
        this.gestion.error = this.#feedbackFromError(err, 'No se pudo revertir el abono');
      }
    } finally {
      this.gestion.isSubmittingReversion = false;
      this.#notify();
    }

  }

  async abrirEditorClienteGestion(nuevo = false) {
    if (!this.esEjecutivo) return;
    const d = this.gestion.clienteSeleccionado;
    if (!nuevo && (!d || !this.gestion.permisosPropios?.permisoEdicionClientes)) return;
    this.gestion.editor = new GpagoRegistroController({ api: this.api, notify: () => this.#notify(),
      edicion: nuevo ? null : { detalle: d, accessToken: this.session.accessToken } });
    this.gestion.stage = 'editor'; this.#notify();
    await this.gestion.editor.cargarCatalogos();
    if (!nuevo) await this.gestion.editor.reintentarAsentamientos();
  }

  cerrarEditorGestion() {
    this.gestion.editor?.descartar(); this.gestion.editor = null; this.irAMenuGestion();
  }

  volverGestion(stage) {
    this.gestion.stage = stage; this.gestion.error = null; this.gestion.mensaje = null; this.#notify();
  }

  async restablecerPassword(completar, valores) {
    const r = this.recuperacion;
    if (r.busy) return;
    Object.assign(r, valores); r.error=''; r.mensaje='';
    const invalido = completar ? (Validadores.password(r.password) || (r.password!==r.confirmar ? 'Las contraseñas no coinciden.' : '') || (!r.token.trim() ? 'Pega el código del correo.' : '')) : Validadores.correoElectronico(r.correo);
    if (invalido) { r.error=invalido; this.#notify(); return; }
    r.busy=true; this.#notify();
    try {
      if(completar) {
        await this.api.completarRestablecimientoPublico({token:r.token.trim(),passwordNueva:r.password});
        r.token=''; r.password=''; r.confirmar=''; r.mensaje='Contraseña actualizada. Vuelve a iniciar sesión.';
      } else {
        await this.api.solicitarRestablecimientoPublico({correo:r.correo.trim()});
        r.mensaje='Si existe una cuenta activa, recibirás un código en su correo.';
      }
    } catch { r.error='No se pudo completar la solicitud. Revisa el código, su vigencia y tu conexión.'; }
    finally { r.busy=false; this.#notify(); }
  }

}
