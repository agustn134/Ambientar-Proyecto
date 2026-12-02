import 'package:flutter/foundation.dart';

import 'dart:async';

import '../validation/identificadores_sugeridos.dart';

import '../models/auth_models.dart';
import '../models/gpago_error_info.dart';
import '../models/registro_ingresos.dart';
import '../models/registro_models.dart';
import '../services/gpago_api_client.dart';
import '../validation/registro_validators.dart';

/// Estado de carga de un catálogo (sexos, países…).
class EstadoCatalogo<T> {
  const EstadoCatalogo({
    this.cargando = false,
    this.items = const [],
    this.error,
    this.cargado = false,
  });

  final bool cargando;
  final List<T> items;
  final GpagoErrorInfo? error;
  final bool cargado;
}

/// Asentamientos del código postal vigente.
class EstadoAsentamientos {
  const EstadoAsentamientos({
    this.codigoPostal = '',
    this.cargando = false,
    this.items = const [],
    this.error,
  });

  /// Código postal al que pertenece este estado (o vacío si no hay consulta).
  final String codigoPostal;
  final bool cargando;
  final List<AsentamientoDto> items;
  final GpagoErrorInfo? error;
}

/// Lógica del registro de cliente (`POST /clientes`).
///
/// Mantiene el formulario SOLO en memoria: contraseñas y datos personales no
/// se guardan en almacenamiento persistente ni se registran en logs. La
/// validación vive en [RegistroValidators]; este controlador orquesta pasos,
/// catálogos, código postal y envío.
class RegistroController extends ChangeNotifier {
  RegistroController({
    required GpagoApiClient apiClient,
    DateTime Function()? ahora,
    this.edicion,
    this.accessToken,
    this.onUnauthorized,
  }) : _api = apiClient,
       _ahora = ahora ?? DateTime.now {
    if (edicion != null) {
      final c = Map<String, dynamic>.from(edicion!['cliente'] as Map);
      final datos = <String, dynamic>{
        ...edicion!,
        ...c,
        ...?edicion!['domicilio'] as Map<String, dynamic>?,
        ...?edicion!['informacionLaboral'] as Map<String, dynamic>?,
        'correoElectronico': c['correo'],
      };
      for (final campo in RegistroCampo.values) {
        _valores[campo] = datos[campo.name]?.toString() ?? '';
      }
      // El rango es solo de referencia: se deduce de la ocupación y el ingreso.
      final monto = double.tryParse(_valores[RegistroCampo.ingresoMensual] ?? '');
      _valores[RegistroCampo.rangoIngreso] = monto == null
          ? ''
          : (rangoParaMonto(_valores[RegistroCampo.ocupacion], monto)?.id ?? '');
    }
  }

  final Map<String, dynamic>? edicion;
  final String? accessToken;
  final VoidCallback? onUnauthorized;
  bool get esEdicion => edicion != null;
  bool inmutable(RegistroCampo campo) =>
      esEdicion &&
      {
        RegistroCampo.curp,
        RegistroCampo.rfc,
        RegistroCampo.correoElectronico,
      }.contains(campo);

  static const int totalPasos = 7;
  static const String _mensajeCodigoPostalSinResultados =
      'No encontramos asentamientos para este código postal';

  final GpagoApiClient _api;
  final DateTime Function() _ahora;

  final Map<RegistroCampo, String> _valores = {};
  final Map<RegistroCampo, String> _errores = {};
  final Map<CatalogoRegistro, EstadoCatalogo<OpcionCatalogoDto>> _catalogos = {
    for (final c in CatalogoRegistro.values) c: const EstadoCatalogo(),
  };

  EstadoAsentamientos _asentamientos = const EstadoAsentamientos();
  int _secuenciaCodigoPostal = 0;
  int _paso = 0;
  bool _enviando = false;
  bool _exitoso = false;
  bool _disposed = false;
  GpagoErrorInfo? _errorGeneral;
  RegistroExitoso? _resultado;

