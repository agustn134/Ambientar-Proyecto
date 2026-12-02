import 'dart:async';
import 'dart:convert';
import 'dart:io';
import '../models/auth_models.dart';
import '../models/catalog_models.dart';
import '../models/history_models.dart';
import '../models/purchase_models.dart';
import '../models/fondeo_models.dart';
import '../models/registro_models.dart';
import 'gpago_api_log.dart';

export '../models/auth_models.dart' show GpagoLogRedactor;

class RawHttpResponse {
  const RawHttpResponse({
    required this.statusCode,
    required this.body,
    this.headers = const {},
  });

  final int statusCode;
  final String body;
  final Map<String, String> headers;
}

class _ApiEnvelopeResult {
  const _ApiEnvelopeResult({
    required this.statusCode,
    required this.datos,
    required this.headers,
    this.timestamp,
    this.mensaje,
  });

  final int statusCode;
  final dynamic datos;
  final Map<String, String> headers;
  final DateTime? timestamp;
  final String? mensaje;
}

abstract interface class GpagoHttpTransport {
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  });
}

class IoGpagoHttpTransport implements GpagoHttpTransport {
  /// El tiempo máximo cubre el arranque en frío del servicio en Render
  /// (puede superar 30 s). Un timeout deja el resultado INCIERTO: nunca se
  /// interpreta como rechazo ni se reintenta un pago de forma automática.
  IoGpagoHttpTransport({this.timeout = const Duration(seconds: 60)});

  final Duration timeout;

  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    final client = HttpClient()..connectionTimeout = timeout;
    try {
      final request = await client.openUrl(method, uri).timeout(timeout);
      headers.forEach(request.headers.set);
      if (body != null) {
        final bytes = utf8.encode(body);
        request.headers.contentLength = bytes.length;
        request.add(bytes);
      }
      final response = await request.close().timeout(timeout);
      final rawBody = await utf8.decoder.bind(response).join().timeout(timeout);
      final responseHeaders = <String, String>{};
      response.headers.forEach((name, values) {
        if (values.isNotEmpty) {
          responseHeaders[name.toLowerCase()] = values.join(', ');
        }
      });
      return RawHttpResponse(
        statusCode: response.statusCode,
        body: rawBody,
        headers: responseHeaders,
      );
    } on TlsException {
      throw const GpagoApiException(
        statusCode: 0,
        codigo: 'ERROR_CERTIFICADO',
        mensaje:
            'No se pudo validar la conexión segura HTTPS con el servidor.',
        isNetworkError: true,
      );
    } on TimeoutException {
      throw const GpagoApiException(
        statusCode: 0,
        codigo: 'TIEMPO_AGOTADO',
        mensaje:
            'La solicitud tardó demasiado tiempo. Verifica tu conexión antes de reintentar.',
        isNetworkError: true,
      );
    } on SocketException {
      throw _errorComunicacion();
    } on HttpException {
      throw _errorComunicacion();
    } on OSError {
      throw _errorComunicacion();
    } on FormatException {
      throw const GpagoApiException(
        statusCode: 0,
        codigo: 'RESPUESTA_INVALIDA',
        mensaje: 'El servidor devolvió una respuesta ilegible.',
        isNetworkError: true,
      );
    } finally {
      client.close(force: true);
    }
  }

  static GpagoApiException _errorComunicacion() => const GpagoApiException(
    statusCode: 0,
    codigo: 'ERROR_COMUNICACION',
    mensaje:
        'No se pudo conectar con el servidor GPago. Verifica tu conexión e intenta de nuevo.',
    isNetworkError: true,
  );
}

class GpagoApiClient {
  GpagoApiClient({
    required String baseUrl,
    GpagoHttpTransport? transport,
    this.plataforma = PlataformaCliente.android,
    bool allowLoopbackHttp = true,
  }) : baseUri = validateSecureBaseUri(
         baseUrl,
         allowLoopbackHttp: allowLoopbackHttp,
       ),
       _transport = transport ?? IoGpagoHttpTransport();

  static const Set<String> _loopbackHosts = {
    'localhost',
    '127.0.0.1',
    '10.0.2.2',
    '::1',
  };

