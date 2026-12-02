import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/controllers/auth_controller.dart';
import 'package:gpago_app/main.dart';
import 'package:gpago_app/models/auth_models.dart';
import 'package:gpago_app/services/gpago_api_client.dart';
import 'package:gpago_app/services/session_storage.dart';
import 'package:gpago_app/theme/gpago_theme.dart';

typedef _Handler = Future<RawHttpResponse> Function(
  String method,
  String path,
  Map<String, String> headers,
  Map<String, dynamic>? body,
);

class _FakeTransport implements GpagoHttpTransport {
  _FakeTransport(this.handler);

  final _Handler handler;
  final List<String> calls = [];

  /// Sonda pública previa al login (`GET /catalogos/sexos`); no cuenta en [calls].
  Future<RawHttpResponse> Function()? availability;
  int availabilityCalls = 0;

  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    if (method == 'GET' && uri.path == '/catalogos/sexos') {
      availabilityCalls++;
      return availability != null
          ? availability!()
          : const RawHttpResponse(statusCode: 200, body: '[]');
    }
    final fullPath = uri.hasQuery ? '${uri.path}?${uri.query}' : uri.path;
    if (method == 'GET' && uri.path == '/abonos/me') {
      return _okJson({'contenido': [], 'page': 0, 'size': 5, 'totalElementos': 0, 'totalPaginas': 0});
    }
    calls.add('$method $fullPath');
    final decoded = body != null
        ? jsonDecode(body) as Map<String, dynamic>
        : null;
    return handler(method, fullPath, headers, decoded);
  }
}

RawHttpResponse _okJson(Object datos, {int statusCode = 200}) {
  return RawHttpResponse(
    statusCode: statusCode,
    body: jsonEncode({
      'timestamp': '2026-11-21T16:30:00',
      'status': statusCode,
      'codigo': 'EXITO',
      'mensaje': 'Operación realizada correctamente',
      'path': '/auth',
      'datos': datos,
      'errores': <Object>[],
    }),
  );
}

RawHttpResponse _errJson(
  int status,
  String codigo,
  String mensaje, {
  Object? datos,
}) {
  return RawHttpResponse(
    statusCode: status,
    body: jsonEncode({
      'timestamp': '2026-11-21T16:30:00',
      'status': status,
      'codigo': codigo,
      'mensaje': mensaje,
      'path': '/auth',
      'datos': ?datos,
      'errores': <Object>[],
    }),
  );
}

