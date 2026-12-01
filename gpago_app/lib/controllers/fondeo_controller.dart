import 'package:flutter/foundation.dart';
import '../models/auth_models.dart';
import '../models/fondeo_models.dart';
import '../services/gpago_api_client.dart';
import 'purchase_controller.dart' show generateUuidV4Key;

enum FondeoStage { buscar, cuentas, formulario, confirmar, constancia }

/// Controlador del fondeo administrativo de demostración (solo EJECUTIVO con
/// permiso explícito; el backend revalida rol y permiso en cada petición —
/// ocultar esta pantalla nunca sustituye esa verificación).
class FondeoController extends ChangeNotifier {
  FondeoController({
    required GpagoApiClient apiClient,
    required this.readAccessToken,
    required this.onUnauthorized,
    String Function()? idempotencyKeyGenerator,
  }) : _api = apiClient,
       _generateKey = idempotencyKeyGenerator ?? generateUuidV4Key;

  final GpagoApiClient _api;
  final String Function() readAccessToken;
  final Future<void> Function(GpagoApiException ex) onUnauthorized;
  final String Function() _generateKey;

  FondeoStage stage = FondeoStage.buscar;
  bool isLoading = false;
  bool isSubmitting = false;
  String? error;

  List<ResumenClienteFondeoDto> resultados = const [];
  bool busquedaHecha = false;
  ResumenClienteFondeoDto? clienteSeleccionado;
  List<CuentaFondeoDto> cuentas = const [];
  CuentaFondeoDto? cuentaSeleccionada;

  String montoTexto = '';
  String motivo = '';
  String referencia = '';
  String? errorMonto;
  String? errorMotivo;
  String? errorReferencia;

  String? _idempotencyKey;
  AbonoDemoDto? abono;

  /// Reinicia todo el flujo: nunca se conservan datos de un cliente u
  /// operación anterior.
  void reiniciar() {
    stage = FondeoStage.buscar;
    isLoading = false;
    isSubmitting = false;
    error = null;
    resultados = const [];
    busquedaHecha = false;
    clienteSeleccionado = null;
    cuentas = const [];
    cuentaSeleccionada = null;
    montoTexto = '';
    motivo = '';
    referencia = '';
    errorMonto = null;
    errorMotivo = null;
    errorReferencia = null;
    _idempotencyKey = null;
    abono = null;
    notifyListeners();
  }

  Future<void> buscarClientes({String? nombre, String? correo, String? curp}) async {
    if (isLoading) return;
    isLoading = true;
    error = null;
    notifyListeners();
    try {
      final pagina = await _api.buscarClientesEjecutivo(
        accessToken: readAccessToken(),
        nombre: nombre,
        correo: correo,
        curp: curp,
      );
      resultados = pagina.contenido;
      busquedaHecha = true;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      error = _mensajeError(ex, 'No se pudo buscar clientes.');
    } finally {
      isLoading = false;
      notifyListeners();
    }
  }

  Future<void> seleccionarCliente(ResumenClienteFondeoDto cliente) async {
    if (isLoading) return;
    isLoading = true;
    error = null;
    notifyListeners();
    try {
      final todas = await _api.consultarCuentasDeClienteEjecutivo(
        accessToken: readAccessToken(),
        clienteId: cliente.clienteId,
      );
      clienteSeleccionado = cliente;
      cuentas = todas.where((c) => c.activa).toList();
      cuentaSeleccionada = null;
      stage = FondeoStage.cuentas;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      error = _mensajeError(ex, 'No se pudieron consultar las cuentas.');
    } finally {
      isLoading = false;
      notifyListeners();
    }
  }

  void volverABuscar() => reiniciar();

  void volverACuentas() {
    stage = FondeoStage.cuentas;
    montoTexto = '';
    motivo = '';
    referencia = '';
    errorMonto = null;
    errorMotivo = null;
    errorReferencia = null;
    _idempotencyKey = null;
    notifyListeners();
  }

  void seleccionarCuenta(CuentaFondeoDto cuenta) {
    cuentaSeleccionada = cuenta;
    montoTexto = '';
    motivo = '';
    referencia = '';
    errorMonto = null;
    errorMotivo = null;
    errorReferencia = null;
    stage = FondeoStage.formulario;
    notifyListeners();
  }

  void actualizarMonto(String v) {
    montoTexto = v;
    errorMonto = null;
    notifyListeners();
  }

  void actualizarMotivo(String v) {
    motivo = v;
    errorMotivo = null;
    notifyListeners();
  }

  void actualizarReferencia(String v) {
    referencia = v;
    errorReferencia = null;
    notifyListeners();
  }

