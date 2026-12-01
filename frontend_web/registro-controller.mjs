import {
  CAMPOS,
  PASOS,
  campoDesdeApi,
  camposDelPaso,
  clasificarErrorConsultaPublica,
  clasificarErrorRegistro,
  construirSolicitudRegistro,
  validarPaso,
} from './registro.mjs';

const CATALOGOS = Object.freeze({
  sexos: 'sexos',
  nacionalidades: 'nacionalidades',
  estadosCiviles: 'estados-civiles',
  paises: 'paises',
});

const valoresIniciales = () => ({
  nombre: '', segundoNombre: '', apellidoPaterno: '', apellidoMaterno: '',
  fechaNacimiento: '', curp: '', rfc: '', sexoId: '', nacionalidadId: '', estadoCivilId: '',
  correoElectronico: '', telefonoMovil: '', telefonoAlternativo: '',
  paisId: '', codigoPostal: '', asentamientoId: '', calle: '', numeroExterior: '', numeroInterior: '',
  ocupacion: '', empresa: '', ingresoMensual: '', password: '', confirmacionPassword: '',
});

const estadoCatalogoVacio = () => ({ items: [], loading: false, loaded: false, error: null });

/**
 * Estado y reglas del formulario "Crear cuenta" (3 pasos), independiente del DOM.
 *  - Un único envío en vuelo; nunca reenvía por su cuenta (POST /clientes no es idempotente).
 *  - Un timeout/5xx deja el resultado como "no confirmado" y conserva los datos en pantalla.
 *  - La contraseña vive solo en memoria y se borra al terminar con éxito o al salir.
 */
export class GpagoRegistroController {
  #notify;

  constructor({ api, notify = () => {}, hoy = undefined, edicion = null } = {}) {
    this.api = api;
    this.#notify = notify;
    this.hoy = hoy;
    this.edicion = edicion;
    this.pasos = PASOS;
    this.reiniciar();
  }

  reiniciar() {
    this.paso = 0;
    this.valores = valoresIniciales();
    this.errores = {};
    this.catalogos = {
      sexos: estadoCatalogoVacio(),
      nacionalidades: estadoCatalogoVacio(),
      estadosCiviles: estadoCatalogoVacio(),
      paises: estadoCatalogoVacio(),
    };
    this.asentamientos = { items: [], loading: false, error: null, consultado: false, codigoPostal: '' };
    this.isSubmitting = false;
    this.feedback = null;
    this.exito = null; // { correo }
    this.#secuenciaCp = 0;
    if (this.edicion) {
      const d = this.edicion.detalle; const c = d.cliente;
      this.valores = { ...this.valores, ...c, ...d.domicilio, ...d.informacionLaboral,
        correoElectronico: c.correo, fechaNacimiento: d.fechaNacimiento,
        sexoId: d.sexoId, nacionalidadId: d.nacionalidadId, estadoCivilId: d.estadoCivilId,
        telefonoMovil: d.telefonoMovil, telefonoAlternativo: d.telefonoAlternativo ?? '' };
      for (const [k,v] of Object.entries(this.valores)) this.valores[k] = String(v ?? '');
    }
  }

  #secuenciaCp = 0;

  get opciones() {
    return {
      sexos: this.catalogos.sexos.items,
      nacionalidades: this.catalogos.nacionalidades.items,
      estadosCiviles: this.catalogos.estadosCiviles.items,
      paises: this.catalogos.paises.items,
      asentamientos: this.asentamientos.items,
    };
  }

  get asentamientoSeleccionado() {
    return this.asentamientos.items.find((a) => String(a.id) === String(this.valores.asentamientoId)) ?? null;
  }

  async cargarCatalogos() {
    await Promise.all(
      Object.keys(CATALOGOS).map((k) => {
        const st = this.catalogos[k];
        return st.loaded || st.loading ? null : this.#cargarCatalogo(k);
      }),
    );
  }

  reintentarCatalogo(clave) {
    return this.#cargarCatalogo(clave);
  }