  int get paso => _paso;
  bool get esUltimoPaso => _paso == totalPasos - 1;
  String _prefijoRfc = '', _prefijoCurp = '';
  bool verificandoCorreo = false;
  String _correoVerificado = '';
  bool? _correoDisponible;
  int _secuenciaCorreo = 0;
  Future<bool>? _verificacionCorreoEnCurso;
  String get ayudaIdentificadores =>
      'Sugerencia parcial: completa los últimos 3 caracteres del RFC y los últimos 2 de la CURP según tus documentos. Revisa la información; no es una consulta oficial.';
  bool get enviando => _enviando;
  bool get exitoso => _exitoso;
  GpagoErrorInfo? get errorGeneral => _errorGeneral;
  RegistroExitoso? get resultado => _resultado;
  EstadoAsentamientos get asentamientos => _asentamientos;

  /// Hay datos escritos que se perderían al salir.
  bool get hayCambios => !_exitoso && _valores.values.any((v) => v.isNotEmpty);

  String valor(RegistroCampo campo) => _valores[campo] ?? '';

  /// Ocupaciones del catálogo del servidor; si no responde, las de respaldo.
  /// Si la ocupación guardada no está en la lista, se conserva como opción.
  List<String> get opcionesOcupacion {
    final api = catalogo(CatalogoRegistro.ocupaciones).items;
    final base = api.isNotEmpty
        ? api.map((o) => o.descripcion).toList()
        : List<String>.of(ocupacionesRespaldo);
    final actual = valor(RegistroCampo.ocupacion).trim();
    if (actual.isNotEmpty && !base.contains(actual)) base.add(actual);
    return base;
  }
  String? error(RegistroCampo campo) => _errores[campo];
  EstadoCatalogo<OpcionCatalogoDto> catalogo(CatalogoRegistro c) =>
      _catalogos[c]!;

  /// Descripción de la opción elegida (para la revisión), si existe.
  String? descripcionDe(RegistroCampo campo) {
    final catalogo = _catalogoDe(campo);
    final id = int.tryParse(valor(campo));
    if (catalogo == null || id == null) return null;
    for (final o in _catalogos[catalogo]!.items) {
      if (o.id == id) return o.descripcion;
    }
    return null;
  }

  AsentamientoDto? get asentamientoElegido {
    final id = int.tryParse(valor(RegistroCampo.asentamientoId));
    if (id == null) return null;
    for (final a in _asentamientos.items) {
      if (a.id == id) return a;
    }
    return null;
  }

  // ── Catálogos ──────────────────────────────────────────────────────────

  /// Carga los cuatro catálogos que aún no están cargados. Una sola vez por
  /// catálogo; los fallos se reintentan manualmente con [reintentarCatalogo].
  Future<void> cargarCatalogos() async {
    await Future.wait([
      for (final c in CatalogoRegistro.values)
        if (!_catalogos[c]!.cargado && !_catalogos[c]!.cargando)
          _cargarCatalogo(c),
    ]);
  }

  Future<void> reintentarCatalogo(CatalogoRegistro catalogo) =>
      _cargarCatalogo(catalogo);

  Future<void> _cargarCatalogo(CatalogoRegistro catalogo) async {
    _catalogos[catalogo] = const EstadoCatalogo(cargando: true);
    _notificar();
    try {
      final items = await _api.consultarOpcionesCatalogo(catalogo);
      _catalogos[catalogo] = EstadoCatalogo(items: items, cargado: true);
    } on GpagoApiException catch (ex) {
      _catalogos[catalogo] = EstadoCatalogo(
        error: clasificarErrorConsultaPublica(ex),
      );
    }
    _notificar();
  }

  // ── Edición de campos ──────────────────────────────────────────────────