  static final RegExp _montoValido = RegExp(r'^\d+(\.\d{1,2})?$');

  /// Paso de revisión explícita: nunca se registra un abono sin confirmación.
  bool revisar() {
    final montoNormalizado = montoTexto.trim().replaceAll(',', '.');
    errorMonto = montoNormalizado.isEmpty
        ? 'El importe es obligatorio.'
        : !_montoValido.hasMatch(montoNormalizado)
        ? 'Usa un importe en pesos con máximo dos decimales.'
        : (double.tryParse(montoNormalizado) ?? 0) <= 0
        ? 'El importe debe ser mayor a cero.'
        : null;
    errorMotivo = motivo.trim().isEmpty
        ? 'El motivo es obligatorio.'
        : motivo.trim().length > 140
        ? 'El motivo no puede exceder 140 caracteres.'
        : null;
    errorReferencia = referencia.trim().length > 60
        ? 'La referencia no puede exceder 60 caracteres.'
        : null;
    notifyListeners();
    if (errorMonto != null || errorMotivo != null || errorReferencia != null) {
      return false;
    }
    _idempotencyKey ??= _generateKey();
    stage = FondeoStage.confirmar;
    notifyListeners();
    return true;
  }

  void volverAFormulario() {
    stage = FondeoStage.formulario;
    notifyListeners();
  }

  Future<void> confirmarYEnviar() async {
    if (isSubmitting || cuentaSeleccionada == null || _idempotencyKey == null) return;
    isSubmitting = true;
    error = null;
    notifyListeners();
    try {
      final montoNormalizado = montoTexto.trim().replaceAll(',', '.');
      final resultado = await _api.registrarAbonoDemo(
        accessToken: readAccessToken(),
        idempotencyKey: _idempotencyKey!,
        solicitud: SolicitudAbonoDemoDto(
          cuentaId: cuentaSeleccionada!.cuentaId,
          monto: double.parse(montoNormalizado),
          motivo: motivo.trim(),
          referencia: referencia.trim().isEmpty ? null : referencia.trim(),
        ),
      );
      abono = resultado;
      stage = FondeoStage.constancia;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      switch (ex.codigo) {
        case 'FONDEO_DEMO_DESHABILITADO':
          error = 'Este servidor no tiene habilitado el fondeo administrativo de demostración.';
        case 'IDEMPOTENCIA_CONFLICTO':
          error = 'Ya se envió un abono distinto con esta misma operación. Vuelve a capturar los datos.';
          _idempotencyKey = _generateKey();
        case 'REFERENCIA_DUPLICADA':
          error = 'Esa referencia ya se usó para acreditar un abono. No se duplicó ningún depósito.';
        case 'CUENTA_INACTIVA':
          error = 'La cuenta o el cliente ya no están activos.';
        case 'IMPORTE_EXCEDE_LIMITE':
          error = 'El importe supera el máximo permitido para abonos de demostración.';
        default:
          error = _mensajeError(ex, 'No se pudo registrar el abono.');
      }
    } finally {
      isSubmitting = false;
      notifyListeners();
    }
  }

  String _mensajeError(GpagoApiException ex, String fallback) {
    if (ex.statusCode == 403) {
      return 'No tienes permiso para esta operación. Tu sesión sigue activa.';
    }
    if (ex.isNetworkError) {
      return 'No pudimos comunicarnos con GPago. Revisa tu conexión e intenta de nuevo.';
    }
    return ex.mensaje.isNotEmpty ? ex.mensaje : fallback;
  }
}

/// Estado y carga de los abonos de demostración propios (vista del cliente
/// dueño de la cuenta, dentro de Historial/Perfil).
class MisAbonosDemoController extends ChangeNotifier {
  MisAbonosDemoController({required GpagoApiClient apiClient}) : _api = apiClient;

  final GpagoApiClient _api;
  bool isLoading = false;
  bool hasLoadedOnce = false;
  String? error;
  List<AbonoClienteDemoDto> items = const [];

  Future<void> cargar({
    required String accessToken,
    required Future<void> Function(GpagoApiException ex) onUnauthorized,
  }) async {
    if (isLoading) return;
    isLoading = true;
    error = null;
    notifyListeners();
    try {
      final pagina = await _api.listarAbonosPropios(accessToken: accessToken, page: 0, size: 5);
      items = pagina.contenido;
      hasLoadedOnce = true;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      error = 'No se pudieron cargar tus abonos de demostración.';
    } finally {
      isLoading = false;
      notifyListeners();
    }
  }

  void limpiar() {
    isLoading = false;
    hasLoadedOnce = false;
    error = null;
    items = const [];
    notifyListeners();
  }
}
