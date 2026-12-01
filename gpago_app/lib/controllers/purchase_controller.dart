import 'dart:math';

import 'package:flutter/foundation.dart';

import '../models/auth_models.dart';
import '../models/catalog_models.dart';
import '../models/gpago_money.dart';
import '../models/purchase_models.dart';
import '../services/gpago_api_client.dart';
import '../validation/gpago_validators.dart';

enum PurchaseFlowStage { capture, review, result }

/// Límites adicionales compatibles con integraciones anteriores.
/// La política de captura y habilitación viene en producto.reglasCompra.
class ReglasDestinoProducto {
  const ReglasDestinoProducto({
    this.referenciaMin,
    this.referenciaMax,
    this.referenciaObligatoria,
  });

  final int? referenciaMin;
  final int? referenciaMax;
  final bool? referenciaObligatoria;
}

/// Campos del formulario de captura que pueden mostrar error propio.
enum PurchaseField { destino, monto }

enum PurchaseOutcomeKind { captured, rejected, pending, uncertainCommunication }

String generateUuidV4Key() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-'
      '${hex.substring(8, 12)}-'
      '${hex.substring(12, 16)}-'
      '${hex.substring(16, 20)}-'
      '${hex.substring(20, 32)}';
}

class PurchaseController extends ChangeNotifier {
  PurchaseController({
    required GpagoApiClient apiClient,
    required this.producto,
    required List<CuentaPropiaDto> cuentas,
    required this.readAccessToken,
    required this.onUnauthorized,
    this.onBalanceUpdated,
    String Function()? idempotencyKeyGenerator,
    this.maxBoundedPolls = 10,
    this.reglasDestino,
  }) : _api = apiClient,
       _generateKey = idempotencyKeyGenerator ?? generateUuidV4Key,
       _cuentas = cuentas.where((c) => c.cuentaId > 0).toList() {
    if (_cuentas.isNotEmpty) {
      _selectedCuenta = _cuentas.firstWhere(
        (c) => c.estatus.toUpperCase() == 'ACTIVA',
        orElse: () => _cuentas.first,
      );
    }
    _destinoModo = _inferInitialDestinoModo(producto);
  }

  final GpagoApiClient _api;
  final ProductoCatalogoDto producto;
  final List<CuentaPropiaDto> _cuentas;
  final String Function() readAccessToken;
  final Future<void> Function(GpagoApiException) onUnauthorized;
  final void Function(int cuentaId, double saldoContabilizado)?
  onBalanceUpdated;
  final String Function() _generateKey;
  final int maxBoundedPolls;

  /// Límites opcionales; la política publicada por el servidor tiene prioridad.
  final ReglasDestinoProducto? reglasDestino;

  PurchaseFlowStage _stage = PurchaseFlowStage.capture;
  PurchaseOutcomeKind? _outcomeKind;
  CuentaPropiaDto? _selectedCuenta;
  SaldoCuentaFinancieraDto? _saldoFinanciero;
  bool _loadingSaldo = false;
  late DestinoPagoModo _destinoModo;
  bool _isBusy = false;
  bool _operacionNoRegistrada = false;
  bool _isSubmittingPayment = false;
  ValidacionLocalResponseDto? _validacion;
  SolicitudPagoDto? _solicitudConfirmada;
  String? _idempotencyKey;
  OperacionPagoDto? _operacion;
  GpagoApiException? _error;
  String? _localValidationError;
  final Map<PurchaseField, String> _fieldErrors = {};
  int _pollAttempts = 0;

  PurchaseFlowStage get stage => _stage;
  PurchaseOutcomeKind? get outcomeKind => _outcomeKind;
  List<CuentaPropiaDto> get cuentas => _cuentas;
  CuentaPropiaDto? get selectedCuenta => _selectedCuenta;
  SaldoCuentaFinancieraDto? get saldoFinanciero => _saldoFinanciero;
  bool get isLoadingSaldo => _loadingSaldo;
  DestinoPagoModo get destinoModo => _destinoModo;
  bool get isBusy => _isBusy;

  /// El servidor confirmó (404) que nunca registró la clave: se puede confirmar de nuevo con la misma clave.
  bool get operacionNoRegistrada => _operacionNoRegistrada;
  bool get isSubmittingPayment => _isSubmittingPayment;
  ValidacionLocalResponseDto? get validacion => _validacion;
  SolicitudPagoDto? get solicitudConfirmada => _solicitudConfirmada;
  String? get idempotencyKey => _idempotencyKey;
  OperacionPagoDto? get operacion => _operacion;
  GpagoApiException? get error => _error;
  String? get localValidationError => _localValidationError;
  Map<PurchaseField, String> get fieldErrors => Map.unmodifiable(_fieldErrors);
  String? errorDe(PurchaseField campo) => _fieldErrors[campo];