  /// Guarda el valor tal como se escribió (sin recortar contraseñas) y
  /// retira el error del campo; un error del servidor deja de aplicar en
  /// cuanto la persona edita ese dato.
  void cambiar(RegistroCampo campo, String texto) {
    final anterior = _valores[campo] ?? '';
    _valores[campo] = texto;
    if (!esEdicion) {
      final prefijos = IdentificadoresSugeridos.sugerir(
        nombre: valor(RegistroCampo.nombre),
        segundoNombre: valor(RegistroCampo.segundoNombre),
        paterno: valor(RegistroCampo.apellidoPaterno),
        materno: valor(RegistroCampo.apellidoMaterno),
        fecha: valor(RegistroCampo.fechaNacimiento),
        sexo: valor(RegistroCampo.sexoId),
        entidad: valor(RegistroCampo.estadoNacimiento),
      );
      if (prefijos.rfc.isNotEmpty &&
          (valor(RegistroCampo.rfc).isEmpty ||
              valor(RegistroCampo.rfc) == _prefijoRfc)) {
        _valores[RegistroCampo.rfc] = prefijos.rfc;
      }
      if (prefijos.curp.isNotEmpty &&
          (valor(RegistroCampo.curp).isEmpty ||
              valor(RegistroCampo.curp) == _prefijoCurp)) {
        _valores[RegistroCampo.curp] = prefijos.curp;
      }
      _prefijoRfc = prefijos.rfc;
      _prefijoCurp = prefijos.curp;
    }
    if (valor(campo).isNotEmpty || _errores.containsKey(campo)) {
      _aplicarValidacion(campo);
    }
    if (campo == RegistroCampo.correoElectronico) {
      _correoVerificado = '';
      _correoDisponible = null;
      _secuenciaCorreo++;
    }
    if (campo == RegistroCampo.ocupacion) {
      // El tabulador depende de la ocupación: se vuelve a elegir el rango.
      _valores[RegistroCampo.rangoIngreso] = '';
      _errores.remove(RegistroCampo.rangoIngreso);
      if (valor(RegistroCampo.ingresoMensual).isNotEmpty) {
        _aplicarValidacion(RegistroCampo.ingresoMensual);
      }
    }
    if (campo == RegistroCampo.rangoIngreso &&
        valor(RegistroCampo.ingresoMensual).isNotEmpty) {
      _aplicarValidacion(RegistroCampo.ingresoMensual);
    }
    _errorGeneral = null;
    if (campo == RegistroCampo.password) {
      _errores.remove(RegistroCampo.confirmacionPassword);
    }
    if (campo == RegistroCampo.codigoPostal &&
        RegistroNormalizador.texto(anterior) !=
            RegistroNormalizador.texto(texto)) {
      _alCambiarCodigoPostal(RegistroNormalizador.texto(texto));
    }
    _notificar();
  }

  /// Valida un campo al salir de él.
  void salir(RegistroCampo campo) {
    if ((_valores[campo] ?? '').isEmpty && !esObligatorio(campo)) {
      _errores.remove(campo);
    } else {
      _aplicarValidacion(campo);
    }
    _notificar();
    if (campo == RegistroCampo.correoElectronico &&
        !esEdicion &&
        RegistroValidators.correo(valor(campo)) == null) {
      unawaited(verificarCorreo());
    }
  }

