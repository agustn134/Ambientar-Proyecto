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
      selectedCategoryId: null,
      filterAll: true,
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

    this.modal = null; // { kind: 'catalog-detail'|'history-detail' }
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

  async verificarVigenciaLocal() {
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
      description: 'Tu sesión Web venció por tiempo de seguridad. Inicia sesión de nuevo con tu correo y un código de verificación.',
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
    this.feedback = feedback;
    this.stage = 'login';
    this.activeTab = 'home';
    this.#notify();
  }

  #resetProtectedModules() {
    this.catalog = {
      isLoading: false,
      hasLoaded: false,
      error: null,
      productos: [],
      searchQuery: '',
      selectedCategoryId: null,
      filterAll: true,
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
  }

  async #handleApiError(err, fallbackTitle) {
    // Solo 401 (NO_AUTENTICADO) expulsa la sesión. Un 403 es falta de permiso: la sesión sigue vigente.
    if (err instanceof GpagoWebApiException && err.esNoAutenticado) {
      this.#expulsarLocalmente({
        tone: 'pending',
        title: 'Sesión revocada o expirada',
        description:
          'Tu sesión dejó de ser válida (pudo cerrarse desde Android u otra pestaña, o expirar). Vuelve a iniciar sesión.',
      });
      return true;
    }
    this.feedback = this.#feedbackFromError(err, fallbackTitle);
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

  async cerrarSesion() {
    if (this.isBusy) return;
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
    this.activeTab = tab;
    this.modal = null;
    if (tab !== 'catalog') this.catalog.detailId = null;
    if (tab !== 'history') this.history.detailId = null;
    if (tab === 'catalog') this.catalog.detailId = null;
    if (tab === 'history') this.history.detailId = null;
    this.#notify();
    if (tab === 'catalog' && !this.catalog.hasLoaded && !this.esSimulacion) {
      await this.cargarCatalogo();
    } else if (tab === 'history' && !this.history.hasLoaded && !this.esSimulacion) {
      await this.cargarHistorial(0);
    }
  }

  // ---- Enrutamiento (la vista sincroniza la URL con esto) ----
  /** Ruta lógica que corresponde al estado actual. */
  get rutaActual() {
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
        return { name: 'inicio', params: {} };
      default:
        return { name: 'login', params: {} };
    }
  }

  /** Aplica una ruta (ya validada por el guardián) al estado del controlador. */
  async aplicarRuta({ name, params = {} }) {
    if (this.stage !== 'home') {
      if (name === 'registro') this.irARegistro();
      else if (name === 'login' && (this.stage === 'register' || this.stage === 'otp' || this.stage === 'conflict')) {
        if (this.stage === 'register') this.salirDeRegistro();
        else this.volverALogin();
      }
      return;
    }
    if (name === 'detalle') return this.seleccionarProductoPorId(params.id);
    if (name === 'comprobante') {
      if (!this.history.hasLoaded && !this.esSimulacion) this.cargarHistorial(0);
      return this.abrirDetalleHistorial(params.id, { modal: false });
    }
    if (name === 'pagar' && !this.purchase.producto) return this.seleccionarTab('catalog');
    const tab = { inicio: 'home', servicios: 'catalog', pagar: 'purchase', historial: 'history', perfil: 'profile' }[name];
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
    const q = this.catalog.searchQuery.trim().toLowerCase();
    return this.catalog.productos.filter((item) => {
      if (!this.catalog.filterAll && item.idCatTipoServicio !== this.catalog.selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        String(item.producto || '').toLowerCase().includes(q) ||
        String(item.servicio || '').toLowerCase().includes(q) ||
        String(item.idProducto || '').includes(q)
      );
    });
  }

  actualizarBusquedaCatalogo(q) {
    this.catalog.searchQuery = String(q || '');
    this.#notify();
  }

  seleccionarCategoriaCatalogo(catId) {
    this.catalog.filterAll = false;
    this.catalog.selectedCategoryId = catId;
    this.#notify();
  }

  seleccionarTodasCategoriasCatalogo() {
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
    if (this.esSimulacion) return;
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
    if (this.#bloquearSiSimulacion('Consultar el catálogo')) return;
    if (!(await this.verificarVigenciaLocal())) return;
    this.catalog.isLoading = true;
    this.catalog.error = null;
    this.#notify();
    try {
      const items = await this.api.consultarCatalogoProductos({ accessToken: this.session.accessToken });
      this.catalog.productos = items;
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
    if (this.#bloquearSiSimulacion('Pagar un servicio')) return;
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

  async prevalidarYRevisar({ montoRaw, destinoModo, destinoRaw }) {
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
    const cleanDest = String(destinoRaw ?? '').trim();
    let telefono = null;
    let referencia = null;
    if (destinoModo === 'telefono') {
      if (!/^\d{10}$/.test(cleanDest)) {
        this.purchase.localValidationError = 'El teléfono debe contener exactamente 10 dígitos numéricos.';
        this.#notify();
        return;
      }
      telefono = cleanDest;
    } else if (destinoModo === 'referencia') {
      if (!cleanDest) {
        this.purchase.localValidationError = 'Ingresa la referencia requerida para validar en servidor.';
        this.#notify();
        return;
      }
      referencia = cleanDest;
    }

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
      if (await this.#handleApiError(err, 'No se pudo prevalidar la operación')) return;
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
    if (!(await this.verificarVigenciaLocal())) return;
    this.purchase.isSubmitting = true;
    this.purchase.error = null;
    this.purchase.noRegistrada = false;
    this.#notify();
    try {
      const op = await this.api.crearPagoIdempotente({
        accessToken: this.session.accessToken,
        idempotencyKey: this.purchase.idempotencyKey,
        solicitud: this.purchase.solicitudConfirmada,
      });
      await this.#aplicarEstadoOperacion(op);
    } catch (err) {
      if (await this.#handleApiError(err, 'No pudimos confirmar tu pago')) return;
      if (this.#esIncertidumbreComunicacion(err)) {
        this.purchase.error = this.#feedbackFromError(err, 'Comunicación incierta');
        this.purchase.outcomeKind = 'uncertain';
        this.purchase.stage = 'result';
      } else {
        this.purchase.error = this.#feedbackFromError(err, `Operación rechazada (${err.codigo || 'ERROR'})`);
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
      if (await this.#handleApiError(err, 'No se pudo consultar la operación')) return;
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
      if (await this.#handleApiError(err, 'No se pudo conciliar la operación')) return;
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
    if (this.#bloquearSiSimulacion('Consultar el historial')) return;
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
    if (this.#bloquearSiSimulacion('Consultar un comprobante')) return;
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
}
