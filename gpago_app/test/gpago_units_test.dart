import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/controllers/auth_controller.dart';
import 'package:gpago_app/controllers/purchase_controller.dart';
import 'package:gpago_app/models/auth_models.dart';
import 'package:gpago_app/models/catalog_categories.dart';
import 'package:gpago_app/models/catalog_models.dart';
import 'package:gpago_app/models/gpago_error_info.dart';
import 'package:gpago_app/models/gpago_money.dart';
import 'package:gpago_app/services/gpago_api_client.dart';
import 'package:gpago_app/services/gpago_api_log.dart';
import 'package:gpago_app/services/session_storage.dart';
import 'package:gpago_app/theme/gpago_theme.dart';
import 'package:gpago_app/validation/gpago_validators.dart';
import 'package:gpago_app/widgets/gpago_service_visual.dart';
import 'package:gpago_app/widgets/gpago_widgets.dart';

class _StubTransport implements GpagoHttpTransport {
  _StubTransport(this.respond);
  final RawHttpResponse Function() respond;
  int calls = 0;

  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    calls++;
    return respond();
  }
}

GpagoApiException _ex(int status, String codigo, {bool red = false}) =>
    GpagoApiException(
      statusCode: status,
      codigo: codigo,
      mensaje: 'detalle interno',
      isNetworkError: red,
    );


RawHttpResponse _ok(Object datos, {int status = 200}) => RawHttpResponse(
  statusCode: status,
  body: jsonEncode({
    'status': status,
    'codigo': 'EXITO',
    'mensaje': 'ok',
    'datos': datos,
    'errores': <Object>[],
  }),
);

RawHttpResponse _err(int status, String codigo) => RawHttpResponse(
  statusCode: status,
  body: jsonEncode({
    'status': status,
    'codigo': codigo,
    'mensaje': 'msg',
    'errores': <Object>[],
  }),
);

/// Transporte con rutas programables que registra cada llamada.
class _Router implements GpagoHttpTransport {
  _Router(this.route);
  final FutureOr<RawHttpResponse> Function(
    String method,
    String path,
    Map<String, String> headers,
  )
  route;
  final List<String> calls = [];
  final List<String> postKeys = [];

  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    calls.add('$method ${uri.path}');
    if (method == 'POST' && uri.path == '/api/gestopago/pagos') {
      postKeys.add(headers['Idempotency-Key'] ?? '');
    }
    return route(method, uri.path, headers);
  }
}

const _timeout = GpagoApiException(
  statusCode: 0,
  codigo: 'TIEMPO_AGOTADO',
  mensaje: 'tardó',
  isNetworkError: true,
);

const _opId = '11111111-2222-4333-8444-555555555555';
Map<String, Object> _op(String estado) => {
  'id': _opId,
  'cuentaId': 5,
  'monto': 150.0,
  'estado': estado,
  'revisionManual': false,
};

ProductoCatalogoDto _producto({String tipoFront = '4', double? precio = 150}) =>
    ProductoCatalogoDto(
      id: 1,
      idProducto: 210,
      idServicio: 80,
      servicio: 'Servicio',
      producto: 'Producto',
      idCatTipoServicio: 5,
      tipoFront: tipoFront,
      hasDigitoVerificador: false,
      precio: precio,
      showAyuda: false,
      tipoReferencia: 'b',
      legend: null,
      fechaCreacion: null,
      fechaActualizacion: null,
      activo: true,
      reglasCompra: {'habilitado': true, 'destino': tipoFront == '4' ? 'REFERENCIA' : 'TELEFONO', 'montoFijo': precio},
    );

PurchaseController _compra(
  _Router t, {
  ReglasDestinoProducto? reglas,
  ProductoCatalogoDto? producto,
}) => PurchaseController(
  apiClient: GpagoApiClient(baseUrl: 'https://api.gpago.local', transport: t),
  producto: producto ?? _producto(),
  cuentas: const [
    CuentaPropiaDto(
      cuentaId: 5,
      numeroCuenta: '0000',
      clienteId: 12,
      saldo: 500,
      estatus: 'ACTIVA',
    ),
  ],
  readAccessToken: () => 'jwt',
  onUnauthorized: (_) async {},
  idempotencyKeyGenerator: () => 'clave-fija-0001',
  reglasDestino: reglas,
);