  Future<bool> verificarCorreo() {
    if (esEdicion) return Future.value(true);
    final correo = valor(RegistroCampo.correoElectronico).trim().toLowerCase();
    if (_correoVerificado == correo && _correoDisponible != null) {
      if (!_correoDisponible!) {
        _errores[RegistroCampo.correoElectronico] =
            'Este correo ya está registrado. Usa otro o inicia sesión.';
      }
      return Future.value(_correoDisponible!);
    }
    if (RegistroValidators.correo(correo) != null) return Future.value(false);
    if (_verificacionCorreoEnCurso != null) {
      return _verificacionCorreoEnCurso!;
    }
    final secuencia = ++_secuenciaCorreo;
    verificandoCorreo = true;
    _notificar();
    final futuro = () async {
      try {
        final disponible = await _api.consultarDisponibilidadCorreo(correo);
        if (_disposed || secuencia != _secuenciaCorreo) return false;
        _correoVerificado = correo;
        _correoDisponible = disponible;
        if (!disponible) {
          _errores[RegistroCampo.correoElectronico] =
              'Este correo ya está registrado. Usa otro o inicia sesión.';
        } else {
          _errores.remove(RegistroCampo.correoElectronico);
        }
        return disponible;
      } on GpagoApiException catch (ex) {
        if (!_disposed) {
          final info = clasificarErrorConsultaPublica(ex);
          _errorGeneral = GpagoErrorInfo(
            kind: info.kind,
            titulo: 'No se pudo verificar el correo',
            mensaje: info.kind == GpagoErrorKind.limiteSolicitudes
                ? info.mensaje
                : 'Intenta nuevamente antes de continuar.',
            accion: info.accion,
          );
        }
        return false;
      } finally {
        verificandoCorreo = false;
        _verificacionCorreoEnCurso = null;
        _notificar();
      }
    }();
    _verificacionCorreoEnCurso = futuro;
    return futuro;
  }

  Future<RegistroCampo?> avanzar() async {
    if (_verificacionCorreoEnCurso != null) {
      await _verificacionCorreoEnCurso;
    }
    if (_paso == 4 && !esEdicion) {
      if (_correoVerificado !=
          valor(RegistroCampo.correoElectronico).trim().toLowerCase()) {
        if (!await verificarCorreo()) return RegistroCampo.correoElectronico;
      } else if (_correoDisponible != true) {
        return RegistroCampo.correoElectronico;
      }
    }
    return siguiente();
  }

  bool esObligatorio(RegistroCampo campo) => switch (campo) {
    RegistroCampo.segundoNombre ||
    RegistroCampo.telefonoAlternativo ||
    RegistroCampo.numeroInterior => false,
    RegistroCampo.estadoNacimiento => false,
    _ => true,
  };

  void _aplicarValidacion(RegistroCampo campo) {
    final mensaje = _mensajeDe(campo);
    if (mensaje == null) {
      _errores.remove(campo);
    } else {
      _errores[campo] = mensaje;
    }
  }