  /// Exige HTTPS en cualquier destino remoto; solo autoriza HTTP en loopback local durante desarrollo.
  static Uri validateSecureBaseUri(
    String rawBaseUrl, {
    bool allowLoopbackHttp = true,
  }) {
    final normalized = rawBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final parsed = Uri.tryParse(normalized);
    if (parsed == null || parsed.host.isEmpty || parsed.userInfo.isNotEmpty) {
      throw ArgumentError.value(
        rawBaseUrl,
        'baseUrl',
        'La URL base debe incluir un host válido y sin credenciales incrustadas.',
      );
    }
    final scheme = parsed.scheme.toLowerCase();
    final isLoopback = _loopbackHosts.contains(parsed.host.toLowerCase());
    if (scheme == 'https') {
      return parsed;
    }
    if (scheme == 'http' && allowLoopbackHttp && isLoopback) {
      return parsed;
    }
    throw ArgumentError.value(
      rawBaseUrl,
      'baseUrl',
      'Por seguridad solo se permite transporte HTTPS fuera de loopback local.',
    );
  }

  final Uri baseUri;

  /// El despliegue de simulación expone los pagos ficticios bajo `/api/simulacion`
  /// (el catálogo real `/api/gestopago/...` no existe ahí). Se detecta por el host.
  bool get esSimulacion => baseUri.host.contains('simulacion');

  String get _pagosBase => esSimulacion ? '/api/simulacion' : '/api/gestopago';
  final GpagoHttpTransport _transport;
  final PlataformaCliente plataforma;