  /// Primer campo con error en el orden visual del formulario (destino, monto).
  PurchaseField? get primerCampoInvalido {
    for (final campo in PurchaseField.values) {
      if (_fieldErrors.containsKey(campo)) return campo;
    }
    return null;
  }

  /// Limpia el error de un campo cuando el usuario lo vuelve a editar.
  void limpiarErrorDe(PurchaseField campo) {
    if (_fieldErrors.remove(campo) != null) {
      if (_fieldErrors.isEmpty) _localValidationError = null;
      notifyListeners();
    }
  }

  int get pollAttempts => _pollAttempts;
  bool get canPollMore => _pollAttempts < maxBoundedPolls;

  bool get tieneCuentaSeleccionable =>
      _selectedCuenta != null && _selectedCuenta!.cuentaId > 0;

  bool get esMontoFijoCatalogo =>
      producto.reglasCompra?['montoFijo'] != null &&
      producto.precio != null &&
      GpagoMoney.fromServerNumber(producto.precio!).esPositivo;

  bool get compraHabilitada =>
      producto.reglasCompra?['habilitado'] == true &&
      [
        'TELEFONO',
        'REFERENCIA',
        'FIJO',
        'FIJO_ESPECIAL',
      ].contains(producto.reglasCompra?['destino']);
  bool get requiereReferenciaAdicional =>
      compraHabilitada &&
      destinoModo == DestinoPagoModo.telefono &&
      producto.reglasCompra?['requiereReferencia'] == true;
  String referenciaAdicional = '';

  static DestinoPagoModo _inferInitialDestinoModo(ProductoCatalogoDto item) {
    final regla = item.reglasCompra;
    if (regla?['destino'] == 'TELEFONO') {
      return DestinoPagoModo.telefono;
    }
    if (regla?['destino'] == 'REFERENCIA' ||
        regla?['requiereReferencia'] == true) {
      return DestinoPagoModo.referencia;
    }
    return DestinoPagoModo.sinDestino;
  }