Future<void> _ensureMountedAndVisible(WidgetTester tester, Finder finder) async {
  if (finder.evaluate().isEmpty) {
    final listFinder = find.byType(ListView);
    if (listFinder.evaluate().isNotEmpty) {
      await tester.scrollUntilVisible(
        finder,
        200,
        scrollable: find.descendant(
          of: listFinder.last,
          matching: find.byType(Scrollable),
        ).first,
      );
    }
  }
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

Future<void> _tapVisible(WidgetTester tester, Key key) async {
  final finder = find.byKey(key);
  await _ensureMountedAndVisible(tester, finder);
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Flujo completo Login -> Pegar OTP -> Ruta protegida y Logout', (
    WidgetTester tester,
  ) async {
    final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
    String? clipboardText = '654321';
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.getData') {
        return <String, dynamic>{'text': clipboardText};
      }
      return null;
    });

    final transport = _FakeTransport((method, path, headers, body) async {
      if (method == 'POST' && path == '/auth/login') {
        expect(body?['plataforma'], 'ANDROID');
        return _okJson({
          'desafioId': '11111111-1111-1111-1111-111111111111',
          'correoEnmascarado': 'u***o@example.com',
          'plataforma': 'ANDROID',
          'requiereOtp': true,
          'expiresIn': 180,
          'expiresAt': now.add(const Duration(seconds: 180)).toIso8601String(),
          'intentosRestantes': 3,
          'reenviosRestantes': 3,
        });
      }
      if (method == 'POST' && path == '/auth/otp/verificar') {
        expect(body?['codigoOtp'], '654321');
        return _okJson({
          'accessToken': 'jwt-android-1',
          'tokenType': 'Bearer',
          'expiresIn': 300,
          'expiresAt': now.add(const Duration(seconds: 300)).toIso8601String(),
          'sesionId': '22222222-2222-2222-2222-222222222222',
          'plataforma': 'ANDROID',
        });
      }
      if (method == 'GET' && path == '/auth/me') {
        expect(headers['Authorization'], 'Bearer jwt-android-1');
        return _okJson({
          'usuarioId': 7,
          'clienteId': 12,
          'correo': 'usuario@example.com',
          'activo': true,
          'rol': 'CLIENTE',
        });
      }
      if (method == 'GET' && path == '/clientes/me') {
        return _okJson({
          'cliente': {
            'clienteId': 12,
            'nombre': 'Ana',
            'apellidoPaterno': 'Pérez',
            'apellidoMaterno': 'López',
            'correo': 'usuario@example.com',
            'estatus': 'ACTIVO',
          },
        });
      }
      if (method == 'GET' && path == '/cuentas/me') {
        return _okJson([
          {
            'cuentaId': 45,
            'numeroCuenta': '12345678901234567890',
            'clienteId': 12,
            'saldo': 1250.5,
            'estatus': 'ACTIVA',
          },
        ]);
      }
      if (method == 'POST' && path == '/auth/logout') {
        return const RawHttpResponse(statusCode: 204, body: '');
      }
      fail('Ruta inesperada: $method $path');
    });

    final storage = InMemorySessionStorage();
    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: storage,
      clock: () => now,
    );

    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pumpAndSettle();

    expect(find.text('Iniciar sesión'), findsOneWidget);
    await tester.enterText(
      find.byKey(const Key('login_correo_field')),
      'usuario@example.com',
    );
    await tester.enterText(
      find.byKey(const Key('login_password_field')),
      'Secreto123!',
    );
    await tester.ensureVisible(find.byKey(const Key('login_submit_button')));
    await tester.tap(find.byKey(const Key('login_submit_button')));
    await tester.pumpAndSettle();

    expect(find.text('Verificación en dos pasos'), findsOneWidget);
    await tester.tap(find.byKey(const Key('otp_paste_button')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('otp_verify_button')));
    await tester.pumpAndSettle();

    // Inicio: saludo con el nombre, saldo y acceso destacado a pagar.
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);
    expect(find.text('Ana'), findsOneWidget);
    expect(find.text('\$1,250.50 MXN'), findsOneWidget);
    expect(find.byKey(const Key('home_pay_service_button')), findsOneWidget);
    expect((await storage.read())?.accessToken, 'jwt-android-1');

    // Perfil: datos, cuentas, seguridad y cierre de sesión.
    await tester.tap(find.byKey(const Key('nav_profile_tab')));
    await tester.pumpAndSettle();
    expect(find.text('Ana Pérez López'), findsOneWidget);
    expect(find.text('Cuenta ID #45'), findsOneWidget);
    expect(find.text('\$1,250.50 MXN'), findsOneWidget);
    await _ensureMountedAndVisible(tester, find.text('Cuenta verificada'));
    expect(find.text('Cuenta verificada'), findsOneWidget);

    await _tapVisible(tester, const Key('logout_button'));
    // Ahora se pide confirmación antes de cerrar la sesión.
    expect(find.byKey(const Key('logout_confirm_dialog')), findsOneWidget);
    await _tapVisible(tester, const Key('logout_confirm_button'));

    expect(find.text('Iniciar sesión'), findsOneWidget);
    expect(find.text('Sesión cerrada'), findsOneWidget);
    expect(await storage.read(), isNull);
    expect(transport.calls, contains('POST /auth/logout'));
  });

  testWidgets(
    'Rechaza OTP vencido/reutilizado y exige confirmación explícita ante conflicto Web/Android',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      int otpAttempt = 0;

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'POST' && path == '/auth/login') {
          return _okJson({
            'desafioId': '33333333-3333-3333-3333-333333333333',
            'correoEnmascarado': 'u***o@example.com',
            'plataforma': 'ANDROID',
            'requiereOtp': true,
            'expiresIn': 180,
            'expiresAt': now
                .add(const Duration(seconds: 180))
                .toIso8601String(),
            'intentosRestantes': 3,
            'reenviosRestantes': 3,
          });
        }
        if (method == 'POST' && path == '/auth/otp/verificar') {
          otpAttempt++;
          if (otpAttempt == 1) {
            return _errJson(
              401,
              'OTP_EXPIRADO',
              'El código OTP expiró; solicita uno nuevo',
            );
          }
          return _errJson(
            409,
            'CONFLICTO_SESION_ACTIVA',
            'Ya existe una sesión activa en otra plataforma',
            datos: {
              'conflictoSesion': true,
              'desafioId': '33333333-3333-3333-3333-333333333333',
              'tokenConfirmacion': 'token-confirmacion-unico-123456',
              'plataformaActiva': 'WEB',
              'plataformaNueva': 'ANDROID',
              'sesionActivaDesde': now
                  .subtract(const Duration(minutes: 2))
                  .toIso8601String(),
              'expiraConfirmacionEn': now
                  .add(const Duration(minutes: 3))
                  .toIso8601String(),
            },
          );
        }
        if (method == 'POST' && path == '/auth/sesion/reemplazar') {
          expect(body?['confirmarCierre'], true);
          return _okJson({
            'accessToken': 'jwt-android-reemplazo',
            'tokenType': 'Bearer',
            'expiresIn': 300,
            'expiresAt': now
                .add(const Duration(seconds: 300))
                .toIso8601String(),
            'sesionId': '44444444-4444-4444-4444-444444444444',
            'plataforma': 'ANDROID',
          });
        }
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: InMemorySessionStorage(),
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byKey(const Key('login_correo_field')),
        'usuario@example.com',
      );
      await tester.enterText(
        find.byKey(const Key('login_password_field')),
        'Secreto123!',
      );
      await tester.ensureVisible(find.byKey(const Key('login_submit_button')));
    await tester.tap(find.byKey(const Key('login_submit_button')));
      await tester.pumpAndSettle();

      await tester.enterText(find.byKey(const Key('otp_code_field')), '111111');
      await tester.tap(find.byKey(const Key('otp_verify_button')));
      await tester.pumpAndSettle();

      expect(find.text('El código de verificación venció'), findsOneWidget);

      // Segundo intento dispara conflicto Web/Android
      await tester.enterText(find.byKey(const Key('otp_code_field')), '654321');
      await tester.tap(find.byKey(const Key('otp_verify_button')));
      await tester.pumpAndSettle();

      expect(find.text('Sesión activa en otra plataforma'), findsOneWidget);
      expect(find.textContaining('GPago Web'), findsWidgets);

      await tester.tap(find.byKey(const Key('conflict_confirm_button')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('home_pay_service_button')), findsOneWidget);
      expect(controller.tokens?.accessToken, 'jwt-android-reemplazo');
    },
  );

  testWidgets('Restaura sesión y expulsa si el backend revocó el JWT (401)', (
    WidgetTester tester,
  ) async {
    final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
    final storage = InMemorySessionStorage(
      LoginTokensDto(
        accessToken: 'jwt-revocado',
        tokenType: 'Bearer',
        expiresIn: 300,
        expiresAt: now.add(const Duration(seconds: 200)),
        sesionId: '55555555-5555-5555-5555-555555555555',
        plataforma: PlataformaCliente.android,
      ),
    );

    final transport = _FakeTransport((method, path, headers, body) async {
      return _errJson(401, 'NO_AUTENTICADO', 'Sesión revocada');
    });

    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: storage,
      clock: () => now,
    );

    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pumpAndSettle();

    expect(find.text('Iniciar sesión'), findsOneWidget);
    expect(find.text('Sesión revocada o expirada'), findsOneWidget);
    expect(await storage.read(), isNull);
  });

  testWidgets(
    'M2: Lista catálogo real, agrupa por idCatTipoServicio, muestra detalle y no invoca sincronización',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-catalogo-ok',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '66666666-6666-6666-6666-666666666666',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          expect(headers['Authorization'], 'Bearer jwt-catalogo-ok');
          return _okJson([
            {
              'id': 1,
              'idProducto': 185,
              'idServicio': 56,
              'servicio': 'Servicio Agua',
              'producto': 'Agua Cancun',
              'idCatTipoServicio': 15,
              'tipoFront': '2',
              'hasDigitoVerificador': false,
              'precio': 10.00,
              'showAyuda': true,
              'tipoReferencia': 'c',
              'legend': 'Atención a clientes',
              'fechaCreacion': '2026-10-08T12:00:00',
              'fechaActualizacion': '2026-10-08T12:00:00',
              'activo': true,
            },
            {
              'id': 2,
              'idProducto': 210,
              'idServicio': 80,
              'servicio': 'Telefonía',
              'producto': 'Recarga 100',
              'idCatTipoServicio': 20,
              'tipoFront': '1',
              'reglasCompra': {'habilitado': true, 'destino': 'TELEFONO', 'requiereReferencia': false, 'montoFijo': 40},
              'hasDigitoVerificador': true,
              'precio': 100.00,
              'showAyuda': false,
              'tipoReferencia': null,
              'legend': null,
              'fechaCreacion': '2026-10-08T12:00:00',
              'fechaActualizacion': '2026-10-08T12:00:00',
              'activo': false,
            },
          ]);
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('nav_catalog_tab')));
      await tester.pumpAndSettle();

      expect(find.text('Catálogo de servicios'), findsOneWidget);
      expect(find.byKey(const Key('catalog_chip_all')), findsOneWidget);
      expect(find.text('Todas · 2'), findsOneWidget);
      expect(find.byKey(const Key('catalog_chip_15')), findsOneWidget);
      expect(find.byKey(const Key('catalog_chip_20')), findsOneWidget);
      // Nombre documentado para el id 15; id desconocido -> etiqueta neutra.
      expect(find.text('Derechos de agua · 1'), findsOneWidget);
      expect(find.text('Otros servicios · 1'), findsOneWidget);
      expect(find.textContaining('Categoría #'), findsNothing);
      expect(find.text('Agua Cancun'), findsOneWidget);
      expect(find.text('Recarga 100'), findsOneWidget);
      expect(find.text('Activo en catálogo'), findsOneWidget);
      expect(find.text('No activo'), findsOneWidget);

      // Filtrar por la categoría 20 (id sin nombre documentado)
      await tester.tap(find.byKey(const Key('catalog_chip_20')));
      await tester.pumpAndSettle();
      expect(find.text('Agua Cancun'), findsNothing);
      expect(find.text('Recarga 100'), findsOneWidget);

      // Abrir detalle del producto no disponible y sin leyenda
      final detailBtn = find.byKey(const Key('product_detail_button_210'));
      await tester.ensureVisible(detailBtn);
      await tester.pumpAndSettle();
      await tester.tap(detailBtn);
      await tester.pumpAndSettle();
      expect(find.text('210'), findsOneWidget);
      expect(
        find.text('Sin indicaciones adicionales registradas para este producto.'),
        findsOneWidget,
      );
      final actionButton = tester.widget<ElevatedButton>(
        find.byKey(const Key('product_detail_action_button')),
      );
      expect(actionButton.onPressed, isNull);

      expect(
        transport.calls.any(
          (call) =>
              call.contains('sincronizar') ||
              call.contains('consultar-externo'),
        ),
        isFalse,
      );
    },
  );

  testWidgets('Navegación: volver a Inicio desde cada pestaña y con el botón atrás', (
    WidgetTester tester,
  ) async {
    final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
    final storage = InMemorySessionStorage(
      LoginTokensDto(
        accessToken: 'jwt-navegacion',
        tokenType: 'Bearer',
        expiresIn: 300,
        expiresAt: now.add(const Duration(seconds: 300)),
        sesionId: '88888888-8888-8888-8888-888888888888',
        plataforma: PlataformaCliente.android,
      ),
    );

    final transport = _FakeTransport((method, path, headers, body) async {
      if (method == 'GET' && path == '/auth/me') {
        return _okJson({
          'usuarioId': 7,
          'clienteId': 12,
          'correo': 'usuario@example.com',
          'activo': true,
          'rol': 'CLIENTE',
        });
      }
      if (method == 'GET' && path == '/clientes/me') {
        return _okJson({
          'cliente': {
            'clienteId': 12,
            'nombre': 'Ana',
            'apellidoPaterno': 'Pérez',
            'apellidoMaterno': 'López',
            'correo': 'usuario@example.com',
            'estatus': 'ACTIVO',
          },
        });
      }
      if (method == 'GET' && path == '/cuentas/me') {
        return _okJson([]);
      }
      if (method == 'GET' && path == '/api/gestopago/productos') {
        return _okJson([]);
      }
      if (method == 'GET' && path.startsWith('/api/gestopago/pagos')) {
        return _okJson({
          'contenido': <Object>[],
          'page': 0,
          'size': 10,
          'totalElementos': 0,
          'totalPaginas': 0,
        });
      }
      fail('Ruta inesperada: $method $path');
    });

    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: storage,
      clock: () => now,
    );

    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);

    // Flecha de volver en cada pestaña.
    await _tapVisible(tester, const Key('nav_catalog_tab'));
    await _tapVisible(tester, const Key('catalog_back_home_button'));
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);

    await _tapVisible(tester, const Key('nav_history_tab'));
    await _tapVisible(tester, const Key('history_back_home_button'));
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);

    await _tapVisible(tester, const Key('nav_profile_tab'));
    await _tapVisible(tester, const Key('profile_back_home_button'));
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);

    // Botón atrás del sistema: regresa a Inicio antes de salir.
    await _tapVisible(tester, const Key('nav_catalog_tab'));
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home_greeting_name')), findsOneWidget);
  });

  testWidgets('M2: Maneja catálogo vacío sin inventar productos', (
    WidgetTester tester,
  ) async {
    final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
    final storage = InMemorySessionStorage(
      LoginTokensDto(
        accessToken: 'jwt-catalogo-vacio',
        tokenType: 'Bearer',
        expiresIn: 300,
        expiresAt: now.add(const Duration(seconds: 300)),
        sesionId: '77777777-7777-7777-7777-777777777777',
        plataforma: PlataformaCliente.android,
      ),
    );

    final transport = _FakeTransport((method, path, headers, body) async {
      if (method == 'GET' && path == '/auth/me') {
        return _okJson({
          'usuarioId': 7,
          'clienteId': 12,
          'correo': 'usuario@example.com',
          'activo': true,
          'rol': 'CLIENTE',
        });
      }
      if (method == 'GET' && path == '/clientes/me') {
        return _okJson({
          'cliente': {
            'clienteId': 12,
            'nombre': 'Ana',
            'apellidoPaterno': 'Pérez',
            'apellidoMaterno': 'López',
            'correo': 'usuario@example.com',
            'estatus': 'ACTIVO',
          },
        });
      }
      if (method == 'GET' && path == '/cuentas/me') {
        return _okJson([]);
      }
      if (method == 'GET' && path == '/api/gestopago/productos') {
        return _okJson([]);
      }
      fail('Ruta inesperada: $method $path');
    });

    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: storage,
      clock: () => now,
    );

    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('nav_catalog_tab')));
    await tester.pumpAndSettle();

    expect(find.text('Catálogo sin productos disponibles'), findsOneWidget);
  });

  testWidgets(
    'M2: Maneja error de red y servicio indisponible con recuperación al reintentar',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      int catalogAttempts = 0;
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-catalogo-red',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '88888888-8888-8888-8888-888888888888',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          catalogAttempts++;
          if (catalogAttempts == 1) {
            throw const GpagoApiException(
              statusCode: 0,
              codigo: 'ERROR_COMUNICACION',
              mensaje: 'Sin conexión de red al consultar el catálogo',
              isNetworkError: true,
            );
          }
          if (catalogAttempts == 2) {
            return _errJson(
              503,
              'SERVICIO_EXTERNO',
              'Catálogo temporalmente no disponible',
            );
          }
          return _okJson([
            {
              'id': 1,
              'idProducto': 185,
              'idServicio': 56,
              'servicio': 'Servicio Agua',
              'producto': 'Agua Cancun',
              'idCatTipoServicio': 15,
              'tipoFront': '2',
              'hasDigitoVerificador': false,
              'precio': 10.00,
              'showAyuda': false,
              'tipoReferencia': 'c',
              'legend': null,
              'activo': true,
            },
          ]);
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('nav_catalog_tab')));
      await tester.pumpAndSettle();
      expect(find.text('Sin conexión con GPago'), findsOneWidget);

      await tester.tap(find.byKey(const Key('catalog_retry_button')));
      await tester.pumpAndSettle();
      expect(find.text('Catálogo no disponible'), findsOneWidget);

      await tester.tap(find.byKey(const Key('catalog_retry_button')));
      await tester.pumpAndSettle();
      expect(find.text('Agua Cancun'), findsOneWidget);
    },
  );

  testWidgets(
    'M3: Prevalidación, confirmación expresa, anti-doble-toque, RESERVED -> CAPTURED y comprobante real',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final completer202 = Completer<RawHttpResponse>();
      final idempotencyKeys = <String>[];
      int postPagosCount = 0;
      double saldoDisponible = 500.0;
      double saldoContabilizado = 500.0;
      double saldoReservado = 0.0;

      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-m3-ok',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '99999999-9999-9999-9999-999999999999',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([
            {
              'cuentaId': 45,
              'numeroCuenta': '12345678901234567890',
              'clienteId': 12,
              'saldo': 500.00,
              'estatus': 'ACTIVA',
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _okJson([
            {
              'id': 1,
              'idProducto': 219,
              'idServicio': 78,
              'servicio': 'Oui Movil',
              'producto': 'Recarga 40',
              'idCatTipoServicio': 13,
              'tipoFront': '1',
              'reglasCompra': {'habilitado': true, 'destino': 'TELEFONO', 'requiereReferencia': false, 'montoFijo': 40},
              'hasDigitoVerificador': false,
              'precio': 40.00,
              'showAyuda': true,
              'tipoReferencia': 'a',
              'legend': 'Recarga tiempo aire 10 dígitos',
              'activo': true,
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/cuentas/45/saldo') {
          return _okJson({
            'cuentaId': 45,
            'contabilizado': saldoContabilizado,
            'reservado': saldoReservado,
            'disponible': saldoDisponible,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos/validar') {
          expect(body?['idServicio'], 78);
          expect(body?['idProducto'], 219);
          expect(body?['montoPago'], 40);
          expect(body?['telefono'], '5512345678');
          expect(body?.containsKey('referencia'), isFalse);
          return _okJson({
            'contratoLocalValido': true,
            'idServicio': 78,
            'idProducto': 219,
            'montoPago': 40.00,
            'requiereVerificacionReferencia': false,
            'pagoEnviado': false,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos') {
          postPagosCount++;
          idempotencyKeys.add(headers['Idempotency-Key'] ?? '');
          expect(body?['cuentaId'], 45);
          expect(body?['pago']['telefono'], '5512345678');
          return completer202.future;
        }
        if (method == 'GET' &&
            path ==
                '/api/gestopago/pagos/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee') {
          saldoContabilizado = 460.00;
          saldoReservado = 0.00;
          saldoDisponible = 460.00;
          return _okJson({
            'id': 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
            'cuentaId': 45,
            'monto': 40.00,
            'estado': 'CAPTURED',
            'revisionManual': false,
            'referenciaInternaUpc': '000000123456789',
          });
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_catalog_tab'));
      await _tapVisible(tester, const Key('product_detail_button_219'));
      await _tapVisible(tester, const Key('product_detail_action_button'));

      expect(find.text('Preparar pago'), findsOneWidget);
      expect(find.text('\$500.00 MXN'), findsWidgets);

      await tester.ensureVisible(find.byKey(const Key('purchase_phone_field')));
      await tester.enterText(
        find.byKey(const Key('purchase_phone_field')),
        '5512345678',
      );
      await _tapVisible(tester, const Key('purchase_validate_button'));

      expect(find.text('Confirmar y pagar servicio'), findsOneWidget);
      expect(find.text('\$40.00 MXN'), findsWidgets);

      // Doble toque rápido en el botón de confirmación: solo debe dispararse 1 POST.
      final submitFinder = find.byKey(
        const Key('purchase_confirm_submit_button'),
      );
      await tester.ensureVisible(submitFinder);
      await tester.tap(submitFinder);
      await tester.pump();
      await tester.tap(submitFinder, warnIfMissed: false);
      await tester.pump();

      expect(postPagosCount, 1);
      expect(idempotencyKeys.single.length, greaterThanOrEqualTo(8));

      completer202.complete(
        _okJson({
          'id': 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
          'cuentaId': 45,
          'monto': 40.00,
          'estado': 'RESERVED',
          'revisionManual': false,
        }, statusCode: 202),
      );
      await tester.pumpAndSettle();

      // 202 RESERVED NO muestra comprobante de éxito.
      expect(find.byKey(const Key('purchase_pending_card')), findsOneWidget);
      expect(find.byKey(const Key('purchase_receipt_card')), findsNothing);

      await _tapVisible(tester, const Key('purchase_poll_status_button'));

      // Solo CAPTURED presenta comprobante con UUID y fecha real del servidor.
      expect(find.byKey(const Key('purchase_receipt_card')), findsOneWidget);
      expect(
        find.text('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'),
        findsOneWidget,
      );
      expect(find.text('000000123456789'), findsOneWidget);
      expect(find.byKey(const Key('purchase_receipt_legend')), findsOneWidget);
      expect(find.text('Recarga tiempo aire 10 dígitos'), findsWidgets);
      expect(
        find.text(
          GpagoTokens.formatServerTimestamp(
            DateTime.parse('2026-11-21T16:30:00'),
          ),
        ),
        findsOneWidget,
      );
      expect(find.text('\$460.00 MXN'), findsWidgets);
    },
  );

  testWidgets(
    'M3: Timeout e incertidumbre conservan Idempotency-Key y permiten recuperar; UNKNOWN -> FAILED y conflicto 409',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final observedKeys = <String>[];
      final observedLookupKeys = <String>[];
      int scenario = 0;

      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-m3-uncertain',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '10101010-1010-1010-1010-101010101010',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([
            {
              'cuentaId': 45,
              'numeroCuenta': '12345678901234567890',
              'clienteId': 12,
              'saldo': 500.00,
              'estatus': 'ACTIVA',
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _okJson([
            {
              'id': 1,
              'idProducto': 219,
              'idServicio': 78,
              'servicio': 'Oui Movil',
              'producto': 'Recarga 40',
              'idCatTipoServicio': 13,
              'tipoFront': '1',
              'reglasCompra': {'habilitado': true, 'destino': 'TELEFONO', 'requiereReferencia': false, 'montoFijo': 40},
              'hasDigitoVerificador': false,
              'precio': 40.00,
              'showAyuda': false,
              'tipoReferencia': null,
              'legend': null,
              'activo': true,
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/cuentas/45/saldo') {
          return _okJson({
            'cuentaId': 45,
            'contabilizado': 500.00,
            'reservado': 0.00,
            'disponible': 500.00,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos/validar') {
          return _okJson({
            'contratoLocalValido': true,
            'idServicio': 78,
            'idProducto': 219,
            'montoPago': 40.00,
            'requiereVerificacionReferencia': false,
            'pagoEnviado': false,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos') {
          observedKeys.add(headers['Idempotency-Key'] ?? '');
          if (scenario == 0) {
            scenario = 1;
            throw const GpagoApiException(
              statusCode: 0,
              codigo: 'ERROR_COMUNICACION',
              mensaje: 'Timeout de red esperando respuesta de pago',
              isNetworkError: true,
            );
          }
          return _errJson(
            409,
            'IDEMPOTENCIA_CONFLICTO',
            'La clave ya corresponde a otros datos.',
          );
        }
        if (method == 'GET' && path.startsWith('/api/gestopago/pagos/por-clave')) {
          observedLookupKeys.add(headers['Idempotency-Key'] ?? '');
          return _okJson({
            'id': '11111111-2222-4333-8444-555555555555',
            'cuentaId': 45,
            'monto': 40.00,
            'estado': 'UNKNOWN',
            'revisionManual': false,
          });
        }
        if (method == 'POST' &&
            path ==
                '/api/gestopago/pagos/11111111-2222-4333-8444-555555555555/conciliar') {
          return _okJson({
            'id': '11111111-2222-4333-8444-555555555555',
            'cuentaId': 45,
            'monto': 40.00,
            'estado': 'FAILED',
            'revisionManual': false,
          });
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_catalog_tab'));
      await _tapVisible(tester, const Key('product_detail_button_219'));
      await _tapVisible(tester, const Key('product_detail_action_button'));

      await tester.ensureVisible(find.byKey(const Key('purchase_phone_field')));
      await tester.enterText(
        find.byKey(const Key('purchase_phone_field')),
        '5512345678',
      );
      await _tapVisible(tester, const Key('purchase_validate_button'));
      await _tapVisible(tester, const Key('purchase_confirm_submit_button'));

      // Timeout => Comunicación incierta, sin tratar como FAILED y conservando Idempotency-Key.
      expect(find.byKey(const Key('purchase_uncertain_card')), findsOneWidget);
      expect(find.byKey(const Key('purchase_rejected_card')), findsNothing);
      expect(find.byKey(const Key('purchase_receipt_card')), findsNothing);
      expect(observedKeys.length, 1);

      // Recuperar consultando por la EXACTA misma clave (GET), sin reenviar el POST.
      await _tapVisible(tester, const Key('purchase_recover_button'));

      expect(observedKeys.length, 1);
      expect(observedLookupKeys, [observedKeys[0]]);
      expect(find.byKey(const Key('purchase_pending_card')), findsOneWidget);

      // Conciliar UNKNOWN -> FAILED definitivo sin comprobante de éxito.
      await _tapVisible(tester, const Key('purchase_reconcile_button'));

      expect(find.byKey(const Key('purchase_rejected_card')), findsOneWidget);
      expect(find.byKey(const Key('purchase_receipt_card')), findsNothing);
      expect(find.text('Operación rechazada'), findsOneWidget);

      // Volver al catálogo y probar escenario de conflicto 409 en nueva compra.
      await _tapVisible(tester, const Key('purchase_back_to_catalog_button'));

      await _tapVisible(tester, const Key('product_detail_button_219'));
      await _tapVisible(tester, const Key('product_detail_action_button'));
      await tester.ensureVisible(find.byKey(const Key('purchase_phone_field')));
      await tester.enterText(
        find.byKey(const Key('purchase_phone_field')),
        '5512345679',
      );
      await _tapVisible(tester, const Key('purchase_validate_button'));
      await _tapVisible(tester, const Key('purchase_confirm_submit_button'));

      expect(find.byKey(const Key('purchase_rejected_card')), findsOneWidget);
      await _ensureMountedAndVisible(
        tester,
        find.text('Código de servidor: IDEMPOTENCIA_CONFLICTO'),
      );
      expect(
        find.text('Código de servidor: IDEMPOTENCIA_CONFLICTO'),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'M4: Historial paginado de todos los estados y detalle trazable sin fabricar folios',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-m4-ok',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '12121212-1212-1212-1212-121212121212',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        if (method == 'GET' &&
            path == '/api/gestopago/pagos/historial?page=0&size=10') {
          return _okJson({
            'contenido': [
              {
                'id': 'aaaaaaaa-0001-4000-8000-000000000001',
                'cuentaId': 45,
                'idServicio': 78,
                'servicio': 'Oui Movil',
                'idProducto': 219,
                'producto': 'Recarga 40',
                'monto': 40.00,
                'estado': 'CAPTURED',
                'referenciaInternaUpc': '100000000000001',
                'folioProveedorIdTx': 'TX-M4-001',
                'creadoEn': '2026-11-21T10:25:00',
                'capturadoEn': '2026-11-21T10:30:00',
              },
              {
                'id': 'aaaaaaaa-0002-4000-8000-000000000002',
                'cuentaId': 45,
                'idServicio': 56,
                'servicio': 'Servicio Luz',
                'idProducto': 300,
                'producto': 'Pago Luz',
                'monto': 250.00,
                'estado': 'CAPTURED',
                'referenciaInternaUpc': '100000000000002',
                'folioProveedorIdTx': null,
                'creadoEn': '2026-11-20T09:00:00',
                'capturadoEn': '2026-11-20T09:05:00',
              },
              // Operación rechazada: ahora se muestra en el historial como constancia de intento.
              {
                'id': 'bbbbbbbb-0009-4000-8000-000000000009',
                'cuentaId': 45,
                'idServicio': 78,
                'servicio': 'Oui Movil',
                'idProducto': 219,
                'producto': 'Intento Fallido',
                'monto': 40.00,
                'estado': 'FAILED',
                'referenciaInternaUpc': '999999999999999',
                'folioProveedorIdTx': null,
              },
            ],
            'page': 0,
            'size': 10,
            'totalElementos': 11,
            'totalPaginas': 2,
          });
        }
        if (method == 'GET' &&
            path == '/api/gestopago/pagos/historial?page=1&size=10') {
          return _okJson({
            'contenido': [
              {
                'id': 'aaaaaaaa-0003-4000-8000-000000000003',
                'cuentaId': 45,
                'idServicio': 80,
                'servicio': null,
                'idProducto': 310,
                'producto': null,
                'monto': 120.00,
                'estado': 'CAPTURED',
                'referenciaInternaUpc': '100000000000003',
                'folioProveedorIdTx': null,
                'creadoEn': '2026-11-19T14:00:00',
                'capturadoEn': '2026-11-19T14:01:00',
              },
            ],
            'page': 1,
            'size': 10,
            'totalElementos': 11,
            'totalPaginas': 2,
          });
        }
        if (method == 'GET' &&
            path ==
                '/api/gestopago/pagos/historial/aaaaaaaa-0003-4000-8000-000000000003') {
          return _okJson({
            'id': 'aaaaaaaa-0003-4000-8000-000000000003',
            'cuentaId': 45,
            'idServicio': 80,
            'servicio': 'Internet MX',
            'idProducto': 310,
            'producto': 'Paquete Hogar 120',
            'monto': 120.00,
            'estado': 'CAPTURED',
            'referenciaInternaUpc': '100000000000003',
            'folioProveedorIdTx': 'TX-DET-310',
            'creadoEn': '2026-11-19T14:00:00',
            'capturadoEn': '2026-11-19T14:01:00',
          });
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_history_tab'));

      expect(find.text('Historial'), findsWidgets);
      expect(find.text('Recarga 40'), findsOneWidget);
      expect(find.text('Pago Luz'), findsOneWidget);
      expect(find.text('TX-M4-001'), findsOneWidget);
      await _ensureMountedAndVisible(tester, find.text('Intento Fallido'));
      expect(find.text('Intento Fallido'), findsOneWidget);
      expect(find.text('Sin folio externo reportado'), findsOneWidget);
      await _ensureMountedAndVisible(
        tester,
        find.byKey(const Key('history_pagination_bar')),
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('history_pagination_bar')),
          matching: find.text('1'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('history_pagination_bar')),
          matching: find.text('2'),
        ),
        findsOneWidget,
      );

      await _tapVisible(tester, const Key('history_next_page_button'));

      await _ensureMountedAndVisible(
        tester,
        find.byKey(const Key('history_pagination_bar')),
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('history_pagination_bar')),
          matching: find.byWidgetPredicate((w) => w is FilledButton),
        ),
        findsOneWidget,
      );
      await _ensureMountedAndVisible(tester, find.text('Producto #310'));
      expect(find.text('Producto #310'), findsOneWidget);

      await _tapVisible(
        tester,
        const Key(
          'history_detail_button_aaaaaaaa-0003-4000-8000-000000000003',
        ),
      );

      expect(find.text('Comprobante de pago'), findsWidgets);
      expect(find.text('Paquete Hogar 120'), findsOneWidget);
      expect(find.text('TX-DET-310'), findsOneWidget);
      expect(find.text('100000000000003'), findsWidgets);
    },
  );

  testWidgets(
    'M4: Historial maneja error de red con reintento y estado vacío sin fabricar datos',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      int calls = 0;
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-m4-vacio',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '13131313-1313-1313-1313-131313131313',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        if (method == 'GET' &&
            path == '/api/gestopago/pagos/historial?page=0&size=10') {
          calls++;
          if (calls == 1) {
            throw const GpagoApiException(
              statusCode: 0,
              codigo: 'ERROR_COMUNICACION',
              mensaje: 'Error de red consultando historial',
              isNetworkError: true,
            );
          }
          return _okJson({
            'contenido': <Object>[],
            'page': 0,
            'size': 10,
            'totalElementos': 0,
            'totalPaginas': 0,
          });
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_history_tab'));
      expect(find.text('Sin conexión con GPago'), findsOneWidget);

      await _tapVisible(tester, const Key('history_retry_button'));
      expect(find.byKey(const Key('history_empty_state')), findsOneWidget);
      expect(find.text('Sin operaciones'), findsOneWidget);
    },
  );

  test(
    'M5: Política HTTPS obligatoria, cabeceras centralizadas y redacción de logs/excepciones',
    () async {
      expect(
        GpagoApiClient.validateSecureBaseUri(
          'https://ambientar-proyecto.onrender.com/',
        ).toString(),
        'https://ambientar-proyecto.onrender.com',
      );
      expect(
        GpagoApiClient.validateSecureBaseUri(
          'http://localhost:8080',
        ).toString(),
        'http://localhost:8080',
      );
      expect(
        () => GpagoApiClient.validateSecureBaseUri('http://api.gpago.com'),
        throwsArgumentError,
      );
      expect(
        () => GpagoApiClient.validateSecureBaseUri(
          'https://usuario:secreto@api.gpago.com',
        ),
        throwsArgumentError,
      );

      late Map<String, String> capturedHeaders;
      final client = GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        plataforma: PlataformaCliente.web,
        transport: _FakeTransport((method, path, headers, body) async {
          capturedHeaders = headers;
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }),
      );

      await client.consultarPerfilAuth(accessToken: 'jwt-m5-check');
      expect(capturedHeaders['Accept'], 'application/json');
      expect(capturedHeaders['X-Client-Platform'], 'WEB');
      expect(capturedHeaders['X-Requested-With'], 'GPago-Client');
      expect(capturedHeaders['Cache-Control'], 'no-store');
      expect(capturedHeaders['Authorization'], 'Bearer jwt-m5-check');

      await expectLater(
        () => client.consultarPerfilAuth(accessToken: 'bad\r\ninjected'),
        throwsA(isA<GpagoApiException>()),
      );

      const rawSecret =
          'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig '
          'password=MiClave123! telefono=5512345678 '
          '{"codigoOtp":"654321","numeroCuenta":"12345678901234567890"}';
      final redacted = GpagoLogRedactor.redact(rawSecret);
      expect(redacted, isNot(contains('MiClave123!')));
      expect(redacted, isNot(contains('eyJhbGciOiJIUzI1NiJ9')));
      expect(redacted, isNot(contains('5512345678')));
      expect(redacted, isNot(contains('654321')));
      expect(redacted, isNot(contains('12345678901234567890')));

      const ex = GpagoApiException(
        statusCode: 401,
        codigo: 'NO_AUTENTICADO',
        mensaje: 'Rechazo con Bearer eyJhbGciOi.eyJzdWIi.sig y telefono=5599887766',
      );
      final exText = ex.toString();
      expect(exText, contains('NO_AUTENTICADO'));
      expect(exText, isNot(contains('eyJhbGciOi')));
      expect(exText, isNot(contains('5599887766')));
    },
  );

  testWidgets(
    'M5: Almacenamiento nativo por canal seguro y expulsión desde ruta protegida ante 401 o expiración',
    (WidgetTester tester) async {
      const channel = MethodChannel('mx.gpago.app/secure_session');
      final nativeVault = <String, String>{};
      final channelOps = <String>[];

      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
        channelOps.add(call.method);
        final args = (call.arguments as Map<Object?, Object?>)
            .cast<String, Object?>();
        final key = args['key']! as String;
        switch (call.method) {
          case 'write':
            nativeVault[key] = args['value']! as String;
            return null;
          case 'read':
            return nativeVault[key];
          case 'delete':
            nativeVault.remove(key);
            return null;
          default:
            return null;
        }
      });
      addTearDown(() {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, null);
      });

      var now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final secureStorage = PlatformSecureSessionStorage();
      await secureStorage.save(
        LoginTokensDto(
          accessToken: 'jwt-m5-nativo',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '14141414-1414-1414-1414-141414141414',
          plataforma: PlataformaCliente.android,
        ),
      );
      expect(channelOps, contains('write'));
      expect(nativeVault, isNotEmpty);

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([
            {
              'cuentaId': 45,
              'numeroCuenta': '12345678901234567890',
              'clienteId': 12,
              'saldo': 500.00,
              'estatus': 'ACTIVA',
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _okJson([
            {
              'id': 1,
              'idProducto': 219,
              'idServicio': 78,
              'servicio': 'Oui Movil',
              'producto': 'Recarga 40',
              'idCatTipoServicio': 13,
              'tipoFront': '1',
              'reglasCompra': {'habilitado': true, 'destino': 'TELEFONO', 'requiereReferencia': false, 'montoFijo': 40},
              'hasDigitoVerificador': false,
              'precio': 40.00,
              'showAyuda': false,
              'tipoReferencia': null,
              'legend': null,
              'activo': true,
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/cuentas/45/saldo') {
          return _okJson({
            'cuentaId': 45,
            'contabilizado': 500.00,
            'reservado': 0.00,
            'disponible': 500.00,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos/validar') {
          return _errJson(
            401,
            'NO_AUTENTICADO',
            'Tu sesión fue reemplazada desde Web.',
          );
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: secureStorage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_catalog_tab'));
      await _tapVisible(tester, const Key('product_detail_button_219'));
      await _tapVisible(tester, const Key('product_detail_action_button'));

      expect(find.text('Preparar pago'), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('purchase_phone_field')));
      await tester.enterText(
        find.byKey(const Key('purchase_phone_field')),
        '5512345678',
      );
      await _tapVisible(tester, const Key('purchase_validate_button'));

      // Debe expulsar de PurchaseFlowScreen, limpiar almacenamiento nativo y mostrar aviso de sesión expirada/revocada.
      expect(find.text('Preparar pago'), findsNothing);
      expect(find.text('Iniciar sesión'), findsOneWidget);
      expect(find.text('Sesión revocada o expirada'), findsOneWidget);
      expect(
        find.byKey(const Key('session_expired_notice_card')),
        findsOneWidget,
      );
      expect(channelOps, contains('delete'));
      expect(nativeVault, isEmpty);
      expect(await secureStorage.read(), isNull);

      await _tapVisible(tester, const Key('session_expired_ack_button'));
      expect(
        find.byKey(const Key('session_expired_notice_card')),
        findsNothing,
      );

      // Verifica expiración local antes de navegar por cambio de reloj.
      final validToken = LoginTokensDto(
        accessToken: 'jwt-ttl-local',
        tokenType: 'Bearer',
        expiresIn: 60,
        expiresAt: now.add(const Duration(seconds: 60)),
        sesionId: '15151515-1515-1515-1515-151515151515',
        plataforma: PlataformaCliente.android,
      );
      await secureStorage.save(validToken);
      await controller.restoreSession();
      expect(controller.stage, AuthStage.authenticated);

      now = now.add(const Duration(seconds: 120));
      final vigente = await controller.verificarVigenciaLocal();
      expect(vigente, isFalse);
      expect(controller.stage, AuthStage.login);
      expect(controller.hasSessionExpiredNotice, isTrue);
      expect(await secureStorage.read(), isNull);
    },
  );

  testWidgets(
    'M5: Reflujo 320px, escalado de texto 1.6x, tamaños táctiles >= 48dp y accesibilidad sin desbordamientos',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1.0;
      tester.platformDispatcher.textScaleFactorTestValue = 1.6;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
        tester.platformDispatcher.clearTextScaleFactorTestValue();
      });

      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final expiredStorage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-expirado-ui',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.subtract(const Duration(seconds: 10)),
          sesionId: '16161616-1616-1616-1616-161616161616',
          plataforma: PlataformaCliente.android,
        ),
      );

      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana María Guadalupe',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario.largo.ejemplo@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([
            {
              'cuentaId': 45,
              'numeroCuenta': '12345678901234567890',
              'clienteId': 12,
              'saldo': 1250.5,
              'estatus': 'ACTIVA',
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _okJson([
            {
              'id': 1,
              'idProducto': 219,
              'idServicio': 78,
              'servicio': 'Servicio Telefonía Nacional',
              'producto': 'Recarga Tiempo Aire 40 Pesos',
              'idCatTipoServicio': 13,
              'tipoFront': '1',
              'reglasCompra': {'habilitado': true, 'destino': 'TELEFONO', 'requiereReferencia': false, 'montoFijo': 40},
              'hasDigitoVerificador': false,
              'precio': 40.00,
              'showAyuda': true,
              'tipoReferencia': 't',
              'legend': 'Captura el número telefónico de diez dígitos sin espacios.',
              'activo': true,
            },
          ]);
        }
        if (method == 'GET' &&
            path == '/api/gestopago/pagos/historial?page=0&size=10') {
          return _okJson({
            'contenido': [
              {
                'id': 'aaaaaaaa-0001-4000-8000-000000000001',
                'cuentaId': 45,
                'idServicio': 78,
                'servicio': 'Servicio Telefonía Nacional',
                'idProducto': 219,
                'producto': 'Recarga Tiempo Aire 40 Pesos',
                'monto': 40.00,
                'estado': 'CAPTURED',
                'referenciaInternaUpc': '100000000000001',
                'folioProveedorIdTx': 'TX-ACCESS-001',
                'creadoEn': '2026-11-21T10:25:00',
                'capturadoEn': '2026-11-21T10:30:00',
              },
            ],
            'page': 0,
            'size': 10,
            'totalElementos': 1,
            'totalPaginas': 1,
          });
        }
        fail('Ruta inesperada: $method $path');
      });

      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: expiredStorage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      // Pantalla de Login + aviso de sesión expirada a 320px y escala 1.6x sin overflows.
      expect(tester.takeException(), isNull);
      expect(
        find.byKey(const Key('session_expired_notice_card')),
        findsOneWidget,
      );
      final submitSize = tester.getSize(
        find.byKey(const Key('login_submit_button')),
      );
      expect(submitSize.height, greaterThanOrEqualTo(GpagoTokens.minTouchTarget));
      expect(submitSize.width, greaterThanOrEqualTo(GpagoTokens.minTouchTarget));
      final ackSize = tester.getSize(
        find.byKey(const Key('session_expired_ack_button')),
      );
      expect(ackSize.height, greaterThanOrEqualTo(GpagoTokens.minTouchTarget));

      // Autenticamos manualmente en almacenamiento para verificar Perfil, Catálogo e Historial a 320px/1.6x.
      await expiredStorage.save(
        LoginTokensDto(
          accessToken: 'jwt-access-ok',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '17171717-1717-1717-1717-171717171717',
          plataforma: PlataformaCliente.android,
        ),
      );
      await controller.restoreSession();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);

      await _tapVisible(tester, const Key('nav_profile_tab'));
      expect(tester.takeException(), isNull);
      await _ensureMountedAndVisible(tester, find.byKey(const Key('logout_button')));
      final logoutSize = tester.getSize(find.byKey(const Key('logout_button')));
      expect(logoutSize.height, greaterThanOrEqualTo(GpagoTokens.minTouchTarget));

      await _tapVisible(tester, const Key('nav_home_tab'));
      expect(tester.takeException(), isNull);
      final payButton = find.byKey(const Key('home_pay_service_button'));
      await _ensureMountedAndVisible(tester, payButton);
      final payBtnSize = tester.getSize(payButton);
      expect(payBtnSize.height, greaterThanOrEqualTo(GpagoTokens.minTouchTarget));

      await _tapVisible(tester, const Key('nav_catalog_tab'));
      expect(tester.takeException(), isNull);
      final catalogDetailFinder = find.byKey(
        const Key('product_detail_button_219'),
      );
      await _ensureMountedAndVisible(tester, catalogDetailFinder);
      expect(tester.takeException(), isNull);
      final detailBtnSize = tester.getSize(catalogDetailFinder);
      expect(
        detailBtnSize.height,
        greaterThanOrEqualTo(GpagoTokens.minTouchTarget),
      );

      await _tapVisible(tester, const Key('nav_history_tab'));
      expect(tester.takeException(), isNull);
      final historyDetailFinder = find.byKey(
        const Key('history_detail_button_aaaaaaaa-0001-4000-8000-000000000001'),
      );
      await _ensureMountedAndVisible(tester, historyDetailFinder);
      expect(tester.takeException(), isNull);
      final historyBtnSize = tester.getSize(historyDetailFinder);
      expect(
        historyBtnSize.height,
        greaterThanOrEqualTo(GpagoTokens.minTouchTarget),
      );
    },
  );

  testWidgets(
    '403 ACCESO_DENEGADO no cierra la sesión (solo 401 la expulsa)',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-403',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '99999999-9999-9999-9999-999999999999',
          plataforma: PlataformaCliente.android,
        ),
      );
      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _errJson(
            403,
            'ACCESO_DENEGADO',
            'No tienes permiso para esta operación',
          );
        }
        fail('Ruta inesperada: $method $path');
      });
      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );

      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('nav_catalog_tab')));
      await tester.pumpAndSettle();

      expect(find.text('Catálogo no disponible'), findsOneWidget);
      expect(find.byKey(const Key('catalog_retry_button')), findsOneWidget);
      // La sesión sigue activa: no se volvió a la pantalla de login.
      expect(find.byKey(const Key('login_submit_button')), findsNothing);
      expect(find.byKey(const Key('nav_catalog_tab')), findsOneWidget);
      expect(controller.tokens, isNotNull);
    },
  );

  testWidgets('Login: errores por campo y foco en el primer campo inválido', (
    WidgetTester tester,
  ) async {
    final storage = InMemorySessionStorage(null);
    final transport = _FakeTransport((method, path, headers, body) async {
      fail('No debe haber llamadas con datos inválidos: $method $path');
    });
    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: storage,
      clock: () => DateTime.utc(2026, 11, 21, 16, 0, 0),
    );
    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const Key('login_correo_field')),
      'sin-arroba',
    );
    await _tapVisible(tester, const Key('login_submit_button'));
    await tester.pumpAndSettle();

    expect(find.text('Ingresa un correo electrónico válido'), findsOneWidget);
    expect(find.text('La contraseña es obligatoria'), findsOneWidget);
    expect(transport.calls, isEmpty);
    final correo = tester.widget<EditableText>(
      find.descendant(
        of: find.byKey(const Key('login_correo_field')),
        matching: find.byType(EditableText),
      ),
    );
    expect(correo.focusNode.hasFocus, isTrue);
  });

  testWidgets('Servidor lento: "Conectando con GPago", un solo login y reintento manual', (
    WidgetTester tester,
  ) async {
    final primera = Completer<RawHttpResponse>();
    final transport = _FakeTransport((method, path, headers, body) async {
      fail('No debe haber llamadas de login/OTP: $method $path');
    });
    var llamada = 0;
    transport.availability = () {
      llamada++;
      return llamada == 1
          ? primera.future
          : Future.value(const RawHttpResponse(statusCode: 200, body: '[]'));
    };
    final controller = AuthController(
      apiClient: GpagoApiClient(
        baseUrl: 'https://api.gpago.local',
        transport: transport,
      ),
      storage: InMemorySessionStorage(),
      clock: () => DateTime.utc(2026, 11, 21, 16, 0, 0),
    );
    await tester.pumpWidget(GPagoApp(controller: controller));
    await tester.pump();
    await tester.pump();
    await tester.pump();

    expect(
      find.text('Conectando con GPago. El primer acceso puede tardar un poco'),
      findsOneWidget,
    );
    final boton = tester.widget<ElevatedButton>(
      find.byKey(const Key('login_submit_button')),
    );
    expect(boton.onPressed, isNull);
    expect(transport.availabilityCalls, 1);

    primera.completeError(
      const GpagoApiException(
        statusCode: 0,
        codigo: 'TIEMPO_AGOTADO',
        mensaje: 'tardó',
        isNetworkError: true,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('login_connecting_banner')), findsNothing);
    expect(
      find.byKey(const Key('login_availability_retry_button')),
      findsOneWidget,
    );
    // No se afirma que el servidor esté "despertando".
    expect(find.textContaining('despert'), findsNothing);

    await _tapVisible(tester, const Key('login_availability_retry_button'));
    await tester.pumpAndSettle();
    expect(transport.availabilityCalls, 2);
    expect(
      find.byKey(const Key('login_availability_retry_button')),
      findsNothing,
    );
    final habilitado = tester.widget<ElevatedButton>(
      find.byKey(const Key('login_submit_button')),
    );
    expect(habilitado.onPressed, isNotNull);
    expect(transport.calls, isEmpty);
  });

  testWidgets(
    'Referencia rechazada por el servidor: error junto al campo y valor conservado',
    (WidgetTester tester) async {
      final now = DateTime.utc(2026, 11, 21, 16, 0, 0);
      final storage = InMemorySessionStorage(
        LoginTokensDto(
          accessToken: 'jwt-ref',
          tokenType: 'Bearer',
          expiresIn: 300,
          expiresAt: now.add(const Duration(seconds: 300)),
          sesionId: '12121212-1212-1212-1212-121212121212',
          plataforma: PlataformaCliente.android,
        ),
      );
      final transport = _FakeTransport((method, path, headers, body) async {
        if (method == 'GET' && path == '/auth/me') {
          return _okJson({
            'usuarioId': 7,
            'clienteId': 12,
            'correo': 'usuario@example.com',
            'activo': true,
            'rol': 'CLIENTE',
          });
        }
        if (method == 'GET' && path == '/clientes/me') {
          return _okJson({
            'cliente': {
              'clienteId': 12,
              'nombre': 'Ana',
              'apellidoPaterno': 'Pérez',
              'apellidoMaterno': 'López',
              'correo': 'usuario@example.com',
              'estatus': 'ACTIVO',
            },
          });
        }
        if (method == 'GET' && path == '/cuentas/me') {
          return _okJson([
            {
              'cuentaId': 45,
              'numeroCuenta': '12345678901234567890',
              'clienteId': 12,
              'saldo': 500.00,
              'estatus': 'ACTIVA',
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/productos') {
          return _okJson([
            {
              'id': 1,
              'idProducto': 300,
              'idServicio': 90,
              'servicio': 'Servicio con referencia',
              'producto': 'Pago 150',
              'idCatTipoServicio': 5,
              'tipoFront': '4',
              'reglasCompra': {'habilitado': true, 'destino': 'REFERENCIA', 'requiereReferencia': true, 'referenciaMinima': 1, 'referenciaMaxima': 100},
              'hasDigitoVerificador': false,
              'precio': 150.00,
              'showAyuda': false,
              'tipoReferencia': 'b',
              'legend': null,
              'activo': true,
            },
          ]);
        }
        if (method == 'GET' && path == '/api/gestopago/cuentas/45/saldo') {
          return _okJson({
            'cuentaId': 45,
            'contabilizado': 500.00,
            'reservado': 0.00,
            'disponible': 500.00,
          });
        }
        if (method == 'POST' && path == '/api/gestopago/pagos/validar') {
          return _errJson(422, 'REFERENCIA_INVALIDA', 'Referencia inválida');
        }
        fail('Ruta inesperada: $method $path');
      });
      final controller = AuthController(
        apiClient: GpagoApiClient(
          baseUrl: 'https://api.gpago.local',
          transport: transport,
        ),
        storage: storage,
        clock: () => now,
      );
      await tester.pumpWidget(GPagoApp(controller: controller));
      await tester.pumpAndSettle();

      await _tapVisible(tester, const Key('nav_catalog_tab'));
      await _tapVisible(tester, const Key('product_detail_button_300'));
      await _tapVisible(tester, const Key('product_detail_action_button'));
      await tester.ensureVisible(
        find.byKey(const Key('purchase_reference_field')),
      );
      await tester.enterText(
        find.byKey(const Key('purchase_reference_field')),
        'ABC12345',
      );
      await _tapVisible(tester, const Key('purchase_validate_button'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'El servidor no reconoció esta referencia. Revísala e inténtalo de nuevo.',
        ),
        findsWidgets,
      );
      // No avanzó a la revisión y el valor escrito se conservó.
      expect(find.byKey(const Key('purchase_confirm_submit_button')), findsNothing);
      final campo = tester.widget<TextFormField>(
        find.byKey(const Key('purchase_reference_field')),
      );
      expect(campo.controller?.text, 'ABC12345');
    },
  );
}