  Future<DesafioOtpDto> iniciarLogin({
    required String correo,
    required String password,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/auth/login',
      body: {
        'correo': correo.trim(),
        'password': password,
        'plataforma': plataforma.apiValue,
      },
    );
    return _parsearRespuesta(
      () => DesafioOtpDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<LoginTokensDto> verificarOtp({
    required String desafioId,
    required String codigoOtp,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/auth/otp/verificar',
      body: {
        'desafioId': desafioId,
        'codigoOtp': codigoOtp.trim(),
        'plataforma': plataforma.apiValue,
      },
    );
    return _parsearRespuesta(
      () => LoginTokensDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<DesafioOtpDto> reenviarOtp({required String desafioId}) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/auth/otp/reenviar',
      body: {'desafioId': desafioId},
    );
    return _parsearRespuesta(
      () => DesafioOtpDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<LoginTokensDto> reemplazarSesion({
    required String desafioId,
    required String tokenConfirmacion,
    required bool confirmarCierre,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/auth/sesion/reemplazar',
      body: {
        'desafioId': desafioId,
        'tokenConfirmacion': tokenConfirmacion,
        'confirmarCierre': confirmarCierre,
      },
    );
    return _parsearRespuesta(
      () => LoginTokensDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<void> logout({required String accessToken}) async {
    await _requestJson(
      method: 'POST',
      path: '/auth/logout',
      accessToken: accessToken,
    );
  }

  Future<PerfilAuthDto> consultarPerfilAuth({
    required String accessToken,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '/auth/me',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => PerfilAuthDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<ClienteResumenDto> consultarClientePropio({
    required String accessToken,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '/clientes/me',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => ClienteResumenDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<List<CuentaPropiaDto>> consultarCuentasPropias({
    required String accessToken,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '/cuentas/me',
      accessToken: accessToken,
    );
    return _parsearRespuesta(() {
      final list = datos as List<dynamic>;
      return list
          .map((item) => CuentaPropiaDto.fromJson(item as Map<String, dynamic>))
          .toList();
    });
  }

  /// Consume únicamente el catálogo local sincronizado en servidor; nunca invoca rutas de cuota externa.
  Future<List<ProductoCatalogoDto>> consultarCatalogoProductos({
    required String accessToken,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: esSimulacion ? '/api/simulacion/productos' : '/api/gestopago/productos',
      accessToken: accessToken,
    );
    return _parsearRespuesta(() {
      final list = (datos as List<dynamic>?) ?? const [];
      return list
          .whereType<Map<String, dynamic>>()
          .map((p) => ProductoCatalogoDto.fromJson(
                esSimulacion ? _productoSimulado(p) : p,
              ))
          .toList();
    });
  }

  /// Adapta un producto de `/api/simulacion/productos` al contrato del catálogo real.
  Map<String, dynamic> _productoSimulado(Map<String, dynamic> p) {
    final minimo = (p['minimo'] as num?)?.toDouble();
    final maximo = (p['maximo'] as num?)?.toDouble();
    final fijo = minimo != null && maximo != null && minimo == maximo ? minimo : null;
    final requiereReferencia = p['requiereReferencia'] == true;
    return {
      ...p,
      'id': p['idProducto'],
      'activo': true,
      'precio': fijo,
      'reglasCompra': p['reglasCompra'] ??
          {
            'habilitado': true,
            'destino': requiereReferencia ? 'REFERENCIA' : 'TELEFONO',
            'requiereReferencia': requiereReferencia,
            'referenciaMinima': 4,
            'referenciaMaxima': 20,
            'montoMinimo': minimo,
            'montoMaximo': maximo,
            'montoFijo': fijo,
          },
    };
  }

  /// Prevalidación local de contrato en servidor sin cobro ni envío al proveedor.
  Future<ValidacionLocalResponseDto> validarPagoLocal({
    required String accessToken,
    required CrearPagoRequestDto request,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '$_pagosBase/pagos/validar',
      accessToken: accessToken,
      body: request.toJson(),
    );
    return _parsearRespuesta(() {
      final json = Map<String, dynamic>.from(datos as Map);
      if (esSimulacion) {
        // La simulación solo confirma el contrato; el resto se toma de la
        // solicitud enviada, que es lo que el servidor acaba de validar.
        json.putIfAbsent('idServicio', () => request.idServicio);
        json.putIfAbsent('idProducto', () => request.idProducto);
        json.putIfAbsent('montoPago', () => request.montoPago);
        json.putIfAbsent('pagoEnviado', () => false);
      }
      return ValidacionLocalResponseDto.fromJson(json);
    });
  }

  /// Crea o recupera operación financiera real con `Idempotency-Key` estable.
  Future<OperacionPagoDto> crearPagoIdempotente({
    required String accessToken,
    required String idempotencyKey,
    required SolicitudPagoDto solicitud,
  }) async {
    var envelope = await _requestEnvelope(
      method: 'POST',
      path: '$_pagosBase/pagos',
      accessToken: accessToken,
      extraHeaders: {'Idempotency-Key': idempotencyKey},
      body: esSimulacion
          ? {...solicitud.toJson(), 'escenario': 'EXITO'}
          : solicitud.toJson(),
    );
    if (esSimulacion) {
      // En simulación el pago queda reservado (202) y se ejecuta con /procesar.
      final pago = envelope.datos;
      final id = pago is Map<String, dynamic> ? pago['id']?.toString() : null;
      if (id != null && id.isNotEmpty) {
        envelope = await _requestEnvelope(
          method: 'POST',
          path: '/api/simulacion/pagos/${Uri.encodeComponent(id)}/procesar',
          accessToken: accessToken,
        );
      }
    }
    return _parsearRespuesta(
      () => OperacionPagoDto.fromJson(
        envelope.datos as Map<String, dynamic>,
        serverTimestamp: envelope.timestamp,
        serverMessage: envelope.mensaje,
      ),
    );
  }

  Future<OperacionPagoDto> consultarPago({
    required String accessToken,
    required String pagoId,
  }) async {
    final envelope = await _requestEnvelope(
      method: 'GET',
      path: '$_pagosBase/pagos/$pagoId',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => OperacionPagoDto.fromJson(
        envelope.datos as Map<String, dynamic>,
        serverTimestamp: envelope.timestamp,
        serverMessage: envelope.mensaje,
      ),
    );
  }

  Future<OperacionPagoDto> conciliarPago({
    required String accessToken,
    required String pagoId,
  }) async {
    final envelope = await _requestEnvelope(
      method: 'POST',
      path: '$_pagosBase/pagos/$pagoId/conciliar',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => OperacionPagoDto.fromJson(
        envelope.datos as Map<String, dynamic>,
        serverTimestamp: envelope.timestamp,
        serverMessage: envelope.mensaje,
      ),
    );
  }

  Future<SaldoCuentaFinancieraDto> consultarSaldoFinanciero({
    required String accessToken,
    required int cuentaId,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '$_pagosBase/cuentas/$cuentaId/saldo',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => SaldoCuentaFinancieraDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// `estado`: CAPTURED | FAILED | UNKNOWN | PENDIENTE. `desde`/`hasta`: AAAA-MM-DD.
  /// El servidor filtra por propietario y devuelve todos los estados cuando no hay filtro.
  Future<PaginaHistorialDto> consultarHistorialPagos({
    required String accessToken,
    int page = 0,
    int size = 10,
    String? estado,
    String? desde,
    String? hasta,
  }) async {
    final query = <String, String>{
      'page': '$page',
      'size': '$size',
      if (estado != null && estado.isNotEmpty) 'estado': estado,
      if (desde != null && desde.isNotEmpty) 'desde': desde,
      if (hasta != null && hasta.isNotEmpty) 'hasta': hasta,
    };
    final datos = await _requestJson(
      method: 'GET',
      path: '$_pagosBase/pagos/historial?${Uri(queryParameters: query).query}',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => PaginaHistorialDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  Future<ComprobanteHistorialDto> consultarDetalleHistorialPago({
    required String accessToken,
    required String pagoId,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '$_pagosBase/pagos/historial/${Uri.encodeComponent(pagoId)}',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => ComprobanteHistorialDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// Recuperación de SOLO LECTURA cuando se perdió la respuesta del POST.
  /// 404 `RECURSO_NO_ENCONTRADO` = el servidor nunca registró esa clave.
  Future<OperacionPagoDto> consultarPagoPorClave({
    required String accessToken,
    required String idempotencyKey,
  }) async {
    final envelope = await _requestEnvelope(
      method: 'GET',
      path: '$_pagosBase/pagos/por-clave',
      accessToken: accessToken,
      extraHeaders: {'Idempotency-Key': idempotencyKey},
    );
    return _parsearRespuesta(
      () => OperacionPagoDto.fromJson(
        envelope.datos as Map<String, dynamic>,
        serverTimestamp: envelope.timestamp,
        serverMessage: envelope.mensaje,
      ),
    );
  }

  /// Opciones de un catálogo público del registro (listas sin token).
  Future<List<OpcionCatalogoDto>> consultarOpcionesCatalogo(
    CatalogoRegistro catalogo,
  ) async {
    final datos = await _requestJson(method: 'GET', path: catalogo.ruta);
    return _listaDe(datos, OpcionCatalogoDto.fromJson);
  }

  /// Asentamientos de un código postal (`POST` público; el CP va en el cuerpo).
  Future<List<AsentamientoDto>> consultarAsentamientos(
    String codigoPostal,
  ) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/catalogos/codigos-postales/consultar',
      body: {'codigoPostal': codigoPostal},
    );
    return _listaDe(datos, AsentamientoDto.fromJson);
  }

  /// Alta pública de cliente (`POST /clientes`, sin token). Espera `201`.
  Future<bool> consultarDisponibilidadCorreo(String correo) async {
    final r=await _requestJson(method:'POST',path:'/clientes/correo-disponible',body:{'correo':correo});
    return r is Map && r['disponible']==true;
  }

  /// No se reintenta nunca de forma automática.
  Future<RegistroClienteResponseDto> registrarCliente(
    RegistroClienteRequestDto request,
  ) async {
    final r = await _requestEnvelope(
      method: 'POST',
      path: '/clientes',
      body: request.toJson(),
    );
    if (r.statusCode != 201) {
      throw GpagoApiException(
        statusCode: r.statusCode,
        codigo: 'RESPUESTA_INVALIDA',
        mensaje: 'El servidor respondió de forma inesperada.',
      );
    }
    return RegistroClienteResponseDto.fromJson(r.datos);
  }

  List<T> _listaDe<T>(
    dynamic datos,
    T Function(Map<String, dynamic>) convertir,
  ) => _parsearRespuesta(() {
    if (datos is! List) throw const FormatException('Se esperaba una lista');
    return datos
        .map((e) => convertir(e as Map<String, dynamic>))
        .toList(growable: false);
  });

  T _parsearRespuesta<T>(T Function() convertir) {
    try {
      return convertir();
    } on FormatException {
      throw _respuestaIlegible();
    } on TypeError {
      throw _respuestaIlegible();
    }
  }

  GpagoApiException _respuestaIlegible() => const GpagoApiException(
    statusCode: 200,
    codigo: 'RESPUESTA_INVALIDA',
    mensaje: 'El servidor devolvió una respuesta ilegible.',
  );

  /// Búsqueda de clientes para el flujo de fondeo (solo EJECUTIVO con permiso
  /// explícito; el servidor revalida en cada petición).
  Future<PaginaClientesFondeoDto> buscarClientesEjecutivo({
    required String accessToken,
    String? nombre,
    String? correo,
    String? curp,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/clientes/listar',
      accessToken: accessToken,
      body: {
        'page': 0,
        'size': 10,
        'ordenarPor': 'id',
        'direccion': 'ASC',
        if (nombre != null && nombre.trim().isNotEmpty) 'nombre': nombre.trim(),
        if (correo != null && correo.trim().isNotEmpty) 'correo': correo.trim(),
        if (curp != null && curp.trim().isNotEmpty) 'curp': curp.trim().toUpperCase(),
      },
    );
    return _parsearRespuesta(
      () => PaginaClientesFondeoDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// Cuentas de un cliente localizado por el ejecutivo (vista administrativa).
  Future<List<CuentaFondeoDto>> consultarCuentasDeClienteEjecutivo({
    required String accessToken,
    required int clienteId,
  }) async {
    final datos = await _requestJson(
      method: 'POST',
      path: '/clientes/cuentas',
      accessToken: accessToken,
      body: {'id': clienteId},
    );
    return (datos as List? ?? const [])
        .map((e) => CuentaFondeoDto.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// Registra un abono administrativo de demostración. Idempotente por clave:
  /// repetir la misma clave con el mismo contenido devuelve el mismo folio;
  /// con contenido distinto, el servidor responde con conflicto.
  Future<AbonoDemoDto> registrarAbonoDemo({
    required String accessToken,
    required String idempotencyKey,
    required SolicitudAbonoDemoDto solicitud,
  }) async {
    if (esSimulacion) {
      // En simulación no existe /ejecutivo/abonos: el saldo ficticio vive en /api/simulacion.
      final sim = await _requestJson(
        method: 'POST',
        path: '/api/simulacion/ejecutivo/cuentas/${solicitud.cuentaId}/fondear',
        accessToken: accessToken,
        body: {'monto': double.parse(solicitud.monto.toStringAsFixed(2))},
      );
      final mapa = sim as Map<String, dynamic>;
      final saldo = (mapa['saldo'] as Map<String, dynamic>?) ?? mapa;
      return _parsearRespuesta(
        () => AbonoDemoDto.fromJson({
          'folio': mapa['folio']?.toString() ?? '',
          'cuentaId': solicitud.cuentaId,
          'monto': solicitud.monto,
          'motivo': solicitud.motivo,
          'origen': 'SIMULACION',
          'saldoDisponible': saldo['disponible'] ?? 0,
          'leyenda': '',
        }),
      );
    }
    final datos = await _requestJson(
      method: 'POST',
      path: '/ejecutivo/abonos',
      accessToken: accessToken,
      extraHeaders: {'Idempotency-Key': idempotencyKey},
      body: solicitud.toJson(),
    );
    return _parsearRespuesta(
      () => AbonoDemoDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// Abonos propios del cliente autenticado, paginados.
  Future<PaginaAbonosClienteDto> listarAbonosPropios({
    required String accessToken,
    int page = 0,
    int size = 10,
  }) async {
    if (esSimulacion) {
      // La simulación no lleva el historial de abonos del cliente.
      return PaginaAbonosClienteDto.fromJson({
        'contenido': <dynamic>[],
        'page': page,
        'totalPaginas': 1,
      });
    }
    final datos = await _requestJson(
      method: 'GET',
      path: '/abonos/me?page=$page&size=$size',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => PaginaAbonosClienteDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// Detalle de un abono propio (vista del cliente dueño de la cuenta).
  Future<AbonoClienteDemoDto> consultarAbonoPropio({
    required String accessToken,
    required String folio,
  }) async {
    final datos = await _requestJson(
      method: 'GET',
      path: '/abonos/$folio',
      accessToken: accessToken,
    );
    return _parsearRespuesta(
      () => AbonoClienteDemoDto.fromJson(datos as Map<String, dynamic>),
    );
  }

  /// Rutas administrativas cerradas; el servidor revalida rol y permisos.
  Future<dynamic> gestion({required String accion, required String accessToken,
      Map<String, dynamic>? datos, String? idempotencyKey}) {
    const rutas = <String, (String, String)>{
      'permisos': ('GET', '/usuarios/me'),
      'clientes': ('POST', '/clientes/listar'),
      'cuentas': ('POST', '/cuentas/listar'),
      'cliente': ('POST', '/clientes/consultar'),
      'editar': ('PUT', '/clientes'),
      'desactivar': ('DELETE', '/clientes'),
      'reactivar': ('POST', '/clientes/reactivar'),
      'usuarios': ('POST', '/usuarios/buscar'),
      'roles': ('POST', '/ejecutivo/usuarios/permisos'),
      'restablecer': ('POST', '/ejecutivo/usuarios/restablecimiento'),
      'historial': ('POST', '/ejecutivo/clientes/historial'),
      'revertir': ('POST', '/ejecutivo/abonos/revertir'),
    };
    final ruta = rutas[accion];
    if (ruta == null) throw ArgumentError.value(accion, 'accion');
    return _requestJson(method: ruta.$1, path: ruta.$2,
      accessToken: accessToken, body: datos,
      extraHeaders: idempotencyKey == null ? const {} : {'Idempotency-Key': idempotencyKey});
  }

  Future<void> solicitarRestablecimiento(String correo) async {
    await _requestJson(method: 'POST', path: '/auth/restablecimiento/solicitar',
      body: {'correo': correo});
  }

  Future<void> completarRestablecimiento(String token, String passwordNueva) async {
    await _requestJson(method: 'POST', path: '/auth/restablecimiento/completar',
      body: {'token': token, 'passwordNueva': passwordNueva});
  }

  Future<dynamic> _requestJson({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    String? accessToken,
    Map<String, String> extraHeaders = const {},
  }) async {
    final result = await _requestEnvelope(
      method: method,
      path: path,
      body: body,
      accessToken: accessToken,
      extraHeaders: extraHeaders,
    );
    return result.datos;
  }

  /// Comprobación previa al login: un GET público y de solo lectura
  /// (`/catalogos/sexos`, permitido sin token en `SecurityConfig`) con tiempo
  /// de espera acotado. No envía credenciales ni datos de la persona. Es una
  /// sonda de lectura: nunca se usa con operaciones financieras.
  Future<void> comprobarDisponibilidad({
    Duration timeout = const Duration(seconds: 20),
  }) async {
    final reloj = Stopwatch()..start();
    var status = 0;
    String? codigoError;
    var exito = false;
    try {
      final r = await _enviarTransporte(
        method: 'GET',
        uri: Uri.parse('$baseUri/catalogos/sexos'),
        headers: {
          'Accept': 'application/json',
          'X-Client-Platform': plataforma.apiValue,
          'Cache-Control': 'no-store',
        },
        timeout: timeout,
      );
      status = r.statusCode;
      if (status < 200 || status >= 300) {
        throw GpagoApiException(
          statusCode: status,
          codigo: 'SERVICIO_NO_DISPONIBLE',
          mensaje: 'GPago no respondió correctamente.',
        );
      }
      exito = true;
    } on GpagoApiException catch (ex) {
      status = ex.statusCode;
      codigoError = ex.codigo;
      rethrow;
    } finally {
      reloj.stop();
      try {
        GpagoApiLog.sink(
          GpagoApiCallRecord(
            operacion: 'GET /catalogos/sexos (disponibilidad)',
            statusCode: status,
            duracionMs: reloj.elapsedMilliseconds,
            exito: exito,
            codigoError: codigoError,
          ),
        );
      } catch (_) {}
    }
  }

  Future<_ApiEnvelopeResult> _requestEnvelope({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    String? accessToken,
    Map<String, String> extraHeaders = const {},
  }) async {
    final reloj = Stopwatch()..start();
    final operacion = GpagoApiLog.operacion(method, path);
    var status = 0;
    String? codigoError;
    var exito = false;
    try {
      final r = await _ejecutarSolicitud(
        method: method,
        path: path,
        body: body,
        accessToken: accessToken,
        extraHeaders: extraHeaders,
      );
      status = r.statusCode;
      exito = true;
      return r;
    } on GpagoApiException catch (ex) {
      status = ex.statusCode;
      codigoError = ex.codigo;
      rethrow;
    } finally {
      reloj.stop();
      try {
        GpagoApiLog.sink(
          GpagoApiCallRecord(
            operacion: operacion,
            statusCode: status,
            duracionMs: reloj.elapsedMilliseconds,
            exito: exito,
            codigoError: codigoError,
          ),
        );
      } catch (_) {
        // El registro nunca debe romper una llamada.
      }
    }
  }

  Future<_ApiEnvelopeResult> _ejecutarSolicitud({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    String? accessToken,
    Map<String, String> extraHeaders = const {},
  }) async {
    final uri = Uri.parse('$baseUri$path');
    final headers = <String, String>{
      'Accept': 'application/json',
      'X-Client-Platform': plataforma.apiValue,
      'X-Requested-With': 'GPago-Client',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    };
    if (body != null) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
    }
    if (accessToken != null && accessToken.isNotEmpty) {
      if (RegExp(r'[\r\n]').hasMatch(accessToken)) {
        throw const GpagoApiException(
          statusCode: 401,
          codigo: 'NO_AUTENTICADO',
          mensaje: 'Token de sesión con formato inválido.',
        );
      }
      headers['Authorization'] = 'Bearer $accessToken';
    }

    final response = await _enviarTransporte(
      method: method,
      uri: uri,
      headers: headers,
      body: body != null ? jsonEncode(body) : null,
    );

    if (response.statusCode == 204 ||
        (response.statusCode == 202 && response.body.trim().isEmpty)) {
      return _ApiEnvelopeResult(
        statusCode: response.statusCode,
        datos: null,
        headers: response.headers,
      );
    }

    final Map<String, dynamic> parsed;
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is List &&
          response.statusCode >= 200 &&
          response.statusCode < 300) {
        // Los catálogos públicos pueden responder una lista sin envoltura.
        return _ApiEnvelopeResult(
          statusCode: response.statusCode,
          datos: decoded,
          headers: response.headers,
        );
      }
      if (decoded is! Map<String, dynamic>) {
        throw const FormatException('Estructura JSON inesperada');
      }
      parsed = decoded;
    } on FormatException {
      throw GpagoApiException(
        statusCode: response.statusCode,
        codigo: 'RESPUESTA_INVALIDA',
        mensaje:
            'El servidor devolvió una respuesta ilegible (HTTP ${response.statusCode}).',
        isNetworkError: response.statusCode == 0 || response.statusCode >= 500,
      );
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      final rawTimestamp = parsed['timestamp']?.toString();
      final parsedTimestamp = rawTimestamp != null
          ? DateTime.tryParse(rawTimestamp)
          : null;
      return _ApiEnvelopeResult(
        statusCode: response.statusCode,
        datos: parsed.containsKey('datos') ? parsed['datos'] : parsed,
        headers: response.headers,
        timestamp: parsedTimestamp,
        mensaje: parsed['mensaje']?.toString(),
      );
    }

    final codigo = parsed['codigo']?.toString() ?? 'ERROR_HTTP';
    final mensaje =
        parsed['mensaje']?.toString() ??
        'No fue posible completar la solicitud (HTTP ${response.statusCode}).';
    final rawErrores = parsed['errores'];
    final errores = rawErrores is List
        ? rawErrores
            .whereType<Map<String, dynamic>>()
            .map(FieldValidationError.fromJson)
            .toList()
        : const <FieldValidationError>[];

    ConflictoSesionDto? conflicto;
    if (response.statusCode == 409 &&
        codigo == 'CONFLICTO_SESION_ACTIVA' &&
        parsed['datos'] is Map<String, dynamic>) {
      conflicto = ConflictoSesionDto.fromJson(
        parsed['datos'] as Map<String, dynamic>,
      );
    }

    throw GpagoApiException(
      statusCode: response.statusCode,
      codigo: codigo,
      mensaje: mensaje,
      errores: errores,
      conflictoSesion: conflicto,
    );
  }

  Future<RawHttpResponse> _enviarTransporte({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
    Duration? timeout,
  }) async {
    try {
      final future = _transport.send(
        method: method,
        uri: uri,
        headers: headers,
        body: body,
      );
      return timeout == null ? await future : await future.timeout(timeout);
    } on TlsException {
      throw const GpagoApiException(
        statusCode: 0,
        codigo: 'ERROR_CERTIFICADO',
        mensaje:
            'No se pudo validar la conexión segura HTTPS con el servidor.',
        isNetworkError: true,
      );
    } on TimeoutException {
      throw const GpagoApiException(
        statusCode: 0,
        codigo: 'TIEMPO_AGOTADO',
        mensaje:
            'La solicitud tardó demasiado tiempo. Verifica tu conexión antes de reintentar.',
        isNetworkError: true,
      );
    } on SocketException {
      throw IoGpagoHttpTransport._errorComunicacion();
    } on HttpException {
      throw IoGpagoHttpTransport._errorComunicacion();
    } on OSError {
      throw IoGpagoHttpTransport._errorComunicacion();
    }
  }
}