  String? _mensajeDe(RegistroCampo campo) {
    if (esEdicion &&
        {
          RegistroCampo.curp,
          RegistroCampo.rfc,
          RegistroCampo.password,
          RegistroCampo.confirmacionPassword,
        }.contains(campo)) {
      return null;
    }
    final v = valor(campo);
    return switch (campo) {
      RegistroCampo.estadoNacimiento =>
        v.isEmpty
            ? null
            : RegistroValidators.seleccion(
                v,
                _ids(CatalogoRegistro.entidadesNacimiento),
                etiqueta: 'entidad de nacimiento',
              ),
      RegistroCampo.nombre => RegistroValidators.nombre(v),
      RegistroCampo.segundoNombre => RegistroValidators.segundoNombre(v),
      RegistroCampo.apellidoPaterno => RegistroValidators.apellidoPaterno(v),
      RegistroCampo.apellidoMaterno => RegistroValidators.apellidoMaterno(v),
      RegistroCampo.fechaNacimiento => RegistroValidators.fechaNacimiento(
        v,
        hoy: _ahora(),
      ),
      RegistroCampo.curp => RegistroValidators.curp(v),
      RegistroCampo.rfc => RegistroValidators.rfc(v),
      RegistroCampo.sexoId => RegistroValidators.seleccion(
        v,
        _ids(CatalogoRegistro.sexos),
        etiqueta: 'sexo',
      ),
      RegistroCampo.nacionalidadId => RegistroValidators.seleccion(
        v,
        _ids(CatalogoRegistro.nacionalidades),
        etiqueta: 'nacionalidad',
        articulo: 'la',
      ),
      RegistroCampo.estadoCivilId => RegistroValidators.seleccion(
        v,
        _ids(CatalogoRegistro.estadosCiviles),
        etiqueta: 'estado civil',
      ),
      RegistroCampo.correoElectronico =>
        _correoDisponible == false && _correoVerificado == v.trim().toLowerCase()
            ? 'Este correo ya está registrado. Usa otro o inicia sesión.'
            : RegistroValidators.correo(v),
      RegistroCampo.telefonoMovil => RegistroValidators.telefonoMovil(v),
      RegistroCampo.telefonoAlternativo =>
        RegistroValidators.telefonoAlternativo(v),
      RegistroCampo.paisId => RegistroValidators.seleccion(
        v,
        _ids(CatalogoRegistro.paises),
        etiqueta: 'país',
      ),
      RegistroCampo.codigoPostal => RegistroValidators.codigoPostal(v),
      RegistroCampo.asentamientoId => RegistroValidators.seleccion(
        v,
        _asentamientos.items.map((a) => a.id),
        etiqueta: 'asentamiento',
      ),
      RegistroCampo.calle => RegistroValidators.calle(v),
      RegistroCampo.numeroExterior => RegistroValidators.numeroExterior(v),
      RegistroCampo.numeroInterior => RegistroValidators.numeroInterior(v),
      RegistroCampo.ocupacion => RegistroValidators.ocupacion(v),
      RegistroCampo.rangoIngreso => RegistroValidators.rangoIngreso(
        valor(RegistroCampo.ocupacion),
        v,
      ),
      RegistroCampo.empresa => RegistroValidators.empresa(v),
      RegistroCampo.ingresoMensual => RegistroValidators.ingresoMensual(
        v,
        rango: rangoPorId(
          valor(RegistroCampo.ocupacion),
          valor(RegistroCampo.rangoIngreso),
        ),
      ),
      RegistroCampo.password => RegistroValidators.password(v),
      RegistroCampo.confirmacionPassword =>
        RegistroValidators.confirmacionPassword(
          valor(RegistroCampo.password),
          v,
        ),
    };
  }

  Iterable<int> _ids(CatalogoRegistro c) =>
      _catalogos[c]!.items.map((o) => o.id);

  CatalogoRegistro? _catalogoDe(RegistroCampo campo) => switch (campo) {
    RegistroCampo.sexoId => CatalogoRegistro.sexos,
    RegistroCampo.nacionalidadId => CatalogoRegistro.nacionalidades,
    RegistroCampo.estadoCivilId => CatalogoRegistro.estadosCiviles,
    RegistroCampo.paisId => CatalogoRegistro.paises,
    RegistroCampo.estadoNacimiento => CatalogoRegistro.entidadesNacimiento,
    _ => null,
  };

  // ── Código postal y asentamiento ───────────────────────────────────────

  void _alCambiarCodigoPostal(String codigoPostal) {
    // Limpia lo que dependía del código anterior e invalida cualquier
    // consulta en vuelo: su respuesta ya no corresponde a lo que se ve.
    _valores[RegistroCampo.asentamientoId] = '';
    _errores.remove(RegistroCampo.asentamientoId);
    _asentamientos = const EstadoAsentamientos();
    final secuencia = ++_secuenciaCodigoPostal;
    if (RegistroValidators.codigoPostal(codigoPostal) == null) {
      _consultarAsentamientos(codigoPostal, secuencia);
    }
  }

  Future<void> reintentarAsentamientos() async {
    final cp = RegistroNormalizador.texto(valor(RegistroCampo.codigoPostal));
    if (RegistroValidators.codigoPostal(cp) != null) return;
    final secuencia = ++_secuenciaCodigoPostal;
    await _consultarAsentamientos(cp, secuencia);
  }