  async #cargarCatalogo(clave) {
    this.catalogos[clave] = { ...estadoCatalogoVacio(), loading: true };
    this.#notify();
    try {
      const items = await this.api.consultarOpcionesCatalogo({ catalogo: CATALOGOS[clave] });
      this.catalogos[clave] = { items, loading: false, loaded: true, error: null };
    } catch (err) {
      this.catalogos[clave] = { ...estadoCatalogoVacio(), error: clasificarErrorConsultaPublica(err) };
    }
    this.#notify();
  }

  /** Guarda lo escrito sin re-renderizar (evita perder el foco al teclear). */
  setValor(campo, valor) {
    if (!(campo in this.valores)) return;
    this.valores[campo] = String(valor ?? '');
    delete this.errores[campo];
    if (campo === 'password' && this.valores.confirmacionPassword) {
      delete this.errores.confirmacionPassword;
    }
  }

  /** Cambio del código postal: invalida colonias y consulta al llegar a 5 dígitos. */
  async cambiarCodigoPostal(texto) {
    this.setValor('codigoPostal', texto);
    this.valores.asentamientoId = '';
    const cp = this.valores.codigoPostal.trim();
    const secuencia = ++this.#secuenciaCp;
    this.asentamientos = { items: [], loading: false, error: null, consultado: false, codigoPostal: cp };
    if (!/^[0-9]{5}$/.test(cp)) {
      this.#notify();
      return;
    }
    await this.#consultarAsentamientos(cp, secuencia);
  }

  async reintentarAsentamientos() {
    const cp = this.valores.codigoPostal.trim();
    if (!/^[0-9]{5}$/.test(cp)) return;
    await this.#consultarAsentamientos(cp, ++this.#secuenciaCp);
  }

  async #consultarAsentamientos(cp, secuencia) {
    this.asentamientos = { items: [], loading: true, error: null, consultado: false, codigoPostal: cp };
    this.#notify();
    try {
      const items = await this.api.consultarAsentamientos({ codigoPostal: cp });
      if (secuencia !== this.#secuenciaCp) return; // respuesta atrasada
      this.asentamientos = { items, loading: false, error: null, consultado: true, codigoPostal: cp };
      if (items.length === 1) this.valores.asentamientoId = String(items[0].id);
    } catch (err) {
      if (secuencia !== this.#secuenciaCp) return;
      this.asentamientos = {
        items: [], loading: false, consultado: false, codigoPostal: cp,
        error: clasificarErrorConsultaPublica(err),
      };
    }
    this.#notify();
  }

  /** Valida un campo suelto (al salir de él) sin tocar el resto. */
  validarCampo(campo) {
    if (this.edicion && ['curp','rfc','password','confirmacionPassword'].includes(campo)) return null;
    const mapa = validarPaso(CAMPOS[campo].paso, this.valores, this.opciones, this.hoy);
    if (mapa[campo]) this.errores[campo] = mapa[campo];
    else delete this.errores[campo];
    return this.errores[campo] ?? null;
  }

  #validarPasoActual(paso) {
    const errores = validarPaso(paso, this.valores, this.opciones, this.hoy);
    if (this.edicion) for (const k of ['curp','rfc','password','confirmacionPassword']) delete errores[k];
    for (const campo of camposDelPaso(paso)) delete this.errores[campo];
    Object.assign(this.errores, errores);
    return Object.keys(errores);
  }

  /** @returns {string|null} primer campo inválido, o null si avanzó. */
  siguiente() {
    const malos = this.#validarPasoActual(this.paso);
    if (malos.length > 0) {
      this.#notify();
      return malos[0];
    }
    if (this.paso < PASOS.length - 1) this.paso += 1;
    this.feedback = null;
    this.#notify();
    return null;
  }

  anterior() {
    if (this.paso > 0) this.paso -= 1;
    this.feedback = null;
    this.#notify();
  }

  irAPaso(paso) {
    if (paso >= 0 && paso < PASOS.length) {
      this.paso = paso;
      this.#notify();
    }
  }

  /**
   * Envía el alta. Un solo envío en vuelo. Devuelve el primer campo con error (para enfocarlo)
   * o null. El resultado incierto NO se reintenta solo.
   */
  async enviar() {
    if (this.isSubmitting) return null;
    for (let p = 0; p < PASOS.length; p += 1) {
      const malos = this.#validarPasoActual(p);
      if (malos.length > 0) {
        this.paso = p;
        this.feedback = { tone: 'rejected', title: 'Revisa los datos', description: 'Corrige los campos marcados para continuar.' };
        this.#notify();
        return malos[0];
      }
    }
    this.isSubmitting = true;
    this.feedback = null;
    this.#notify();
    let primerCampo = null;
    try {
      const solicitud = construirSolicitudRegistro(this.valores);
      if (this.edicion) {
        const { curp, rfc, password, ...datos } = solicitud;
        await this.api.actualizarCliente({ accessToken: this.edicion.accessToken,
          clienteId: this.edicion.detalle.cliente.clienteId,
          datos: { ...datos, version: this.edicion.detalle.cliente.version } });
      } else await this.api.registrarCliente({ solicitud });
      this.exito = { correo: solicitud.correoElectronico };
      this.valores = valoresIniciales(); // borra contraseña y datos personales de memoria
      this.errores = {};
    } catch (err) {
      const info = clasificarErrorRegistro(err, {edicion: Boolean(this.edicion)});
      this.feedback = { tone: info.tone, title: info.title, description: info.description };
      if (info.kind === 'validacion' || info.kind === 'duplicado') {
        let menorPaso = null;
        for (const e of err?.errores ?? []) {
          const campo = campoDesdeApi(String(e?.campo ?? '').replace(/^datos\./, ''));
          if (!campo) continue;
          this.errores[campo] = String(e?.mensaje || 'Dato no válido');
          primerCampo ??= campo;
          menorPaso = menorPaso === null ? CAMPOS[campo].paso : Math.min(menorPaso, CAMPOS[campo].paso);
        }
        if (menorPaso !== null) this.paso = menorPaso;
      }
    } finally {
      this.isSubmitting = false;
      this.#notify();
    }
    return primerCampo;
  }

  /** Salir del registro descarta todo (incluida la contraseña). */
  descartar() {
    this.reiniciar();
  }

  get hayDatosCapturados() {
    const v = this.valores;
    return Object.entries(v).some(([k, val]) => k !== 'paisId' && String(val).trim() !== '');
  }
}