RawHttpResponse _rutaBase(String method, String path) {
  if (method == 'POST' && path == '/api/gestopago/pagos/validar') {
    return _ok({
      'contratoLocalValido': true,
      'idServicio': 80,
      'idProducto': 210,
      'montoPago': 150.0,
      'requiereVerificacionReferencia': false,
      'pagoEnviado': false,
    });
  }
  if (method == 'GET' && path == '/api/gestopago/cuentas/5/saldo') {
    return _ok({
      'cuentaId': 5,
      'contabilizado': 500.0,
      'reservado': 0.0,
      'disponible': 500.0,
    });
  }
  throw StateError('Ruta inesperada: $method $path');
}

/// Lleva el flujo hasta "POST inicial con timeout" (resultado incierto).
Future<void> _hastaIncierto(PurchaseController c) async {
  await c.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'ABC12345');
  expect(c.stage, PurchaseFlowStage.review);
  await c.confirmarYEnviarPago();
  expect(c.outcomeKind, PurchaseOutcomeKind.uncertainCommunication);
}

void main() {
  test('Compra sin política del servidor se bloquea antes de llamar a la red', () async {
    final t = _Router((m, p, h) => _rutaBase(m, p));
    final c = _compra(t, producto: ProductoCatalogoDto.fromJson({
      'id': 1, 'idProducto': 225, 'idServicio': 78, 'activo': true, 'precio': 150,
    }));
    expect(c.compraHabilitada, false);
    await c.prevalidarYRevisar(montoRaw: '150', destinoRaw: '5512345678');
    expect(c.localValidationError, contains('regla de compra'));
    c.dispose();
  });

  group('GpagoMoney (centavos enteros)', () {
    test('acepta formas válidas', () {
      expect(GpagoMoney.tryParse('150')?.centavos, 15000);
      expect(GpagoMoney.tryParse('150.5')?.centavos, 15050);
      expect(GpagoMoney.tryParse('150.50')?.centavos, 15050);
      expect(GpagoMoney.tryParse('1,500.00')?.centavos, 150000);
      expect(GpagoMoney.tryParse('0.01')?.centavos, 1);
      expect(GpagoMoney.tryParse('999999999999.99'), isNotNull);
    });

    test('rechaza formas inválidas', () {
      for (final raw in [
        '',
        ' ',
        'abc',
        '-5',
        '1e3',
        '0.001',
        '12.345',
        '1,50',
        '1234567890123',
        r'$100',
        '10 0',
      ]) {
        expect(GpagoMoney.tryParse(raw), isNull, reason: raw);
      }
    });

    test('formato y texto plano sin ruido de punto flotante', () {
      expect(const GpagoMoney.centavos(150000).formato(), r'$1,500.00 MXN');
      expect(const GpagoMoney.centavos(5).formato(), r'$0.05 MXN');
      expect(const GpagoMoney.centavos(15050).plano, '150.50');
      expect(GpagoTokens.formatMxn(0.1 + 0.2), r'$0.30 MXN');
      expect(GpagoTokens.formatMxn(1234567.891), r'$1,234,567.89 MXN');
      expect(GpagoMoney.fromServerNumber(19.99).centavos, 1999);
      expect(GpagoMoney.fromServerNumber(150).toJsonNumber(), 150.0);
    });
  });

  group('GpagoValidators', () {
    test('correo', () {
      expect(GpagoValidators.correo(''), isNotNull);
      expect(GpagoValidators.correo('sin-arroba'), isNotNull);
      expect(GpagoValidators.correo('a b@c.com'), isNotNull);
      expect(GpagoValidators.correo('${'a' * 100}@x.com'), isNotNull);
      expect(GpagoValidators.correo(' ana@example.com '), isNull);
    });

    test('contraseña: obligatoria y máximo 72 bytes UTF-8', () {
      expect(GpagoValidators.password(''), isNotNull);
      expect(GpagoValidators.password('    '), isNotNull);
      expect(GpagoValidators.password('a' * 72), isNull);
      expect(GpagoValidators.password('a' * 73), isNotNull);
      // 37 × "ñ" = 74 bytes aunque solo son 37 caracteres.
      expect(GpagoValidators.password('ñ' * 37), isNotNull);
    });

    test('OTP de 6 dígitos', () {
      expect(GpagoValidators.otp(''), isNotNull);
      expect(GpagoValidators.otp('12345'), isNotNull);
      expect(GpagoValidators.otp('1234567'), isNotNull);
      expect(GpagoValidators.otp('12a456'), isNotNull);
      expect(GpagoValidators.otp('123456'), isNull);
    });

    test('teléfono, referencia y monto', () {
      expect(GpagoValidators.telefono('123456789'), isNotNull);
      expect(GpagoValidators.telefono('1234567890'), isNull);
      expect(GpagoValidators.referencia('AB 12'), isNotNull);
      expect(GpagoValidators.referencia('AB12'), isNull);
      expect(GpagoValidators.referencia('A' * 101), isNotNull);
      expect(GpagoValidators.referencia('AB', min: 3), isNotNull);
      expect(GpagoValidators.monto('0'), isNotNull);
      expect(GpagoValidators.monto('0.00'), isNotNull);
      expect(GpagoValidators.monto('12.345'), isNotNull);
      expect(GpagoValidators.monto('150'), isNull);
    });
  });

  group('Clasificación de errores', () {
    test('solo 401 cierra la sesión; 403 no', () {
      final i401 = clasificarErrorGpago(_ex(401, 'NO_AUTENTICADO'));
      final i403 = clasificarErrorGpago(_ex(403, 'ACCESO_DENEGADO'));
      expect(i401.kind, GpagoErrorKind.sesionInvalida);
      expect(i401.cierraSesion, isTrue);
      expect(i403.kind, GpagoErrorKind.permisoDenegado);
      expect(i403.cierraSesion, isFalse);
    });

    test('timeout y corte de red dejan el resultado incierto, no rechazo', () {
      final t = clasificarErrorGpago(_ex(0, 'TIEMPO_AGOTADO', red: true));
      final r = clasificarErrorGpago(_ex(0, 'ERROR_COMUNICACION', red: true));
      expect(t.kind, GpagoErrorKind.tiempoAgotado);
      expect(t.resultadoIncierto, isTrue);
      expect(r.kind, GpagoErrorKind.sinConexion);
      expect(r.resultadoIncierto, isTrue);
    });

    test('otros códigos y mensajes sin detalle técnico', () {
      expect(
        clasificarErrorGpago(_ex(401, 'CREDENCIALES_INVALIDAS')).kind,
        GpagoErrorKind.credencialesInvalidas,
      );
      expect(
        clasificarErrorGpago(_ex(401, 'CREDENCIALES_INVALIDAS')).cierraSesion,
        isFalse,
      );
      expect(
        clasificarErrorGpago(_ex(410, 'OTP_EXPIRADO')).kind,
        GpagoErrorKind.otpExpirado,
      );
      expect(
        clasificarErrorGpago(_ex(423, 'OTP_BLOQUEADO')).kind,
        GpagoErrorKind.otpBloqueado,
      );
      final conflicto = clasificarErrorGpago(
        _ex(409, 'IDEMPOTENCIA_CONFLICTO'),
      );
      expect(conflicto.accion, GpagoRecoveryAction.consultarEstado);
      final srv = clasificarErrorGpago(_ex(500, 'ERROR_INTERNO'));
      expect(srv.kind, GpagoErrorKind.servidor);
      expect(srv.mensaje.contains('detalle interno'), isFalse);
      expect(
        clasificarErrorGpago(_ex(503, 'SERVICIO_EXTERNO')).kind,
        GpagoErrorKind.proveedorNoDisponible,
      );
      expect(
        clasificarErrorGpago(_ex(429, 'TOO_MANY_REQUESTS')).kind,
        GpagoErrorKind.limiteSolicitudes,
      );
    });
  });

  group('Categorías documentadas', () {
    test('nombre conocido, desconocido y nulo', () {
      expect(GpagoCategorias.nombre(2), 'Telcel');
      expect(GpagoCategorias.nombre(15), 'Derechos de agua');
      expect(GpagoCategorias.nombre(99), 'Otros servicios');
      expect(GpagoCategorias.nombre(null), 'Sin categoría');
      expect(GpagoCategorias.icono(99), isNull);
    });
  });

  group('Registro de llamadas (sin datos sensibles)', () {
    test('plantilla de ruta sin ids ni query', () {
      expect(
        GpagoApiLog.operacion('GET', '/api/gestopago/pagos/123?page=2'),
        'GET /api/gestopago/pagos/{id}',
      );
      expect(
        GpagoApiLog.operacion(
          'GET',
          '/api/gestopago/pagos/aaaaaaaa-0001-4000-8000-000000000001',
        ),
        'GET /api/gestopago/pagos/{id}',
      );
    });

    test('registra operación, status, duración y resultado; sin token', () async {
      final registros = <GpagoApiCallRecord>[];
      final previo = GpagoApiLog.sink;
      GpagoApiLog.sink = registros.add;
      addTearDown(() => GpagoApiLog.sink = previo);

      final ok = _StubTransport(
        () => const RawHttpResponse(
          statusCode: 200,
          body:
              '{"status":200,"codigo":"EXITO","mensaje":"ok","datos":[],"errores":[]}',
        ),
      );
      final client = GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: ok,
      );
      await client.consultarCatalogoProductos(accessToken: 'jwt-secreto-123');

      final denegado = _StubTransport(
        () => const RawHttpResponse(
          statusCode: 403,
          body:
              '{"status":403,"codigo":"ACCESO_DENEGADO","mensaje":"No tienes permiso","errores":[]}',
        ),
      );
      final client2 = GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: denegado,
      );
      await expectLater(
        client2.consultarCatalogoProductos(accessToken: 'jwt-secreto-123'),
        throwsA(isA<GpagoApiException>()),
      );

      expect(registros, hasLength(2));
      expect(registros[0].exito, isTrue);
      expect(registros[0].statusCode, 200);
      expect(registros[0].operacion, 'GET /api/gestopago/productos');
      expect(registros[0].duracionMs, greaterThanOrEqualTo(0));
      expect(registros[1].exito, isFalse);
      expect(registros[1].statusCode, 403);
      expect(registros[1].codigoError, 'ACCESO_DENEGADO');
      for (final r in registros) {
        expect(r.toString().contains('jwt-secreto-123'), isFalse);
      }
    });
  });

  group('Formulario de compra: errores por campo', () {
    PurchaseController crear(_StubTransport t) => PurchaseController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: t,
      ),
      producto: const ProductoCatalogoDto(
        id: 1,
        idProducto: 210,
        idServicio: 80,
        servicio: 'Telefonía',
        producto: 'Recarga',
        reglasCompra: {'habilitado': true, 'destino': 'TELEFONO'},
        idCatTipoServicio: 2,
        tipoFront: '1',
        hasDigitoVerificador: false,
        precio: null,
        showAyuda: false,
        tipoReferencia: null,
        legend: null,
        fechaCreacion: null,
        fechaActualizacion: null,
        activo: true,
      ),
      cuentas: const [
        CuentaPropiaDto(
          cuentaId: 5,
          numeroCuenta: '0000',
          clienteId: 12,
          saldo: 500,
          estatus: 'ACTIVA',
        ),
      ],
      readAccessToken: () => 'jwt',
      onUnauthorized: (_) async {},
    );

    test('datos inválidos no llaman al servidor y marcan ambos campos', () async {
      final t = _StubTransport(
        () => throw StateError('No debe haber llamadas'),
      );
      final c = crear(t);
      await c.prevalidarYRevisar(montoRaw: 'abc', destinoRaw: '123');
      expect(t.calls, 0);
      expect(c.errorDe(PurchaseField.destino), isNotNull);
      expect(c.errorDe(PurchaseField.monto), isNotNull);
      expect(c.primerCampoInvalido, PurchaseField.destino);
      expect(c.stage, PurchaseFlowStage.capture);

      c.limpiarErrorDe(PurchaseField.destino);
      expect(c.primerCampoInvalido, PurchaseField.monto);
    });
  });

  group('Visual de servicio (logo → icono → iniciales)', () {
    testWidgets('sin logo usa icono de categoría documentada', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: GpagoServiceVisual(
              idServicio: 999,
              idCatTipoServicio: 15,
              nombre: 'Servicio Agua',
            ),
          ),
        ),
      );
      expect(find.byIcon(Icons.water_drop_rounded), findsOneWidget);
    });

    testWidgets('sin categoría usa iniciales, sin desbordar a 320 px', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
            child: const Scaffold(
              body: GpagoServiceVisual(
                idServicio: null,
                idCatTipoServicio: null,
                nombre: 'Servicio Agua',
                size: 44,
              ),
            ),
          ),
        ),
      );
      expect(find.text('SA'), findsOneWidget);
      expect(tester.takeException(), isNull);
      expect(tester.getSize(find.byType(GpagoServiceVisual)).width, 44);
    });

    test('iniciales robustas', () {
      expect(gpagoIniciales('Telefonía'), 'T');
      expect(gpagoIniciales('  '), '?');
      expect(gpagoIniciales('Agua de Cancún'), 'AD');
    });
  });

  group('Recuperación de pago incierto', () {
    test(
      'sin UUID: recupera por GET con la misma clave sin repetir el POST',
      () async {
        var intento = 0;
        final t = _Router((m, p, h) {
          if (m == 'POST' && p == '/api/gestopago/pagos') {
            intento++;
            if (intento == 1) throw _timeout;
            return _ok(_op('UNKNOWN'), status: 202);
          }
          if (m == 'GET' && p == '/api/gestopago/pagos/por-clave') {
            expect(h['Idempotency-Key'], 'clave-fija-0001');
            return _ok(_op('UNKNOWN'));
          }
          return _rutaBase(m, p);
        });
        final c = _compra(t);
        await _hastaIncierto(c);
        expect(c.operacion, isNull);
        final claveOriginal = c.idempotencyKey;
        expect(claveOriginal, 'clave-fija-0001');

        await c.consultarEstadoORecuperar();

        expect(t.postKeys, ['clave-fija-0001']);
        expect(t.calls, contains('GET /api/gestopago/pagos/por-clave'));
        expect(c.idempotencyKey, claveOriginal);
        expect(c.operacion?.id, _opId);
        expect(c.outcomeKind, PurchaseOutcomeKind.pending); // UNKNOWN = pendiente
        expect(t.calls.where((x) => x.contains('conciliar')), isEmpty);
      },
    );

    test('con UUID: consulta primero GET /pagos/{id}, sin POST nuevo', () async {
      var posts = 0;
      final t = _Router((m, p, h) {
        if (m == 'POST' && p == '/api/gestopago/pagos') {
          posts++;
          return _ok(_op('UNKNOWN'), status: 202);
        }
        if (m == 'GET' && p == '/api/gestopago/pagos/$_opId') {
          return _ok(_op('CAPTURED'));
        }
        return _rutaBase(m, p);
      });
      final c = _compra(t);
      await c.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'ABC12345');
      await c.confirmarYEnviarPago();
      expect(c.outcomeKind, PurchaseOutcomeKind.pending);

      await c.consultarEstadoORecuperar();

      expect(posts, 1);
      expect(t.calls, contains('GET /api/gestopago/pagos/$_opId'));
      expect(c.outcomeKind, PurchaseOutcomeKind.captured);
    });

    test(
      'con UUID y fallo de red al consultar: UNKNOWN sigue pendiente (no incierto ni rechazo)',
      () async {
        final t = _Router((m, p, h) {
          if (m == 'POST' && p == '/api/gestopago/pagos') {
            return _ok(_op('UNKNOWN'), status: 202);
          }
          if (m == 'GET' && p == '/api/gestopago/pagos/$_opId') throw _timeout;
          if (m == 'POST' && p.endsWith('/conciliar')) throw _timeout;
          return _rutaBase(m, p);
        });
        final c = _compra(t);
        await c.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'ABC12345');
        await c.confirmarYEnviarPago();

        await c.consultarEstadoORecuperar();
        expect(c.outcomeKind, PurchaseOutcomeKind.pending);
        expect(c.operacion?.estado.esUnknown, isTrue);
        expect(c.error?.codigo, 'TIEMPO_AGOTADO');

        await c.conciliarOperacionUnknown();
        expect(c.outcomeKind, PurchaseOutcomeKind.pending);
        expect(t.postKeys, hasLength(1)); // jamás se reenvió el pago
      },
    );

    test('un timeout en el POST inicial no es rechazo y conserva clave y cuerpo', () async {
      final t = _Router((m, p, h) {
        if (m == 'POST' && p == '/api/gestopago/pagos') throw _timeout;
        return _rutaBase(m, p);
      });
      final c = _compra(t);
      await _hastaIncierto(c);
      expect(c.outcomeKind, isNot(PurchaseOutcomeKind.rejected));
      expect(c.idempotencyKey, 'clave-fija-0001');
      expect(c.solicitudConfirmada, isNotNull);
      expect(t.postKeys, hasLength(1)); // sin reintento automático
    });
  });

  group('Referencia: reglas y errores junto al campo', () {
    test('límite general 100 sin reglas; con reglas explícitas del backend las aplica', () async {
      final t = _Router((m, p, h) => _rutaBase(m, p));
      final sinReglas = _compra(t);
      await sinReglas.prevalidarYRevisar(
        montoRaw: '150',
        destinoRaw: 'A' * 101,
      );
      expect(sinReglas.errorDe(PurchaseField.destino), isNotNull);

      // 21 caracteres: válido con el límite general (no se deduce 20 del nombre).
      final ok = _compra(t);
      await ok.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'A' * 21);
      expect(ok.errorDe(PurchaseField.destino), isNull);

      final conReglas = _compra(
        t,
        reglas: const ReglasDestinoProducto(referenciaMin: 4, referenciaMax: 20),
      );
      await conReglas.prevalidarYRevisar(
        montoRaw: '150',
        destinoRaw: 'A' * 21,
      );
      expect(conReglas.errorDe(PurchaseField.destino), contains('20'));
      await conReglas.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'AB');
      expect(conReglas.errorDe(PurchaseField.destino), contains('4'));
    });

    test('REFERENCIA_INVALIDA del servidor se muestra en el campo y no avanza', () async {
      final t = _Router((m, p, h) {
        if (m == 'POST' && p == '/api/gestopago/pagos/validar') {
          return _err(422, 'REFERENCIA_INVALIDA');
        }
        return _rutaBase(m, p);
      });
      final c = _compra(t);
      await c.prevalidarYRevisar(montoRaw: '150', destinoRaw: 'ABC12345');
      expect(c.stage, PurchaseFlowStage.capture);
      expect(c.errorDe(PurchaseField.destino), contains('referencia'));
      expect(c.primerCampoInvalido, PurchaseField.destino);
      c.limpiarErrorDe(PurchaseField.destino);
      expect(c.errorDe(PurchaseField.destino), isNull);
    });
  });

  group('Disponibilidad previa al login (servidor lento)', () {
    test('tiempo acotado: si no responde, TIEMPO_AGOTADO', () async {
      final nunca = Completer<RawHttpResponse>();
      final t = _Router((m, p, h) => nunca.future);
      final api = GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: t,
      );
      await expectLater(
        api.comprobarDisponibilidad(timeout: const Duration(milliseconds: 40)),
        throwsA(
          isA<GpagoApiException>().having(
            (e) => e.codigo,
            'codigo',
            'TIEMPO_AGOTADO',
          ),
        ),
      );
    });

    test('una sola comprobación a la vez, sin login mientras comprueba, y reintento manual', () async {
      final espera = Completer<RawHttpResponse>();
      var llamadas = 0;
      var falla = true;
      final t = _Router((m, p, h) {
        if (m == 'GET' && p == '/catalogos/sexos') {
          llamadas++;
          if (llamadas == 1) return espera.future;
          if (falla) throw _timeout;
          return const RawHttpResponse(statusCode: 200, body: '[]');
        }
        throw StateError('No debe llamarse: $m $p');
      });
      final ctrl = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: t,
        ),
        storage: InMemorySessionStorage(),
      );

      final a = ctrl.comprobarDisponibilidad();
      final b = ctrl.comprobarDisponibilidad(); // ignorada: ya hay una en curso
      expect(ctrl.availability, ApiAvailability.checking);
      await ctrl.iniciarLogin(correo: 'a@b.com', password: 'x'); // bloqueado
      expect(t.calls, ['GET /catalogos/sexos']);

      espera.completeError(_timeout);
      await Future.wait([a, b]);
      expect(llamadas, 1);
      expect(ctrl.availability, ApiAvailability.unavailable);
      expect(ctrl.availabilityError, isNotNull);

      // Reintento solo por acción de la persona.
      falla = false;
      await ctrl.comprobarDisponibilidad();
      expect(ctrl.availability, ApiAvailability.available);
      expect(llamadas, 2);
    });
  });

  group('Logos oficiales de GestoPago',(){
    test('IDs ausentes o no positivos usan respaldo',(){
      expect(GpagoServiceLogos.urlDe(null,px:88),isNull);
      expect(GpagoServiceLogos.urlDe(0,px:88),isNull);
      expect(GpagoServiceLogos.urlDe(-1,px:88),isNull);
    });
    test('Construye el GET documentado sin secretos',(){
      final url=GpagoServiceLogos.urlDe(79,px:88)!;
      expect(url.scheme,'https');expect(url.host,'gestopago.portalventas.net');
      expect(url.path,'/sistema/images/gestopago/servicios/79.png');expect(url.query,isEmpty);
    });
    test('No necesita un mapeo de empresas ni clave de otra API',(){
      expect(GpagoServiceLogos.integracionActiva,isTrue);
      expect(GpagoServiceLogos.urlDe(123,px:88),isNotNull);
    });
    testWidgets('Si la imagen falla se muestra el respaldo sin desbordamientos',(tester)async{
      await tester.pumpWidget(const MaterialApp(home:Scaffold(body:Column(children:[
        GpagoServiceVisual(idServicio:79,idCatTipoServicio:15,nombre:'Agua'),GpagoLogoAttribution(),
      ]))));
      await tester.pumpAndSettle();expect(find.byIcon(Icons.water_drop_rounded),findsOneWidget);
      expect(find.byKey(const Key('logo_attribution')),findsOneWidget);expect(tester.takeException(),isNull);
    });
  });
  group('GpagoApiClient: manejo centralizado de excepciones', () {
    test('mapea SocketException, HttpException, TlsException y TimeoutException', () async {
      final casos = <(Exception, String)>[
        (const SocketException('sin red'), 'ERROR_COMUNICACION'),
        (const HttpException('conexión cortada'), 'ERROR_COMUNICACION'),
        (const TlsException('certificado inválido'), 'ERROR_CERTIFICADO'),
        (TimeoutException('tardó'), 'TIEMPO_AGOTADO'),
      ];

      for (final (excepcion, codigoEsperado) in casos) {
        final api = GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: _Router((m, p, h) => throw excepcion),
        );

        await expectLater(
          api.comprobarDisponibilidad(),
          throwsA(
            isA<GpagoApiException>()
                .having((e) => e.codigo, 'codigo', codigoEsperado)
                .having((e) => e.isNetworkError, 'isNetworkError', isTrue),
          ),
        );

        await expectLater(
          api.iniciarLogin(correo: 'a@b.com', password: 'secret'),
          throwsA(
            isA<GpagoApiException>()
                .having((e) => e.codigo, 'codigo', codigoEsperado)
                .having((e) => e.isNetworkError, 'isNetworkError', isTrue),
          ),
        );
      }
    });

    test('convierte payloads 200 con forma inesperada en RESPUESTA_INVALIDA', () async {
      final api = GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: _StubTransport(
          () => const RawHttpResponse(statusCode: 200, body: '{"datos": []}'),
        ),
      );

      await expectLater(
        api.consultarPerfilAuth(accessToken: 'token'),
        throwsA(
          isA<GpagoApiException>().having(
            (e) => e.codigo,
            'codigo',
            'RESPUESTA_INVALIDA',
          ),
        ),
      );
    });
  });

  group('GpagoPaginationBar', () {
    test('buildItems genera ventana compacta con elipsis', () {
      expect(GpagoPaginationBar.buildItems(0, 25), [0, 1, null, 24]);
      expect(GpagoPaginationBar.buildItems(10, 25), [0, null, 9, 10, 11, null, 24]);
      expect(GpagoPaginationBar.buildItems(24, 25), [0, null, 23, 24]);
    });

    testWidgets('muestra página activa, elipsis y no desborda a 320px y 1.6x', (tester) async {
      tester.view.devicePixelRatio = 1.0;
      tester.view.physicalSize = const Size(320, 640);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      int? selected;
      await tester.pumpWidget(
        MaterialApp(
          theme: GpagoTokens.lightTheme(),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(1.6)),
            child: child!,
          ),
          home: Scaffold(
            body: GpagoPaginationBar(
              currentPage: 0,
              totalPages: 12,
              onPageSelected: (p) => selected = p,
            ),
          ),
        ),
      );

      expect(find.text('Anterior'), findsOneWidget);
      expect(find.text('Siguiente'), findsOneWidget);
      expect(find.text('…'), findsOneWidget);
      expect(tester.takeException(), isNull);

      await tester.tap(find.text('2'));
      expect(selected, 1);
    });
  });
}
