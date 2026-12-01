import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/controllers/registro_controller.dart';
import 'package:gpago_app/models/registro_models.dart';
import 'package:gpago_app/services/gpago_api_client.dart';
import 'package:gpago_app/validation/identificadores_sugeridos.dart';

class _Transporte implements GpagoHttpTransport {
  _Transporte({this.disponible = true});
  final bool disponible;
  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    if (uri.path == '/clientes/correo-disponible') {
      return RawHttpResponse(
        statusCode: 200,
        body: jsonEncode({
          'datos': {'disponible': disponible},
        }),
      );
    }
    return const RawHttpResponse(statusCode: 200, body: '[]');
  }
}

RegistroController controlador({bool disponible = true}) => RegistroController(
  apiClient: GpagoApiClient(
    baseUrl: 'https://gpago.example.com',
    transport: _Transporte(disponible: disponible),
  ),
);

void main() {
  test(
    'Identificadores sugeridos no inventan los últimos caracteres oficiales',
    () {
      final p = IdentificadoresSugeridos.sugerir(
        nombre: 'Ana',
        segundoNombre: '',
        paterno: 'López',
        materno: 'Pérez',
        fecha: '1990-01-01',
        sexo: '2',
        entidad: '11',
      );
      expect(p.rfc, 'LOPA900101');
      expect(p.curp, 'LOPA900101MGTPRN');
      expect(p.rfc.length, 10);
      expect(p.curp.length, 16);
    },
  );
  test('No borra identificadores completados al cambiar otros datos', () {
    final c = controlador();
    addTearDown(c.dispose);
    c.cambiar(RegistroCampo.nombre, 'Ana');
    c.cambiar(RegistroCampo.apellidoPaterno, 'López');
    c.cambiar(RegistroCampo.apellidoMaterno, 'Pérez');
    c.cambiar(RegistroCampo.fechaNacimiento, '1990-01-01');
    c.cambiar(RegistroCampo.sexoId, '2');
    c.cambiar(RegistroCampo.estadoNacimiento, '11');
    expect(c.valor(RegistroCampo.rfc), 'LOPA900101');
    c.cambiar(RegistroCampo.rfc, 'LOPA900101AB1');
    c.cambiar(RegistroCampo.curp, 'LOPA900101MGTPRN08');
    c.cambiar(RegistroCampo.apellidoPaterno, 'Sánchez');
    expect(c.valor(RegistroCampo.rfc), 'LOPA900101AB1');
    expect(c.valor(RegistroCampo.curp), 'LOPA900101MGTPRN08');
  });
  test('Validación en vivo solo afecta el campo editado', () {
    final c = controlador();
    addTearDown(c.dispose);
    c.cambiar(RegistroCampo.nombre, 'Ana1');
    expect(c.error(RegistroCampo.nombre), isNotNull);
    expect(c.error(RegistroCampo.apellidoPaterno), isNull);
    expect(c.error(RegistroCampo.password), isNull);
    c.cambiar(RegistroCampo.nombre, 'Ana');
    expect(c.error(RegistroCampo.nombre), isNull);
  });
  test('Correo registrado impide avanzar desde contacto', () async {
    final c = controlador(disponible: false);
    addTearDown(c.dispose);
    c.irAPaso(4);
    c.cambiar(RegistroCampo.correoElectronico, 'ocupado@example.com');
    expect(await c.avanzar(), RegistroCampo.correoElectronico);
    expect(c.paso, 4);
    expect(
      c.error(RegistroCampo.correoElectronico),
      contains('ya está registrado'),
    );
  });
  test('avanzar espera verificación de correo en vuelo antes de decidir', () async {
    final c = controlador(disponible: false);
    addTearDown(c.dispose);
    c.irAPaso(4);
    c.cambiar(RegistroCampo.correoElectronico, 'ocupado@example.com');
    c.salir(RegistroCampo.correoElectronico);
    expect(c.verificandoCorreo, isTrue);
    expect(await c.avanzar(), RegistroCampo.correoElectronico);
    expect(c.paso, 4);
    expect(
      c.error(RegistroCampo.correoElectronico),
      contains('ya está registrado'),
    );
  });
}
