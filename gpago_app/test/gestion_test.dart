import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/controllers/gestion_controller.dart';
import 'package:gpago_app/controllers/registro_controller.dart';
import 'package:gpago_app/models/registro_models.dart';
import 'package:gpago_app/models/auth_models.dart';
import 'package:gpago_app/models/gpago_error_info.dart';
import 'package:gpago_app/services/gpago_api_client.dart';
import 'package:gpago_app/screens/gestion_screens.dart';

class Transporte implements GpagoHttpTransport {
  Transporte(this.handler);
  final FutureOr<RawHttpResponse> Function(
    String,
    Uri,
    Map<String, String>,
    String?,
  )
  handler;
  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async => handler(method, uri, headers, body);
}

RawHttpResponse ok(Object datos) =>
    RawHttpResponse(statusCode: 200, body: jsonEncode({'datos': datos}));
GpagoApiClient cliente(Transporte t) =>
    GpagoApiClient(baseUrl: 'https://gpago.example.com', transport: t);

void main() {
  test(
    'Recuperación acepta HTTP 202 vacío sin interpretar un error de JSON',
    () async {
      final rutas = <String>[];
      final api = cliente(
        Transporte((method, uri, headers, body) {
          rutas.add('$method ${uri.path}');
          expect(headers.containsKey('Authorization'), false);
          return const RawHttpResponse(statusCode: 202, body: '');
        }),
      );
      await api.solicitarRestablecimiento('cliente@example.com');
      expect(rutas, ['POST /auth/restablecimiento/solicitar']);
    },
  );

  test(
    'Gestión bloquea doble envío y conserva paginación del servidor',
    () async {
      final respuesta = Completer<RawHttpResponse>();
      var llamadas = 0;
      final api = cliente(
        Transporte((method, uri, headers, body) {
          llamadas++;
          expect(headers['Authorization'], 'Bearer sesion');
          expect(jsonDecode(body!)['page'], 2);
          return respuesta.future;
        }),
      );
      final c = GestionController(
        api: api,
        readToken: () => 'sesion',
        onUnauthorized: () {},
      );
      final pendiente = c.buscar(pagina: 2);
      await c.buscar(pagina: 2);
      expect(llamadas, 1);
      respuesta.complete(
        ok({
          'contenido': [
            {'clienteId': 2, 'correo': 'correo@example.com'},
          ],
          'totalPaginas': 4,
        }),
      );
      await pendiente;
      expect(c.page, 2);
      expect(c.resultados.single['clienteId'], 2);
      c.dispose();
    },
  );

  test('403 conserva sesión y no revela detalles internos', () async {
    var expulsado = false;
    final api = cliente(
      Transporte(
        (_, _, _, _) => const RawHttpResponse(
          statusCode: 403,
          body: '{"codigo":"ACCESO_DENEGADO","mensaje":"sql secreto"}',
        ),
      ),
    );
    final c = GestionController(
      api: api,
      readToken: () => 'sesion',
      onUnauthorized: () => expulsado = true,
    );
    await c.buscar();
    expect(expulsado, false);
    expect(c.mensaje, 'No tienes permiso para esta acción.');
    c.dispose();
  });

  test('Formulario de edición reutiliza el expediente y bloquea identificadores de acceso', () {
    final c = RegistroController(
      apiClient: cliente(Transporte((_, _, _, _) => ok([]))),
      accessToken: 'token',
      edicion: {
        'cliente': {
          'clienteId': 3,
          'nombre': 'María',
          'correo': 'maria@example.com',
          'curp': 'CURP',
          'rfc': 'RFC',
          'version': 7,
        },
        'fechaNacimiento': '1990-01-01',
        'sexoId': 2,
        'telefonoMovil': '5512345678',
        'domicilio': {'codigoPostal': '37000', 'asentamientoId': 10},
        'informacionLaboral': {'empresa': 'Ejemplo'},
      },
    );
    expect(c.esEdicion, true);
    expect(clasificarErrorRegistro(const GpagoApiException(statusCode:409,codigo:'CONFLICTO_VERSION',mensaje:'interno'),edicion:true).titulo,'El expediente cambió');
    expect(c.valor(RegistroCampo.nombre), 'María');
    expect(c.valor(RegistroCampo.fechaNacimiento), '1990-01-01');
    expect(c.inmutable(RegistroCampo.correoElectronico), true);
    expect(c.inmutable(RegistroCampo.nombre), false);
    c.dispose();
  });

  testWidgets('Panel muestra permisos y nunca imprime una contraseña', (
    tester,
  ) async {
    final api = cliente(
      Transporte(
        (_, _, _, _) => ok({'usuarioId': 1, 'permisoGestionRoles': false}),
      ),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: GestionScreen(
            api: api,
            readToken: () => 'token',
            onUnauthorized: () {},
            onFondeo: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Gestión'), findsOneWidget);
    expect(find.text('Dar de alta un cliente'), findsOneWidget);
    expect(find.text('Guardar permisos'), findsNothing);
  });
}
