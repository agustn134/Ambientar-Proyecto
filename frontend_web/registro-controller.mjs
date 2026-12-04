import {
  CAMPOS,
  PASOS,
  campoDesdeApi,
  camposDelPaso,
  ingresoSugeridoParaOcupacion,
  clasificarErrorConsultaPublica,
  clasificarErrorRegistro,
  construirSolicitudRegistro,
  validarPaso, filtrarCaptura } from './registro.mjs';
import {sugerirIdentificadores} from './identificadores.mjs';

const CATALOGOS = Object.freeze({
  sexos: 'sexos',
  nacionalidades: 'nacionalidades',
  estadosCiviles: 'estados-civiles',
  paises: 'paises',
  entidadesNacimiento:'entidades-nacimiento',
  ocupaciones:'ocupaciones',
});

const valoresIniciales = () => ({
  nombre: '', segundoNombre: '', apellidoPaterno: '', apellidoMaterno: '',
  estadoNacimiento:'',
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

  constructor({ api, notify = () => {}, hoy = undefined, edicion = null, esperasReintentoMs = [1500, 4000] } = {}) {
    this.api = api;
    this.esperasReintentoMs = esperasReintentoMs;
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
    this.mostrar = new Set(); // campos cuyo error ya puede verse (el usuario escribió o intentó avanzar)
    this.intentados = new Set(); // pasos donde el usuario pulsó Continuar
    this.catalogos = {
      sexos: estadoCatalogoVacio(),
      nacionalidades: estadoCatalogoVacio(),
      estadosCiviles: estadoCatalogoVacio(),
      paises: estadoCatalogoVacio(),
      entidadesNacimiento:estadoCatalogoVacio(),
      ocupaciones:estadoCatalogoVacio(),
    };
    this.asentamientos = { items: [], loading: false, error: null, consultado: false, codigoPostal: '' };
    this.isSubmitting = false;
    this.feedback = null;
    this.exito = null; // { correo }
    this.#secuenciaCp = 0;
    this.prefijos={rfc:'',curp:''};
    this.correoVerificado='';this.correoDisponible=null;this.verificandoCorreo=false;
    this.ingresoSugeridoActivo = false;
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
      entidadesNacimiento:this.catalogos.entidadesNacimiento.items,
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
    // Un servidor gratuito que despierta o una base que arranca responde tarde o corta la conexión:
    // se reintenta solo, sin pedirle al usuario que toque "Reintentar" a la primera.
    for (let intento = 0; ; intento += 1) {
      try {
        const items = await this.api.consultarOpcionesCatalogo({ catalogo: CATALOGOS[clave] });
        this.catalogos[clave] = { items, loading: false, loaded: true, error: null };
        break;
      } catch (err) {
        const transitorio = err?.isNetworkError || err?.statusCode === 0 || err?.statusCode >= 500;
        if (transitorio && intento < this.esperasReintentoMs.length) {
          await new Promise((r) => setTimeout(r, this.esperasReintentoMs[intento]));
          continue;
        }
        this.catalogos[clave] = { ...estadoCatalogoVacio(), error: clasificarErrorConsultaPublica(err) };
        break;
      }
    }
    this.#notify();
  }

  /** Guarda lo escrito sin re-renderizar (evita perder el foco al teclear). */
  setValor(campo, valor) {
    if (!(campo in this.valores)) return;
    this.valores[campo] = filtrarCaptura(campo, valor, this.valores[campo]);
    if(!this.edicion) {
      const anterior=this.prefijos;
      const nuevos=sugerirIdentificadores(this.valores);
      for(const k of ['rfc','curp']) {
        if(nuevos[k] && (!this.valores[k] || this.valores[k]===anterior[k])) this.valores[k]=nuevos[k];
      }
      this.prefijos=nuevos;
    }
    if (campo === 'ocupacion') {
      const actual = String(this.valores.ingresoMensual ?? '').trim();
      if (!this.edicion && (!actual || this.ingresoSugeridoActivo)) {
        const sugerido = ingresoSugeridoParaOcupacion(this.valores.ocupacion);
        this.valores.ingresoMensual = sugerido;
        this.ingresoSugeridoActivo = Boolean(sugerido);
        if (sugerido) this.validarCampo('ingresoMensual');
        else delete this.errores.ingresoMensual;
      }
    } else if (campo === 'ingresoMensual') {
      this.ingresoSugeridoActivo = false;
    }
    if(this.valores[campo] || this.errores[campo]) this.validarCampo(campo);
    else delete this.errores[campo];
    // Solo se muestra el error del campo donde se escribe (y solo si ya tiene contenido).
    if (String(this.valores[campo]).trim() !== '') this.mostrar.add(campo);
    else if (!this.intentados.has(CAMPOS[campo]?.paso)) this.mostrar.delete(campo);
    if(campo==='correoElectronico') {this.correoVerificado='';this.correoDisponible=null;}
    if (campo === 'password' && this.valores.confirmacionPassword) {
      delete this.errores.confirmacionPassword;
    }
  }

  async verificarCorreo() {
    if(this.edicion) return true;
    if(this.validarCampo('correoElectronico')) return false;
    const correo=this.valores.correoElectronico.trim().toLowerCase();
    if(this.correoVerificado===correo && this.correoDisponible!==null) {
      if(!this.correoDisponible){this.errores.correoElectronico='Este correo ya está registrado. Usa otro o inicia sesión.';this.mostrar.add('correoElectronico');}
      return this.correoDisponible;
    }
    this.verificandoCorreo=true;this.#notify();
    try {
      const disponible=await this.api.consultarDisponibilidadCorreo({correo});
      if(correo!==this.valores.correoElectronico.trim().toLowerCase())return false;
      this.correoVerificado=correo;this.correoDisponible=disponible;
      if(!disponible){this.errores.correoElectronico='Este correo ya está registrado. Usa otro o inicia sesión.';this.mostrar.add('correoElectronico');}
      else delete this.errores.correoElectronico;
      return disponible;
    } catch {
      this.feedback={tone:'network',title:'No se pudo verificar el correo',description:'Intenta nuevamente antes de continuar.'};return false;
    } finally {this.verificandoCorreo=false;this.#notify();}
  }

  async avanzar() {
    if(this.verificandoCorreo)return null;
    if(this.paso===4 && !this.edicion) {
      if(this.correoVerificado!==this.valores.correoElectronico.trim().toLowerCase()) {
        if(!await this.verificarCorreo())return 'correoElectronico';
      } else if(!this.correoDisponible) return 'correoElectronico';
    }
    return this.siguiente();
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
    if(campo==='correoElectronico' && this.correoDisponible===false && this.correoVerificado===this.valores.correoElectronico.trim().toLowerCase()) {
      this.errores[campo]='Este correo ya está registrado. Usa otro o inicia sesión.';return this.errores[campo];
    }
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
    this.intentados.add(paso);
    for (const campo of camposDelPaso(paso)) this.mostrar.add(campo);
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
      if(err?.statusCode===409){this.correoVerificado='';this.correoDisponible=null;}
      this.feedback = { tone: info.tone, title: info.title, description: info.description };
      if (info.kind === 'validacion' || info.kind === 'duplicado') {
        let menorPaso = null;
        for (const e of err?.errores ?? []) {
          const campo = campoDesdeApi(String(e?.campo ?? '').replace(/^datos\./, ''));
          if (!campo) continue;
          this.errores[campo] = String(e?.mensaje || 'Dato no válido');
          this.mostrar.add(campo);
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

  /** Error de un campo solo si ya debe verse (escrito por el usuario o tras intentar avanzar). */
  errorVisible(campo) {
    return this.mostrar.has(campo) ? (this.errores[campo] ?? '') : '';
  }

  erroresVisibles() {
    return Object.fromEntries(Object.entries(this.errores).filter(([campo]) => this.mostrar.has(campo)));
  }

  get hayDatosCapturados() {
    const v = this.valores;
    return Object.entries(v).some(([k, val]) => k !== 'paisId' && String(val).trim() !== '');
  }
}