  Future<void> _consultarAsentamientos(String cp, int secuencia) async {
    _asentamientos = EstadoAsentamientos(codigoPostal: cp, cargando: true);
    _notificar();
    try {
      final items = await _api.consultarAsentamientos(cp);
      if (secuencia != _secuenciaCodigoPostal) return; // respuesta atrasada
      _asentamientos = EstadoAsentamientos(codigoPostal: cp, items: items);
      if (items.isEmpty) {
        _errores[RegistroCampo.codigoPostal] =
            _mensajeCodigoPostalSinResultados;
      }
    } on GpagoApiException catch (ex) {
      if (secuencia != _secuenciaCodigoPostal) return;
      _asentamientos = EstadoAsentamientos(
        codigoPostal: cp,
        error: clasificarErrorConsultaPublica(ex),
      );
    }
    _notificar();
  }

  // ── Navegación entre pasos ─────────────────────────────────────────────

  /// Valida el paso actual. Devuelve el primer campo inválido, o `null` y
  /// avanza si todo es correcto.
  RegistroCampo? siguiente() {
    final invalido = _validarPaso(_paso);
    if (invalido == null && _paso < totalPasos - 1) _paso++;
    _notificar();
    return invalido;
  }

  void anterior() {
    if (_paso > 0) {
      _paso--;
      _notificar();
    }
  }

  void irAPaso(int paso) {
    if (paso < 0 || paso >= totalPasos || paso == _paso) return;
    _paso = paso;
    _notificar();
  }

  RegistroCampo? _validarPaso(int paso) {
    RegistroCampo? primero;
    for (final campo in RegistroCampo.delPaso(paso)) {
      _aplicarValidacion(campo);
      if (primero == null && _errores.containsKey(campo)) primero = campo;
    }
    return primero;
  }

  // ── Envío ──────────────────────────────────────────────────────────────

  void descartarErrorGeneral() {
    if (_errorGeneral == null) return;
    _errorGeneral = null;
    _notificar();
  }

  /// Envía el registro una sola vez por pulsación efectiva. Devuelve el
  /// primer campo con error (local o del servidor) para enfocarlo, o `null`.
  /// Un timeout NO se reenvía: queda como resultado no confirmado.
  Future<RegistroCampo?> enviar() async {
    if (_enviando || _exitoso) return null;
    for (var p = 0; p < totalPasos; p++) {
      final invalido = _validarPaso(p);
      if (invalido != null) {
        _paso = invalido.paso;
        _notificar();
        return invalido;
      }
    }
    final request = _construirSolicitud();
    _enviando = true;
    _errorGeneral = null;
    _notificar();
    RegistroCampo? campoConError;
    try {
      if (esEdicion) {
        final datos = request.toJson()
          ..remove('curp')
          ..remove('rfc')
          ..remove('password');
        datos['version'] = (edicion!['cliente'] as Map)['version'];
        await _api.gestion(
          accion: 'editar',
          accessToken: accessToken!,
          datos: {
            'id': (edicion!['cliente'] as Map)['clienteId'],
            'datos': datos,
          },
        );
      } else {
        await _api.registrarCliente(request);
      }
      _exitoso = true;
      _resultado = RegistroExitoso(correo: request.correoElectronico);
      // Las contraseñas no se conservan ni un instante más de lo necesario.
      _valores[RegistroCampo.password] = '';
      _valores[RegistroCampo.confirmacionPassword] = '';
    } on GpagoApiException catch (ex) {
      if (esEdicion && ex.statusCode == 401) onUnauthorized?.call();
      if(ex.statusCode==409) {_correoVerificado='';_correoDisponible=null;}
      campoConError = _registrarErrorDelServidor(ex);
    } finally {
      _enviando = false;
      _notificar();
    }
    return campoConError;
  }