  Future<void> cargarSaldoFinanciero({int? cuentaId}) async {
    final targetId = cuentaId ?? _selectedCuenta?.cuentaId;
    if (targetId == null || targetId <= 0 || _loadingSaldo) return;
    final token = readAccessToken();
    if (token.isEmpty) return;

    _loadingSaldo = true;
    notifyListeners();
    try {
      final saldo = await _api.consultarSaldoFinanciero(
        accessToken: token,
        cuentaId: targetId,
      );
      if (_selectedCuenta?.cuentaId == targetId) {
        _saldoFinanciero = saldo;
        onBalanceUpdated?.call(saldo.cuentaId, saldo.contabilizado);
      }
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
      }
      // Si el perfil del servidor no expone /cuentas/{id}/saldo (404), conserva el saldo de /cuentas/me.
    } finally {
      _loadingSaldo = false;
      notifyListeners();
    }
  }

  Future<void> seleccionarCuenta(CuentaPropiaDto cuenta) async {
    if (_isBusy ||
        _isSubmittingPayment ||
        _stage != PurchaseFlowStage.capture) {
      return;
    }
    _selectedCuenta = cuenta;
    _saldoFinanciero = null;
    _error = null;
    notifyListeners();
    await cargarSaldoFinanciero(cuentaId: cuenta.cuentaId);
  }

  void seleccionarDestinoModo(DestinoPagoModo modo) {
    if (_isBusy ||
        _isSubmittingPayment ||
        _stage != PurchaseFlowStage.capture) {
      return;
    }
    // The product policy cannot be changed by a client-side selection.
    if (modo != _inferInitialDestinoModo(producto)) return;
    _destinoModo = modo;
    _localValidationError = null;
    _fieldErrors.clear();
    _error = null;
    notifyListeners();
  }

  Future<void> prevalidarYRevisar({
    required String montoRaw,
    required String destinoRaw,
  }) async {
    if (_isBusy || _isSubmittingPayment) return;

    _localValidationError = null;
    _fieldErrors.clear();
    _error = null;

    final cuenta = _selectedCuenta;
    if (cuenta == null || cuenta.cuentaId <= 0) {
      _localValidationError =
          'No hay una cuenta financiera propia con identificador válido.';
      notifyListeners();
      return;
    }
    if (cuenta.estatus.toUpperCase() != 'ACTIVA') {
      _localValidationError =
          'La cuenta seleccionada no se encuentra ACTIVA (${cuenta.estatus}).';
      notifyListeners();
      return;
    }
    final idServicio = producto.idServicio;
    if (!producto.estaDisponible || idServicio == null || idServicio <= 0) {
      _localValidationError =
          'Este producto no cuenta con servicio autorizado para compra.';
      notifyListeners();
      return;
    }

    if (!compraHabilitada) {
      _localValidationError =
          'Este producto todavía no tiene una regla de compra habilitada.';
      notifyListeners();
      return;
    }

    // Destino: la regla fina por producto la aplica el servidor; aquí solo
    // se comprueba la forma para dar el error junto al campo.
    String? telefono;
    String? referencia;
    final cleanDestino = destinoRaw.trim();
    switch (_destinoModo) {
      case DestinoPagoModo.telefono:
        final e = GpagoValidators.telefono(cleanDestino);
        if (e != null) {
          _fieldErrors[PurchaseField.destino] = e;
        } else {
          telefono = cleanDestino;
        }
      case DestinoPagoModo.referencia:
        final e = GpagoValidators.referencia(
          cleanDestino,
          min:
              (producto.reglasCompra?['referenciaMinima'] as num?)?.toInt() ??
              reglasDestino?.referenciaMin ??
              1,
          max:
              (producto.reglasCompra?['referenciaMaxima'] as num?)?.toInt() ??
              reglasDestino?.referenciaMax ??
              GpagoValidators.referenciaMaxDefault,
        );
        if (e != null) {
          _fieldErrors[PurchaseField.destino] = e;
        } else {
          referencia = cleanDestino;
        }
      case DestinoPagoModo.sinDestino:
        break;
    }

    if (requiereReferenciaAdicional) {
      final error = GpagoValidators.referencia(
        referenciaAdicional.trim(),
        min: (producto.reglasCompra?['referenciaMinima'] as num?)?.toInt() ?? 1,
        max:
            (producto.reglasCompra?['referenciaMaxima'] as num?)?.toInt() ??
            100,
      );
      if (error != null) {
        _fieldErrors[PurchaseField.destino] = error;
      } else {
        referencia = referenciaAdicional.trim();
      }
    }

    // Importe en centavos enteros; el monto fijo del catálogo no se edita.
    GpagoMoney? monto;
    if (esMontoFijoCatalogo) {
      monto = GpagoMoney.fromServerNumber(producto.precio!);
    } else {
      final e = GpagoValidators.monto(montoRaw);
      if (e != null) {
        _fieldErrors[PurchaseField.monto] = e;
      } else {
        monto = GpagoMoney.tryParse(montoRaw);
      }
    }

    if (_fieldErrors.isNotEmpty || monto == null) {
      _localValidationError = _fieldErrors[primerCampoInvalido];
      notifyListeners();
      return;
    }

    final token = readAccessToken();
    if (token.isEmpty) return;

    final pagoRequest = CrearPagoRequestDto(
      idServicio: idServicio,
      idProducto: producto.idProducto,
      montoPago: monto.toJsonNumber(),
      telefono: telefono,
      referencia: referencia,
    );

    _isBusy = true;
    notifyListeners();
    try {
      final validacion = await _api.validarPagoLocal(
        accessToken: token,
        request: pagoRequest,
      );
      if (!validacion.contratoLocalValido || validacion.pagoEnviado) {
        _localValidationError =
            'El servidor no confirmó la prevalidación local del contrato.';
        return;
      }

      _validacion = validacion;
      _solicitudConfirmada = SolicitudPagoDto(
        cuentaId: cuenta.cuentaId,
        pago: pagoRequest,
      );
      _idempotencyKey = _generateKey();
      _operacion = null;
      _outcomeKind = null;
      _pollAttempts = 0;
      _stage = PurchaseFlowStage.review;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      _asignarErroresDelServidor(ex);
      _error = ex;
    } finally {
      _isBusy = false;
      notifyListeners();
    }

    await cargarSaldoFinanciero(cuentaId: cuenta.cuentaId);
  }

  /// Lleva los errores de campo que devuelve el backend (`errores[].campo`)
  /// junto al campo correspondiente del formulario.
  void _asignarErroresDelServidor(GpagoApiException ex) {
    for (final e in ex.errores) {
      final campo = switch (e.campo) {
        'telefono' || 'referencia' => PurchaseField.destino,
        'montoPago' => PurchaseField.monto,
        _ => null,
      };
      if (campo != null && e.mensaje.isNotEmpty) {
        _fieldErrors.putIfAbsent(campo, () => e.mensaje);
      }
    }
    // El contrato de pagos devuelve solo `codigo` (sin errores[].campo). Estos
    // códigos son explícitos del backend y se muestran junto al campo; el valor
    // escrito se conserva para que la persona lo corrija.
    final mensajeDestino = switch (ex.codigo) {
      'TELEFONO_INVALIDO' =>
        'El servidor no aceptó este teléfono. Revísalo e inténtalo de nuevo.',
      'TELEFONO_NO_PERMITIDO' =>
        'Este producto no usa teléfono. Cambia el tipo de destino.',
      'REFERENCIA_INVALIDA' => 'El servidor no reconoció esta referencia. Revísala e inténtalo de nuevo.',
      'REFERENCIA_NO_PERMITIDA' => 'Este producto no admite esta referencia.',
      'DESTINO_NO_SOPORTADO' =>
        'El servidor no acepta este destino o su longitud para el producto.',
      _ => null,
    };
    if (mensajeDestino != null) {
      _fieldErrors.putIfAbsent(PurchaseField.destino, () => mensajeDestino);
    }
    if (ex.codigo == 'SALDO_INSUFICIENTE') {
      _fieldErrors.putIfAbsent(
        PurchaseField.monto,
        () => 'Saldo insuficiente para este importe.',
      );
    }
  }

  void volverACaptura({bool limpiarResultado = false}) {
    if (_isBusy || _isSubmittingPayment) return;
    _stage = PurchaseFlowStage.capture;
    _idempotencyKey = null;
    _solicitudConfirmada = null;
    _validacion = null;
    _error = null;
    _localValidationError = null;
    _fieldErrors.clear();
    if (limpiarResultado) {
      _operacion = null;
      _outcomeKind = null;
      _pollAttempts = 0;
    }
    notifyListeners();
  }

  /// Ejecuta el envío único idempotente. Bloquea doble toque antes de la llamada HTTP.
  Future<void> confirmarYEnviarPago() async {
    if (_isBusy || _isSubmittingPayment) return;
    final solicitud = _solicitudConfirmada;
    final key = _idempotencyKey;
    final token = readAccessToken();
    if (solicitud == null || key == null || token.isEmpty) return;

    _isBusy = true;
    _isSubmittingPayment = true;
    _error = null;
    _operacionNoRegistrada = false;
    notifyListeners();

    try {
      final op = await _api.crearPagoIdempotente(
        accessToken: token,
        idempotencyKey: key,
        solicitud: solicitud,
      );
      _aplicarOperacionRecibida(op);
      _stage = PurchaseFlowStage.result;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      _error = ex;
      _stage = PurchaseFlowStage.result;
      if (_esIncertidumbreComunicacion(ex)) {
        // Conserva intactos _idempotencyKey, _solicitudConfirmada y _operacion.
        _outcomeKind = PurchaseOutcomeKind.uncertainCommunication;
      } else {
        _outcomeKind = PurchaseOutcomeKind.rejected;
      }
    } finally {
      _isBusy = false;
      _isSubmittingPayment = false;
      notifyListeners();
    }

    if (_outcomeKind == PurchaseOutcomeKind.captured ||
        _outcomeKind == PurchaseOutcomeKind.rejected) {
      await cargarSaldoFinanciero(cuentaId: solicitud.cuentaId);
    }
  }

  /// Botón de consulta manual. Si ya hay UUID consulta primero
  /// `GET /api/gestopago/pagos/{id}`; solo sin UUID usa la recuperación con la
  /// misma clave. Nunca genera una clave nueva.
  Future<void> consultarEstadoORecuperar() async {
    if (_isBusy || _isSubmittingPayment) return;
    if (_operacion != null) {
      await consultarEstadoPorUuid();
    } else {
      await recuperarSinUuid();
    }
  }

  /// `GET /api/gestopago/pagos/{id}`: no modifica nada en el servidor.
  /// Si falla por red, la operación conserva su estado conocido (p. ej.
  /// UNKNOWN sigue siendo "pendiente"): no pasa a incierta ni a rechazada.
  Future<void> consultarEstadoPorUuid() async {
    final op = _operacion;
    if (op == null || _isBusy || _isSubmittingPayment) return;
    final token = readAccessToken();
    if (token.isEmpty) return;

    if (!canPollMore) {
      _error = const GpagoApiException(
        statusCode: 0,
        codigo: 'LIMITE_CONSULTAS_LOCAL',
        mensaje: 'Se alcanzó el límite acotado de consultas en esta pantalla. Tu operación mantiene su UUID y protección en el servidor.',
      );
      notifyListeners();
      return;
    }

    _isBusy = true;
    _error = null;
    _pollAttempts += 1;
    notifyListeners();
    try {
      final actual = await _api.consultarPago(
        accessToken: token,
        pagoId: op.id,
      );
      _aplicarOperacionRecibida(actual);
      _stage = PurchaseFlowStage.result;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      _error = ex; // El estado conocido (pendiente/UNKNOWN) no cambia.
    } finally {
      _isBusy = false;
      notifyListeners();
    }

    final actual = _operacion;
    if (actual != null &&
        (actual.estado.esCapturada || actual.estado.esRechazada)) {
      await cargarSaldoFinanciero(cuentaId: actual.cuentaId);
    }
  }

  /// Sin UUID (el POST inicial agotó el tiempo): se CONSULTA con la misma
  /// `Idempotency-Key` mediante `GET /api/gestopago/pagos/por-clave` (solo
  /// lectura). Nunca repite el POST de compra. Si el servidor responde 404
  /// (`RECURSO_NO_ENCONTRADO`), la solicitud nunca se registró: no hay cargo ni
  /// reserva y la persona puede confirmar de nuevo de forma explícita con la
  /// misma clave (ver [confirmarYEnviarPago]); la clave protege contra duplicados.
  Future<void> recuperarSinUuid() async {
    if (_operacion != null || _isBusy || _isSubmittingPayment) return;
    final key = _idempotencyKey;
    final token = readAccessToken();
    if (key == null || token.isEmpty) return;

    _isBusy = true;
    _error = null;
    notifyListeners();
    try {
      final op = await _api.consultarPagoPorClave(
        accessToken: token,
        idempotencyKey: key,
      );
      _operacionNoRegistrada = false;
      _aplicarOperacionRecibida(op);
      _stage = PurchaseFlowStage.result;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      if (ex.statusCode == 404 && ex.codigo == 'RECURSO_NO_ENCONTRADO') {
        _operacionNoRegistrada = true;
        _error = null;
      } else {
        _error = ex;
        if (_esIncertidumbreComunicacion(ex)) {
          _outcomeKind = PurchaseOutcomeKind.uncertainCommunication;
        }
      }
    } finally {
      _isBusy = false;
      notifyListeners();
    }

    final actual = _operacion;
    if (actual != null &&
        (actual.estado.esCapturada || actual.estado.esRechazada)) {
      await cargarSaldoFinanciero(cuentaId: actual.cuentaId);
    }
  }

  Future<void> conciliarOperacionUnknown() async {
    final op = _operacion;
    if (_isBusy ||
        _isSubmittingPayment ||
        op == null ||
        !op.estado.esUnknown ||
        op.revisionManual) {
      return;
    }
    final token = readAccessToken();
    if (token.isEmpty) return;

    _isBusy = true;
    _error = null;
    notifyListeners();
    try {
      final actualizada = await _api.conciliarPago(
        accessToken: token,
        pagoId: op.id,
      );
      _aplicarOperacionRecibida(actualizada);
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        await onUnauthorized(ex);
        return;
      }
      // Con UUID conocido, un fallo de red no cambia el estado (UNKNOWN sigue
      // pendiente). La conciliación solo consulta confirmTx; no reenvía sendTx.
      _error = ex;
    } finally {
      _isBusy = false;
      notifyListeners();
    }

    if (_operacion != null &&
        (_operacion!.estado.esCapturada || _operacion!.estado.esRechazada)) {
      await cargarSaldoFinanciero(cuentaId: _operacion!.cuentaId);
    }
  }

  void _aplicarOperacionRecibida(OperacionPagoDto op) {
    _operacion = op;
    _outcomeKind = switch (op.estado) {
      EstadoOperacionPago.captured => PurchaseOutcomeKind.captured,
      EstadoOperacionPago.failed => PurchaseOutcomeKind.rejected,
      EstadoOperacionPago.reserved ||
      EstadoOperacionPago.processing ||
      EstadoOperacionPago.unknown => PurchaseOutcomeKind.pending,
    };
  }

  static bool _esIncertidumbreComunicacion(GpagoApiException ex) {
    if (ex.isNetworkError) return true;
    if (ex.statusCode >= 500 && ex.codigo != 'REFERENCIA_NO_CONCLUYENTE') {
      return true;
    }
    return false;
  }
}