  RegistroClienteRequestDto _construirSolicitud() {
    return RegistroClienteRequestDto(
      nombre: RegistroNormalizador.texto(valor(RegistroCampo.nombre)),
      segundoNombre: RegistroNormalizador.opcional(
        valor(RegistroCampo.segundoNombre),
      ),
      apellidoPaterno: RegistroNormalizador.texto(
        valor(RegistroCampo.apellidoPaterno),
      ),
      apellidoMaterno: RegistroNormalizador.texto(
        valor(RegistroCampo.apellidoMaterno),
      ),
      fechaNacimiento: RegistroValidators.formatoFecha(
        RegistroValidators.parseFecha(valor(RegistroCampo.fechaNacimiento))!,
      ),
      curp: RegistroNormalizador.curp(valor(RegistroCampo.curp)),
      rfc: RegistroNormalizador.rfc(valor(RegistroCampo.rfc)),
      sexoId: int.parse(valor(RegistroCampo.sexoId)),
      nacionalidadId: int.parse(valor(RegistroCampo.nacionalidadId)),
      estadoCivilId: int.parse(valor(RegistroCampo.estadoCivilId)),
      correoElectronico: RegistroNormalizador.correo(
        valor(RegistroCampo.correoElectronico),
      ),
      telefonoMovil: RegistroNormalizador.texto(
        valor(RegistroCampo.telefonoMovil),
      ),
      telefonoAlternativo: RegistroNormalizador.opcional(
        valor(RegistroCampo.telefonoAlternativo),
      ),
      domicilio: DomicilioRegistroDto(
        calle: RegistroNormalizador.texto(valor(RegistroCampo.calle)),
        numeroExterior: RegistroNormalizador.texto(
          valor(RegistroCampo.numeroExterior),
        ),
        numeroInterior: RegistroNormalizador.opcional(
          valor(RegistroCampo.numeroInterior),
        ),
        asentamientoId: int.parse(valor(RegistroCampo.asentamientoId)),
        codigoPostal: RegistroNormalizador.texto(
          valor(RegistroCampo.codigoPostal),
        ),
        paisId: int.parse(valor(RegistroCampo.paisId)),
      ),
      informacionLaboral: LaboralRegistroDto(
        ocupacion: RegistroNormalizador.texto(valor(RegistroCampo.ocupacion)),
        empresa: RegistroNormalizador.texto(valor(RegistroCampo.empresa)),
        ingresoMensual: RegistroValidators.parseIngreso(
          valor(RegistroCampo.ingresoMensual),
        )!,
      ),
      password: valor(RegistroCampo.password),
    );
  }

  /// Traduce la respuesta de error a mensajes por campo y un aviso general.
  /// Devuelve el primer campo afectado (en el orden del formulario).
  RegistroCampo? _registrarErrorDelServidor(GpagoApiException ex) {
    final info = clasificarErrorRegistro(ex, edicion: esEdicion);
    final afectados = <RegistroCampo>{};
    var sinCampo = false;
    for (final e in ex.errores) {
      final campo = RegistroCampo.desdeApi(
        e.campo.replaceFirst(RegExp(r'^datos\.'), ''),
      );
      if (campo == null || e.mensaje.isEmpty) {
        sinCampo = true;
        continue;
      }
      _errores[campo] = e.mensaje;
      afectados.add(campo);
    }
    if (info.kind == GpagoErrorKind.validacion) {
      _errorGeneral = GpagoErrorInfo(
        kind: info.kind,
        titulo: info.titulo,
        mensaje: afectados.isNotEmpty && !sinCampo
            ? 'Corrige los campos marcados e inténtalo de nuevo.'
            : 'Revisa los datos del formulario e inténtalo de nuevo.',
        accion: info.accion,
      );
    } else {
      _errorGeneral = info;
    }
    final ordenados = RegistroCampo.values.where(afectados.contains).toList();
    if (ordenados.isEmpty) return null;
    _paso = ordenados.first.paso;
    return ordenados.first;
  }

  void _notificar() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _secuenciaCodigoPostal++; // descarta respuestas en vuelo
    _valores.clear();
    super.dispose();
  }
}

/// Texto de importe legible para la revisión (`$12,500.50 MXN`).
String formatoIngresoMensual(String raw) =>
    RegistroValidators.parseIngreso(raw)?.formato() ?? raw;
