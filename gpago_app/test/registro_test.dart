import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/controllers/auth_controller.dart';
import 'package:gpago_app/controllers/registro_controller.dart';
import 'package:gpago_app/models/auth_models.dart';
import 'package:gpago_app/models/gpago_error_info.dart';
import 'package:gpago_app/models/gpago_money.dart';
import 'package:gpago_app/models/registro_models.dart';
import 'package:gpago_app/screens/auth_screens.dart';
import 'package:gpago_app/screens/registro_screens.dart';
import 'package:gpago_app/services/gpago_api_client.dart';
import 'package:gpago_app/services/gpago_api_log.dart';
import 'package:gpago_app/services/session_storage.dart';
import 'package:gpago_app/theme/gpago_theme.dart';
import 'package:gpago_app/validation/registro_validators.dart';

// ── Transporte controlado ────────────────────────────────────────────────

typedef _Manejador =
    FutureOr<RawHttpResponse> Function(
      String method,
      String path,
      Map<String, dynamic>? body,
    );

class _Peticion {
  _Peticion(this.method, this.path, this.body);
  final String method;
  final String path;
  final Map<String, dynamic>? body;
}

class _Transporte implements GpagoHttpTransport {
  _Transporte(this.manejador);

  final _Manejador manejador;
  final List<_Peticion> peticiones = [];

  int cuantas(String method, String path) =>
      peticiones.where((p) => p.method == method && p.path == path).length;

  @override
  Future<RawHttpResponse> send({
    required String method,
    required Uri uri,
    required Map<String, String> headers,
    String? body,
  }) async {
    final decoded = body != null
        ? jsonDecode(body) as Map<String, dynamic>
        : null;
    peticiones.add(_Peticion(method, uri.path, decoded));
    return manejador(method, uri.path, decoded);
  }
}

RawHttpResponse _lista(Object datos) =>
    RawHttpResponse(statusCode: 200, body: jsonEncode(datos));

RawHttpResponse _error(
  int status,
  String codigo,
  String mensaje, {
  List<Map<String, String>> errores = const [],
}) => RawHttpResponse(
  statusCode: status,
  body: jsonEncode({
    'timestamp': '2026-11-28T10:00:00',
    'status': status,
    'codigo': codigo,
    'mensaje': mensaje,
    'path': '/clientes',
    'errores': errores,
  }),
);

RawHttpResponse _creado() => RawHttpResponse(
  statusCode: 201,
  body: jsonEncode({
    'timestamp': '2026-11-28T10:00:00',
    'status': 201,
    'codigo': 'EXITO',
    'mensaje': 'Registro creado correctamente',
    'path': '/clientes',
    'datos': {
      'clienteId': 7,
      'estatus': 'ACTIVO',
      'cuenta': {
        'numeroCuenta': '00000000000000000007',
        'saldo': 0,
        'estatus': 'ACTIVA',
      },
      'usuario': {'usuarioId': 9, 'correo': 'juan@example.com', 'activo': true},
    },
    'errores': <Object>[],
  }),
);

Map<String, dynamic> _asentamiento(int id, String cp, String colonia) => {
  'id': id,
  'codigoPostal': cp,
  'colonia': colonia,
  'tipo': 'Colonia',
  'municipioId': 1,
  'municipio': 'San Luis de la Paz',
  'estadoId': 11,
  'estado': 'Guanajuato',
};

/// Catálogos y códigos postales; `null` si la ruta no es de catálogo.
RawHttpResponse? _catalogos(String method, String path, Map<String, dynamic>? body) {
  switch ('$method $path') {
    case 'GET /catalogos/sexos':
      return _lista([
        {'id': 1, 'descripcion': 'Masculino'},
        {'id': 2, 'descripcion': 'Femenino'},
      ]);
    case 'GET /catalogos/nacionalidades':
      return _lista([
        {'id': 1, 'descripcion': 'Mexicana'},
      ]);
    case 'GET /catalogos/paises':
      return _lista([
        {'id': 1, 'descripcion': 'México'},
      ]);
    case 'GET /catalogos/estados-civiles':
      return _lista([
        {'id': 1, 'descripcion': 'Soltero(a)'},
      ]);
    case 'POST /catalogos/codigos-postales/consultar':
      final cp = body!['codigoPostal'] as String;
      if (cp == '37900') return _lista([_asentamiento(10, cp, 'Centro')]);
      if (cp == '37901') return _lista([_asentamiento(11, cp, 'Norte')]);
      return _lista(<Object>[]);
  }
  return null;
}

FutureOr<RawHttpResponse> _conCatalogos(
  String m,
  String p,
  Map<String, dynamic>? b,
  FutureOr<RawHttpResponse> Function() resto,
) {
  final cat = _catalogos(m, p, b);
  if (cat != null) return cat;
  return resto();
}

GpagoApiClient _cliente(_Transporte t) =>
    GpagoApiClient(baseUrl: 'https://api.gpago.local', transport: t);

_Transporte _transporteFeliz({RawHttpResponse Function()? alta}) =>
    _Transporte((m, p, b) => _catalogos(m, p, b) ?? (alta ?? _creado)());

final DateTime _hoy = DateTime(2026, 11, 28);

/// Llena todos los pasos con datos válidos (sin pasar por la interfaz).
Future<RegistroController> _controladorLleno(
  _Transporte t, {
  bool conOpcionales = false,
}) async {
  final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
  await c.cargarCatalogos();
  void s(RegistroCampo campo, String v) => c.cambiar(campo, v);
  s(RegistroCampo.nombre, '  José   Ángel ');
  s(RegistroCampo.apellidoPaterno, 'García');
  s(RegistroCampo.apellidoMaterno, 'López');
  s(RegistroCampo.fechaNacimiento, '1990-05-31');
  s(RegistroCampo.curp, 'goma900531hgtmrn08');
  s(RegistroCampo.rfc, 'goma900531ab1');
  s(RegistroCampo.sexoId, '1');
  s(RegistroCampo.nacionalidadId, '1');
  s(RegistroCampo.estadoCivilId, '1');
  s(RegistroCampo.correoElectronico, ' Juan@Example.COM ');
  s(RegistroCampo.telefonoMovil, '4151234567');
  s(RegistroCampo.paisId, '1');
  s(RegistroCampo.codigoPostal, '37900');
  for (var i = 0; i < 8; i++) {
    await Future<void>.value();
  }
  s(RegistroCampo.asentamientoId, '10');
  s(RegistroCampo.calle, 'Calle Hidalgo');
  s(RegistroCampo.numeroExterior, '12');
  s(RegistroCampo.ocupacion, 'Ingeniero');
  s(RegistroCampo.empresa, 'ACME');
  s(RegistroCampo.ingresoMensual, '12500.50');
  s(RegistroCampo.password, 'Clave#2026ñ');
  s(RegistroCampo.confirmacionPassword, 'Clave#2026ñ');
  if (conOpcionales) {
    s(RegistroCampo.segundoNombre, 'Luis');
    s(RegistroCampo.telefonoAlternativo, '4159876543');
    s(RegistroCampo.numeroInterior, '3B');
  }
  return c;
}

void main() {
  // ── Validadores ────────────────────────────────────────────────────────
  group('RegistroValidators', () {
    test('nombres: obligatorios, longitud y letras (con acentos)', () {
      expect(RegistroValidators.nombre(''), 'El nombre es obligatorio');
      expect(
        RegistroValidators.nombre('Al'),
        'El nombre debe tener entre 3 y 38 caracteres',
      );
      expect(
        RegistroValidators.nombre('Juan2'),
        'El nombre solo puede contener letras y espacios',
      );
      expect(RegistroValidators.nombre('José Ángel'), isNull);
      expect(RegistroValidators.nombre('  Ñandú   Peña '), isNull);
      expect(RegistroValidators.segundoNombre(''), isNull);
      expect(RegistroValidators.segundoNombre('Lu'), isNotNull);
      expect(RegistroValidators.apellidoPaterno('Li'), isNull);
      expect(RegistroValidators.apellidoMaterno('L'), isNotNull);
      expect(RegistroValidators.nombre('A' * 39), isNotNull);
    });

    test('fecha de nacimiento: real, pasada y mayor de 18 años', () {
      String? f(String v) => RegistroValidators.fechaNacimiento(v, hoy: _hoy);
      expect(f(''), 'La fecha de nacimiento es obligatoria');
      expect(f('1990-02-30'), isNotNull);
      expect(f('31/05/1990'), isNotNull);
      expect(f('2026-11-28'), 'La fecha de nacimiento debe ser una fecha pasada');
      expect(f('2027-01-01'), isNotNull);
      expect(f('2008-11-29'), 'Debes tener al menos 18 años');
      expect(f('2008-11-28'), isNull);
      expect(f('1990-05-31'), isNull);
      // 29 de febrero: cumple 18 el 28 de febrero en años no bisiestos.
      expect(
        RegistroValidators.fechaNacimiento('2008-02-29', hoy: DateTime(2026, 2, 28)),
        isNull,
      );
      expect(
        RegistroValidators.fechaNacimiento('2008-02-29', hoy: DateTime(2026, 2, 27)),
        isNotNull,
      );
    });

    test('CURP y RFC: formato, mayúsculas y fecha interna real', () {
      expect(RegistroValidators.curp(''), 'La CURP es obligatoria');
      expect(RegistroValidators.curp('goma900531hgtmrn08'), isNull);
      expect(RegistroValidators.curp('ABC'), 'La CURP no tiene un formato válido');
      expect(
        RegistroValidators.curp('GOMA901331HGTMRN08'),
        'La CURP contiene una fecha inválida',
      );
      expect(RegistroValidators.rfc('goma900531ab1'), isNull);
      expect(RegistroValidators.rfc('GOMA9005'), 'El RFC no tiene un formato válido');
      expect(
        RegistroValidators.rfc('GOMA901332AB1'),
        'El RFC contiene una fecha inválida',
      );
      expect(RegistroValidators.rfc('ÑAA900531AB1'), isNull);
    });

    test('correo y teléfonos', () {
      expect(RegistroValidators.correo(''), isNotNull);
      expect(RegistroValidators.correo('sin-arroba'), isNotNull);
      expect(RegistroValidators.correo('${'a' * 100}@x.com'), isNotNull);
      expect(RegistroValidators.correo(' Juan@Example.com '), isNull);
      expect(RegistroValidators.telefonoMovil(''), isNotNull);
      expect(RegistroValidators.telefonoMovil('415123456'), isNotNull);
      expect(RegistroValidators.telefonoMovil('41512345678'), isNotNull);
      expect(RegistroValidators.telefonoMovil('415 123 45'), isNotNull);
      expect(RegistroValidators.telefonoMovil('4151234567'), isNull);
      expect(RegistroValidators.telefonoAlternativo(''), isNull);
      expect(RegistroValidators.telefonoAlternativo('123'), isNotNull);
      expect(RegistroValidators.telefonoAlternativo('4159876543'), isNull);
    });

    test('código postal, domicilio y laboral', () {
      expect(RegistroValidators.codigoPostal('3790'), isNotNull);
      expect(RegistroValidators.codigoPostal('37900'), isNull);
      expect(RegistroValidators.codigoPostal('3790A'), isNotNull);
      expect(RegistroValidators.calle(''), 'La calle es obligatoria');
      expect(RegistroValidators.calle('c' * 101), isNotNull);
      expect(RegistroValidators.numeroExterior(''), 'El número exterior es obligatorio');
      expect(RegistroValidators.numeroExterior('1' * 21), isNotNull);
      expect(RegistroValidators.numeroInterior(''), isNull);
      expect(RegistroValidators.ocupacion(''), 'La ocupación es obligatoria');
      expect(RegistroValidators.empresa('e' * 101), isNotNull);
    });

    test('selección de catálogo exige una opción cargada', () {
      expect(RegistroValidators.seleccion('', [1, 2], etiqueta: 'sexo'), isNotNull);
      expect(RegistroValidators.seleccion('3', [1, 2], etiqueta: 'sexo'), isNotNull);
      expect(RegistroValidators.seleccion('2', [1, 2], etiqueta: 'sexo'), isNull);
    });

    test('ingreso mensual: decimal exacto, positivo, 13 enteros y 2 decimales', () {
      expect(RegistroValidators.ingresoMensual(''), isNotNull);
      expect(RegistroValidators.ingresoMensual('abc'), isNotNull);
      expect(RegistroValidators.ingresoMensual('10.123'), isNotNull);
      expect(RegistroValidators.ingresoMensual('1,500'), isNotNull);
      expect(RegistroValidators.ingresoMensual('12345678901234'), isNotNull);
      expect(
        RegistroValidators.ingresoMensual('0'),
        'El ingreso mensual debe ser mayor a cero',
      );
      expect(RegistroValidators.ingresoMensual('0.00'), isNotNull);
      expect(RegistroValidators.ingresoMensual('12500.5'), isNull);
      expect(RegistroValidators.ingresoMensual('1234567890123.45'), isNull);
      expect(RegistroValidators.parseIngreso('12500.5')!.centavos, 1250050);
    });

    test('contraseña: política real y límite de 72 bytes UTF-8', () {
      String? p(String v) => RegistroValidators.password(v);
      expect(p(''), 'La contraseña es obligatoria');
      expect(p('Aa1!'), contains('al menos 8'));
      expect(p('abcdefg1!'), contains('mayúscula'));
      expect(p('ABCDEFG1!'), contains('minúscula'));
      expect(p('Abcdefgh!'), contains('número'));
      expect(p('Abcdefg12'), contains('carácter especial'));
      expect(p('Abcd 1234!'), contains('espacios'));
      expect(p(' Abcd1234!'), contains('espacios'), reason: 'no se recorta');
      expect(p('Abcd1234!\n'), contains('espacios'));
      expect(p('Clave#2026ñ'), isNull);
      // 4 bytes + 34 × 2 bytes (ñ) = 72 bytes: válida; con 35 son 74.
      expect(p('Aa1!${'ñ' * 34}'), isNull);
      expect(p('Aa1!${'ñ' * 35}'), contains('72 bytes'));
      // 72 caracteres ASCII caben; 73 no.
      expect(p('Aa1!${'x' * 68}'), isNull);
      expect(p('Aa1!${'x' * 69}'), contains('72 bytes'));
    });

    test('confirmación: debe coincidir sin alterar ninguna contraseña', () {
      expect(RegistroValidators.confirmacionPassword('Clave#2026', ''), 'Confirma tu contraseña');
      expect(
        RegistroValidators.confirmacionPassword('Clave#2026', 'Clave#2027'),
        'Las contraseñas no coinciden',
      );
      expect(
        RegistroValidators.confirmacionPassword('Clave#2026', 'Clave#2026 '),
        'Las contraseñas no coinciden',
      );
      expect(RegistroValidators.confirmacionPassword('Clave#2026', 'Clave#2026'), isNull);
    });
  });

  // ── DTO y serialización ────────────────────────────────────────────────
  group('RegistroClienteRequestDto', () {
    test('serializa explícitamente, omite opcionales vacíos y no incluye confirmación', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      expect(await c.enviar(), isNull);
      final cuerpo = t.peticiones.last.body!;
      expect(cuerpo.containsKey('confirmacionPassword'), isFalse);
      expect(cuerpo.containsKey('segundoNombre'), isFalse);
      expect(cuerpo.containsKey('telefonoAlternativo'), isFalse);
      expect((cuerpo['domicilio'] as Map).containsKey('numeroInterior'), isFalse);
      expect(cuerpo['nombre'], 'José Ángel');
      expect(cuerpo['curp'], 'GOMA900531HGTMRN08');
      expect(cuerpo['rfc'], 'GOMA900531AB1');
      expect(cuerpo['correoElectronico'], 'juan@example.com');
      expect(cuerpo['fechaNacimiento'], '1990-05-31');
      expect(cuerpo['sexoId'], 1);
      expect(cuerpo['password'], 'Clave#2026ñ');
      expect(cuerpo['domicilio'], {
        'calle': 'Calle Hidalgo',
        'numeroExterior': '12',
        'asentamientoId': 10,
        'codigoPostal': '37900',
        'paisId': 1,
      });
      expect(cuerpo['informacionLaboral'], {
        'ocupacion': 'Ingeniero',
        'empresa': 'ACME',
        'ingresoMensual': 12500.5,
      });
    });

    test('incluye opcionales cuando se capturan', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t, conOpcionales: true);
      await c.enviar();
      final cuerpo = t.peticiones.last.body!;
      expect(cuerpo['segundoNombre'], 'Luis');
      expect(cuerpo['telefonoAlternativo'], '4159876543');
      expect((cuerpo['domicilio'] as Map)['numeroInterior'], '3B');
    });

    test('el importe se escribe con los mismos dígitos, sin ruido decimal', () {
      const casos = {
        '12500.50': '12500.5',
        '0.01': '0.01',
        '999.9': '999.9',
        '1234567890123.45': '1234567890123.45',
        '7': '7.0',
      };
      for (final e in casos.entries) {
        final dto = LaboralRegistroDto(
          ocupacion: 'x',
          empresa: 'y',
          ingresoMensual: RegistroValidators.parseIngreso(e.key)!,
        );
        expect(jsonEncode(dto.toJson()), contains('"ingresoMensual":${e.value}}'));
      }
    });

    test('toString no revela datos personales ni la contraseña', () {
      expect(
        const RegistroClienteRequestDto(
          nombre: 'Juan',
          apellidoPaterno: 'a',
          apellidoMaterno: 'b',
          fechaNacimiento: '1990-01-01',
          curp: 'CURP',
          rfc: 'RFC',
          sexoId: 1,
          nacionalidadId: 1,
          estadoCivilId: 1,
          correoElectronico: 'secreto@x.com',
          telefonoMovil: '4151234567',
          domicilio: DomicilioRegistroDto(
            calle: 'c',
            numeroExterior: '1',
            asentamientoId: 1,
            codigoPostal: '37900',
            paisId: 1,
          ),
          informacionLaboral: LaboralRegistroDto(
            ocupacion: 'o',
            empresa: 'e',
            ingresoMensual: GpagoMoney.centavos(100),
          ),
          password: 'Secreta#123',
        ).toString(),
        isNot(anyOf(contains('secreto'), contains('Secreta'), contains('Juan'))),
      );
    });
  });

  // ── Controlador ────────────────────────────────────────────────────────
  group('RegistroController', () {
    test('registro exitoso: 201, confirmación y contraseñas descartadas', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      expect(await c.enviar(), isNull);
      expect(c.exitoso, isTrue);
      expect(c.resultado!.correo, 'juan@example.com');
      expect(c.valor(RegistroCampo.password), isEmpty);
      expect(c.valor(RegistroCampo.confirmacionPassword), isEmpty);
      expect(c.errorGeneral, isNull);
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('un 200 en lugar de 201 no se toma como alta confirmada', () async {
      final t = _Transporte(
        (m, p, b) => _conCatalogos(
          m,
          p,
          b,
          () => const RawHttpResponse(statusCode: 200, body: '{"datos":{}}'),
        ),
      );
      final c = await _controladorLleno(t);
      await c.enviar();
      expect(c.exitoso, isFalse);
      expect(c.errorGeneral, isNotNull);
    });

    test('campos obligatorios: el primer inválido se devuelve y no avanza', () async {
      final t = _transporteFeliz();
      final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
      await c.cargarCatalogos();
      final primero = c.siguiente();
      expect(primero, RegistroCampo.nombre);
      expect(c.paso, 0);
      expect(c.error(RegistroCampo.nombre), 'El nombre es obligatorio');
      expect(c.error(RegistroCampo.apellidoPaterno), isNotNull);
      expect(c.error(RegistroCampo.curp), isNotNull);
      expect(c.error(RegistroCampo.segundoNombre), isNull);
      expect(t.cuantas('POST', '/clientes'), 0);
    });

    test('al salir de un campo se valida y al editarlo se limpia el error', () async {
      final c = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      c.cambiar(RegistroCampo.curp, 'XYZ');
      expect(c.error(RegistroCampo.curp), isNull);
      c.salir(RegistroCampo.curp);
      expect(c.error(RegistroCampo.curp), isNotNull);
      c.cambiar(RegistroCampo.curp, 'GOMA900531HGTMRN08');
      expect(c.error(RegistroCampo.curp), isNull);
      c.salir(RegistroCampo.segundoNombre);
      expect(c.error(RegistroCampo.segundoNombre), isNull);
    });

    test('contraseñas distintas bloquean el envío con mensaje en la confirmación', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      c.cambiar(RegistroCampo.confirmacionPassword, 'Otra#Clave2026');
      final campo = await c.enviar();
      expect(campo, RegistroCampo.confirmacionPassword);
      expect(c.error(RegistroCampo.confirmacionPassword), 'Las contraseñas no coinciden');
      expect(t.cuantas('POST', '/clientes'), 0);
    });

    test('límite de 72 bytes UTF-8 bloquea el envío', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      final larga = 'Aa1!${'ñ' * 35}';
      c.cambiar(RegistroCampo.password, larga);
      c.cambiar(RegistroCampo.confirmacionPassword, larga);
      expect(await c.enviar(), RegistroCampo.password);
      expect(c.error(RegistroCampo.password), contains('72 bytes'));
      expect(t.cuantas('POST', '/clientes'), 0);
    });

    test('formatos inválidos locales llevan al paso del campo', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      c.cambiar(RegistroCampo.telefonoMovil, '123');
      expect(await c.enviar(), RegistroCampo.telefonoMovil);
      expect(c.paso, 1);
      c.cambiar(RegistroCampo.telefonoMovil, '4151234567');
      c.cambiar(RegistroCampo.ingresoMensual, '0');
      expect(await c.enviar(), RegistroCampo.ingresoMensual);
      expect(c.paso, 2);
    });

    test('errores de campo del servidor se asignan y no cierran sesión', () async {
      final t = _Transporte(
        (m, p, b) =>
            _catalogos(m, p, b) ??
            _error(
              400,
              'VALIDACION',
              'Revisa los campos de la petición',
              errores: [
                {'campo': 'curp', 'mensaje': 'La CURP no tiene un formato válido'},
                {
                  'campo': 'domicilio.asentamientoId',
                  'mensaje': 'Selecciona un asentamiento del catálogo postal',
                },
                {'campo': 'desconocido', 'mensaje': 'otro'},
              ],
            ),
      );
      final c = await _controladorLleno(t);
      c.irAPaso(2);
      final campo = await c.enviar();
      expect(campo, RegistroCampo.curp);
      expect(c.paso, 0);
      expect(c.error(RegistroCampo.curp), 'La CURP no tiene un formato válido');
      expect(
        c.error(RegistroCampo.asentamientoId),
        'Selecciona un asentamiento del catálogo postal',
      );
      expect(c.errorGeneral!.kind, GpagoErrorKind.validacion);
      expect(c.errorGeneral!.cierraSesion, isFalse);
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('duplicado 409 marca el campo y no se reintenta', () async {
      final t = _Transporte(
        (m, p, b) =>
            _catalogos(m, p, b) ??
            _error(
              409,
              'DATO_DUPLICADO',
              'Ya existe un cliente con este dato',
              errores: [
                {
                  'campo': 'correoElectronico',
                  'mensaje': 'Ya existe un cliente con este dato',
                },
              ],
            ),
      );
      final c = await _controladorLleno(t);
      expect(await c.enviar(), RegistroCampo.correoElectronico);
      expect(c.errorGeneral!.kind, GpagoErrorKind.datoDuplicado);
      expect(c.error(RegistroCampo.correoElectronico), isNotNull);
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('401, 403, 429 y 503 se traducen sin cerrar sesión', () async {
      final casos = <int, GpagoErrorKind>{
        401: GpagoErrorKind.desconocido,
        403: GpagoErrorKind.desconocido,
        429: GpagoErrorKind.limiteSolicitudes,
        503: GpagoErrorKind.registroNoConfirmado,
      };
      for (final e in casos.entries) {
        final t = _Transporte(
          (m, p, b) =>
              _catalogos(m, p, b) ?? _error(e.key, 'NO_AUTENTICADO', 'interno'),
        );
        final c = await _controladorLleno(t);
        await c.enviar();
        expect(c.errorGeneral!.kind, e.value, reason: 'HTTP ${e.key}');
        expect(c.errorGeneral!.cierraSesion, isFalse, reason: 'HTTP ${e.key}');
        expect(c.errorGeneral!.mensaje, isNot(contains('interno')));
        expect(t.cuantas('POST', '/clientes'), 1);
      }
    });

    test('respuesta ilegible: no se muestra detalle técnico', () async {
      final t = _Transporte(
        (m, p, b) => _conCatalogos(
          m,
          p,
          b,
          () => const RawHttpResponse(statusCode: 500, body: '<html>Traceback</html>'),
        ),
      );
      final c = await _controladorLleno(t);
      await c.enviar();
      expect(c.exitoso, isFalse);
      expect(c.errorGeneral!.mensaje, isNot(contains('Traceback')));
      expect(c.errorGeneral!.mensaje, isNot(contains('html')));
    });

    test('timeout: resultado no confirmado y sin reenvío automático', () async {
      final t = _Transporte((m, p, b) {
        final cat = _catalogos(m, p, b);
        if (cat != null) return cat;
        throw const GpagoApiException(
          statusCode: 0,
          codigo: 'TIEMPO_AGOTADO',
          mensaje: 'tardó',
          isNetworkError: true,
        );
      });
      final c = await _controladorLleno(t);
      await c.enviar();
      expect(c.errorGeneral!.kind, GpagoErrorKind.registroNoConfirmado);
      expect(c.errorGeneral!.resultadoIncierto, isTrue);
      expect(c.exitoso, isFalse);
      // Los datos se conservan para decidir con calma.
      expect(c.valor(RegistroCampo.nombre), isNotEmpty);
      await Future<void>.delayed(const Duration(milliseconds: 50));
      await pumpEventQueue();
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('desconexión también deja el resultado sin confirmar', () async {
      final t = _Transporte((m, p, b) {
        final cat = _catalogos(m, p, b);
        if (cat != null) return cat;
        throw const GpagoApiException(
          statusCode: 0,
          codigo: 'ERROR_COMUNICACION',
          mensaje: 'sin red',
          isNetworkError: true,
        );
      });
      final c = await _controladorLleno(t);
      await c.enviar();
      expect(c.errorGeneral!.kind, GpagoErrorKind.registroNoConfirmado);
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('doble pulsación: una sola solicitud en vuelo', () async {
      final espera = Completer<RawHttpResponse>();
      final t = _Transporte(
        (m, p, b) => _conCatalogos(m, p, b, () => espera.future),
      );
      final c = await _controladorLleno(t);
      final primero = c.enviar();
      final segundo = c.enviar();
      final tercero = c.enviar();
      expect(c.enviando, isTrue);
      expect(await segundo, isNull);
      expect(await tercero, isNull);
      expect(t.cuantas('POST', '/clientes'), 1);
      espera.complete(_creado());
      expect(await primero, isNull);
      expect(c.exitoso, isTrue);
      expect(await c.enviar(), isNull);
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    test('datos se conservan al avanzar y retroceder', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      c.irAPaso(0);
      expect(c.siguiente(), isNull);
      expect(c.paso, 1);
      expect(c.siguiente(), isNull);
      expect(c.paso, 2);
      c.anterior();
      c.anterior();
      expect(c.paso, 0);
      expect(c.valor(RegistroCampo.curp), 'goma900531hgtmrn08');
      expect(c.valor(RegistroCampo.codigoPostal), '37900');
      expect(c.valor(RegistroCampo.asentamientoId), '10');
      expect(c.hayCambios, isTrue);
    });

    test('hayCambios solo con datos capturados', () {
      final c = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      expect(c.hayCambios, isFalse);
      c.cambiar(RegistroCampo.nombre, 'Ana');
      expect(c.hayCambios, isTrue);
      c.cambiar(RegistroCampo.nombre, '');
      expect(c.hayCambios, isFalse);
    });

    test('cambio de código postal limpia el asentamiento y consulta el nuevo', () async {
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      expect(c.asentamientoElegido!.colonia, 'Centro');
      c.cambiar(RegistroCampo.codigoPostal, '37901');
      expect(c.valor(RegistroCampo.asentamientoId), isEmpty);
      expect(c.asentamientoElegido, isNull);
      await pumpEventQueue();
      expect(c.asentamientos.items.single.colonia, 'Norte');
      c.cambiar(RegistroCampo.codigoPostal, '3790');
      expect(c.asentamientos.items, isEmpty);
      expect(c.asentamientos.cargando, isFalse);
    });

    test('una respuesta atrasada no reemplaza los resultados del código más reciente', () async {
      final lenta = Completer<RawHttpResponse>();
      final t = _Transporte((m, p, b) {
        if (m == 'POST' &&
            p == '/catalogos/codigos-postales/consultar' &&
            b!['codigoPostal'] == '37900') {
          return lenta.future;
        }
        return _catalogos(m, p, b)!;
      });
      final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
      c.cambiar(RegistroCampo.codigoPostal, '37900'); // en vuelo
      c.cambiar(RegistroCampo.codigoPostal, '37901'); // más reciente
      await pumpEventQueue();
      expect(c.asentamientos.codigoPostal, '37901');
      expect(c.asentamientos.items.single.colonia, 'Norte');
      lenta.complete(_lista([_asentamiento(10, '37900', 'Centro')]));
      await pumpEventQueue();
      expect(c.asentamientos.codigoPostal, '37901');
      expect(c.asentamientos.items.single.colonia, 'Norte');
      expect(c.asentamientos.cargando, isFalse);
    });

    test('un error atrasado tampoco pisa el código vigente', () async {
      final lenta = Completer<RawHttpResponse>();
      final t = _Transporte((m, p, b) {
        if (m == 'POST' &&
            p == '/catalogos/codigos-postales/consultar' &&
            b!['codigoPostal'] == '37900') {
          return lenta.future;
        }
        return _catalogos(m, p, b)!;
      });
      final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
      c.cambiar(RegistroCampo.codigoPostal, '37900');
      c.cambiar(RegistroCampo.codigoPostal, '37901');
      await pumpEventQueue();
      lenta.complete(_error(503, 'X', 'caído'));
      await pumpEventQueue();
      expect(c.asentamientos.error, isNull);
      expect(c.asentamientos.items.single.colonia, 'Norte');
    });

    test('código postal sin resultados muestra el error junto al campo', () async {
      final c = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      c.cambiar(RegistroCampo.codigoPostal, '00000');
      await pumpEventQueue();
      expect(c.error(RegistroCampo.codigoPostal), contains('No encontramos'));
      expect(c.asentamientos.items, isEmpty);
    });

    test('falla de un catálogo se reintenta de forma manual', () async {
      var falla = true;
      final t = _Transporte((m, p, b) {
        if (p == '/catalogos/sexos' && falla) return _error(503, 'X', 'caído');
        return _catalogos(m, p, b)!;
      });
      final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
      await c.cargarCatalogos();
      expect(c.catalogo(CatalogoRegistro.sexos).error, isNotNull);
      expect(c.catalogo(CatalogoRegistro.paises).cargado, isTrue);
      expect(t.cuantas('GET', '/catalogos/sexos'), 1);
      falla = false;
      await c.reintentarCatalogo(CatalogoRegistro.sexos);
      expect(c.catalogo(CatalogoRegistro.sexos).items, hasLength(2));
      expect(c.catalogo(CatalogoRegistro.sexos).error, isNull);
    });

    test('catálogo con forma inesperada produce error controlado', () async {
      final t = _Transporte(
        (m, p, b) => p == '/catalogos/sexos'
            ? _lista([
                {'id': 'x'},
              ])
            : _catalogos(m, p, b)!,
      );
      final c = RegistroController(apiClient: _cliente(t), ahora: () => _hoy);
      await c.cargarCatalogos();
      expect(c.catalogo(CatalogoRegistro.sexos).error, isNotNull);
    });

    test('el registro no guarda cuerpos ni datos personales en el registro de llamadas', () async {
      final registros = <GpagoApiCallRecord>[];
      final previo = GpagoApiLog.sink;
      GpagoApiLog.sink = registros.add;
      addTearDown(() => GpagoApiLog.sink = previo);
      final t = _transporteFeliz();
      final c = await _controladorLleno(t);
      await c.enviar();
      final texto = registros.map((r) => r.toString()).join('\n');
      expect(texto, contains('POST /clientes'));
      for (final secreto in ['juan@example', 'Clave#', 'GOMA9005', '4151234567', 'Hidalgo']) {
        expect(texto, isNot(contains(secreto)));
      }
    });

    test('clasificarErrorRegistro nunca marca cierre de sesión', () {
      for (final status in [0, 400, 401, 403, 404, 409, 422, 429, 500, 502, 503]) {
        final info = clasificarErrorRegistro(
          GpagoApiException(
            statusCode: status,
            codigo: status == 401 ? 'NO_AUTENTICADO' : 'X',
            mensaje: 'm',
            isNetworkError: status == 0,
          ),
        );
        expect(info.cierraSesion, isFalse, reason: 'HTTP $status');
      }
    });
  });

  // ── Pantallas ──────────────────────────────────────────────────────────
  group('Interfaz de registro', () {
    Future<void> prepararPantalla(
      WidgetTester tester, {
      Size tamano = const Size(800, 3000),
      double escalaTexto = 1.0,
    }) async {
      tester.view.devicePixelRatio = 1.0;
      tester.view.physicalSize = tamano;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      tester.platformDispatcher.textScaleFactorTestValue = escalaTexto;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    }

    Future<void> abrirRegistro(
      WidgetTester tester,
      RegistroController ctrl, {
      double escalaTexto = 1.0,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: GpagoTokens.lightTheme(),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: TextScaler.linear(escalaTexto),
            ),
            child: child!,
          ),
          home: const Scaffold(),
        ),
      );
      tester
          .state<NavigatorState>(find.byType(Navigator))
          .push(
            MaterialPageRoute<RegistroExitoso>(
              builder: (_) => RegistroScreen(controller: ctrl),
            ),
          );
      await tester.pumpAndSettle();
    }

    Finder campo(String clave) => find.descendant(
      of: find.byKey(Key(clave)),
      matching: find.byType(TextField),
    );

    testWidgets('campos vacíos: errores junto al campo y foco en el primero', (tester) async {
      await prepararPantalla(tester);
      final ctrl = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl);

      expect(find.text('Paso 1 de 3'), findsOneWidget);
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();

      expect(find.text('El nombre es obligatorio'), findsOneWidget);
      expect(find.text('La CURP es obligatoria'), findsOneWidget);
      expect(find.text('Paso 1 de 3'), findsOneWidget);
      final nombre = tester.widget<TextField>(campo('registro_nombre_field'));
      expect(nombre.focusNode!.hasFocus, isTrue);
    });

    testWidgets('al salir del campo se muestra el error específico', (tester) async {
      await prepararPantalla(tester);
      final ctrl = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      addTearDown(ctrl.dispose);
      ctrl.irAPaso(1);
      await abrirRegistro(tester, ctrl);

      await tester.enterText(campo('registro_telefonoMovil_field'), '123');
      await tester.pump();
      expect(
        find.text('El teléfono móvil debe contener exactamente 10 dígitos'),
        findsNothing,
      );
      await tester.tap(campo('registro_correoElectronico_field'));
      await tester.pumpAndSettle();
      expect(
        find.text('El teléfono móvil debe contener exactamente 10 dígitos'),
        findsOneWidget,
      );
    });

    testWidgets('flujo completo con datos conservados y envío exitoso', (tester) async {
      await prepararPantalla(tester);
      final t = _transporteFeliz();
      final ctrl = await _controladorLleno(t);
      ctrl.irAPaso(0);
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl);

      // Los valores del controlador aparecen en los campos.
      expect(
        tester.widget<TextField>(campo('registro_curp_field')).controller!.text,
        'goma900531hgtmrn08',
      );
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 2 de 3'), findsOneWidget);
      expect(find.text('Anterior'), findsOneWidget);
      expect(find.text('Colonia o asentamiento'), findsWidgets);
      await tester.tap(find.byKey(const Key('registro_back_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsOneWidget);
      expect(
        tester.widget<TextField>(campo('registro_curp_field')).controller!.text,
        'goma900531hgtmrn08',
      );
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();

      expect(find.text('Paso 3 de 3'), findsOneWidget);
      expect(find.text('Revisa tus datos'), findsOneWidget);
      expect(find.text('José Ángel García López'), findsOneWidget);
      expect(find.textContaining('12,500.50'), findsOneWidget);
      // La contraseña nunca se muestra en la revisión.
      expect(
        find.byWidgetPredicate(
          (w) => w is Text && (w.data ?? '').contains('Clave#2026'),
        ),
        findsNothing,
      );
    });

    testWidgets('doble toque en Crear cuenta envía una sola solicitud', (tester) async {
      await prepararPantalla(tester);
      final espera = Completer<RawHttpResponse>();
      final t = _Transporte((m, p, b) => _conCatalogos(m, p, b, () => espera.future));
      final ctrl = await _controladorLleno(t);
      ctrl.irAPaso(2);
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl);

      final boton = find.byKey(const Key('registro_submit_button'));
      await tester.tap(boton);
      await tester.pump();
      await tester.tap(boton, warnIfMissed: false);
      await tester.pump();
      expect(find.text('Creando cuenta…'), findsOneWidget);
      expect(t.cuantas('POST', '/clientes'), 1);
      espera.complete(_creado());
      await tester.pumpAndSettle();
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    testWidgets('timeout muestra resultado no confirmado y no reenvía', (tester) async {
      await prepararPantalla(tester);
      final t = _Transporte((m, p, b) {
        final cat = _catalogos(m, p, b);
        if (cat != null) return cat;
        throw const GpagoApiException(
          statusCode: 0,
          codigo: 'TIEMPO_AGOTADO',
          mensaje: 'tardó',
          isNetworkError: true,
        );
      });
      final ctrl = await _controladorLleno(t);
      ctrl.irAPaso(2);
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl);

      await tester.tap(find.byKey(const Key('registro_submit_button')));
      await tester.pumpAndSettle();
      expect(find.text('No pudimos confirmar el resultado'), findsOneWidget);
      expect(find.byKey(const Key('registro_go_login_button')), findsOneWidget);
      await tester.pump(const Duration(seconds: 5));
      expect(t.cuantas('POST', '/clientes'), 1);
    });

    testWidgets('error de campo del servidor lleva al campo y muestra su mensaje', (tester) async {
      await prepararPantalla(tester);
      final t = _Transporte(
        (m, p, b) =>
            _catalogos(m, p, b) ??
            _error(
              409,
              'DATO_DUPLICADO',
              'Ya existe un cliente con este dato',
              errores: [
                {'campo': 'rfc', 'mensaje': 'Ya existe un cliente con este dato'},
              ],
            ),
      );
      final ctrl = await _controladorLleno(t);
      ctrl.irAPaso(2);
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl);

      await tester.tap(find.byKey(const Key('registro_submit_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsOneWidget);
      expect(find.text('Ya existe un cliente con este dato'), findsOneWidget);
      expect(
        tester.widget<TextField>(campo('registro_rfc_field')).focusNode!.hasFocus,
        isTrue,
      );
    });

    testWidgets('salir con cambios pide confirmación y permite seguir editando', (tester) async {
      await prepararPantalla(tester);
      final ctrl = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      addTearDown(ctrl.dispose);
      await tester.pumpWidget(
        MaterialApp(
          theme: GpagoTokens.lightTheme(),
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => RegistroScreen(controller: ctrl),
                    ),
                  ),
                  child: const Text('abrir'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('abrir'));
      await tester.pumpAndSettle();

      // Sin cambios: cierra directamente.
      await tester.tap(find.byKey(const Key('registro_close_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsNothing);

      await tester.tap(find.text('abrir'));
      await tester.pumpAndSettle();
      await tester.enterText(campo('registro_nombre_field'), 'Ana');
      await tester.tap(find.byKey(const Key('registro_close_button')));
      await tester.pumpAndSettle();
      expect(find.text('¿Salir del registro?'), findsOneWidget);
      await tester.tap(find.byKey(const Key('registro_seguir_editando_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsOneWidget);
      expect(
        tester.widget<TextField>(campo('registro_nombre_field')).controller!.text,
        'Ana',
      );

      await tester.tap(find.byKey(const Key('registro_cancel_button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('registro_descartar_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsNothing);
    });

    testWidgets('reflujo a 320 px con texto al 160 % en los tres pasos', (tester) async {
      await prepararPantalla(tester, tamano: const Size(320, 640), escalaTexto: 1.6);
      final t = _transporteFeliz();
      final ctrl = await _controladorLleno(t);
      ctrl.irAPaso(0);
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl, escalaTexto: 1.6);

      for (var paso = 0; paso < 3; paso++) {
        expect(find.text('Paso ${paso + 1} de 3'), findsOneWidget);
        expect(tester.takeException(), isNull, reason: 'paso ${paso + 1}');
        // Los botones se alcanzan desplazando.
        final boton = find.byKey(
          Key(paso == 2 ? 'registro_submit_button' : 'registro_next_button'),
        );
        await tester.ensureVisible(boton);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        final tamano = tester.getSize(boton);
        expect(tamano.height, greaterThanOrEqualTo(48));
        if (paso < 2) {
          await tester.tap(boton);
          await tester.pumpAndSettle();
        }
      }
    });

    testWidgets('selectores sin superposición entre etiqueta, hint y valor con texto ampliado', (tester) async {
      await prepararPantalla(tester, tamano: const Size(320, 800), escalaTexto: 1.6);
      final ctrl = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      addTearDown(ctrl.dispose);
      await abrirRegistro(tester, ctrl, escalaTexto: 1.6);

      final sexoField = find.byKey(const Key('registro_sexoId_field'));
      await tester.ensureVisible(sexoField);
      await tester.pumpAndSettle();

      final labelFinder = find.descendant(
        of: sexoField,
        matching: find.text('Sexo'),
      );
      final hintFinder = find.descendant(
        of: sexoField,
        matching: find.text('Selecciona una opción'),
      );
      expect(labelFinder, findsOneWidget);
      expect(hintFinder, findsOneWidget);
      final labelRect = tester.getRect(labelFinder);
      final hintRect = tester.getRect(hintFinder);
      expect(labelRect.bottom, lessThanOrEqualTo(hintRect.top));

      await tester.tap(
        find.descendant(
          of: sexoField,
          matching: find.byWidgetPredicate((w) => w is DropdownButton),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Masculino').last);
      await tester.pumpAndSettle();

      final valueFinder = find.descendant(
        of: sexoField,
        matching: find.text('Masculino'),
      );
      expect(valueFinder, findsWidgets);
      final valueRect = tester.getRect(valueFinder.first);
      expect(labelRect.bottom, lessThanOrEqualTo(valueRect.top));
      expect(tester.takeException(), isNull);
    });

    testWidgets('mostrar y ocultar ambas contraseñas', (tester) async {
      await prepararPantalla(tester);
      final ctrl = RegistroController(
        apiClient: _cliente(_transporteFeliz()),
        ahora: () => _hoy,
      );
      addTearDown(ctrl.dispose);
      ctrl.irAPaso(2);
      await abrirRegistro(tester, ctrl);

      bool oculta(String clave) =>
          tester.widget<TextField>(campo(clave)).obscureText;
      expect(oculta('registro_password_field'), isTrue);
      expect(oculta('registro_confirmacionPassword_field'), isTrue);
      await tester.tap(
        find.descendant(
          of: find.byKey(const Key('registro_password_field')),
          matching: find.byType(IconButton),
        ),
      );
      await tester.pump();
      expect(oculta('registro_password_field'), isFalse);
      expect(oculta('registro_confirmacionPassword_field'), isTrue);
      await tester.tap(
        find.descendant(
          of: find.byKey(const Key('registro_confirmacionPassword_field')),
          matching: find.byType(IconButton),
        ),
      );
      await tester.pump();
      expect(oculta('registro_confirmacionPassword_field'), isFalse);
    });

    testWidgets('login: Crear cuenta abre el registro y un alta exitosa vuelve al login', (tester) async {
      await prepararPantalla(tester);
      final t = _transporteFeliz();
      final auth = AuthController(
        apiClient: _cliente(t),
        storage: InMemorySessionStorage(),
      );
      addTearDown(auth.dispose);
      await tester.pumpWidget(
        MaterialApp(
          theme: GpagoTokens.lightTheme(),
          home: LoginScreen(controller: auth),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('login_crear_cuenta_button')));
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 3'), findsOneWidget);

      // Captura por la interfaz.
      Future<void> escribir(String clave, String texto) async {
        await tester.enterText(campo(clave), texto);
        await tester.pump();
      }

      Future<void> elegir(String clave, String opcion) async {
        await tester.tap(
          find.descendant(
            of: find.byKey(Key(clave)),
            matching: find.byWidgetPredicate((w) => w is DropdownButton),
          ),
          warnIfMissed: false,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text(opcion).last);
        await tester.pumpAndSettle();
      }

      await escribir('registro_nombre_field', 'José Ángel');
      await escribir('registro_apellidoPaterno_field', 'García');
      await escribir('registro_apellidoMaterno_field', 'López');
      await escribir('registro_fechaNacimiento_field', '1990-05-31');
      await escribir('registro_curp_field', 'goma900531hgtmrn08');
      await escribir('registro_rfc_field', 'goma900531ab1');
      await elegir('registro_sexoId_field', 'Masculino');
      await elegir('registro_nacionalidadId_field', 'Mexicana');
      await elegir('registro_estadoCivilId_field', 'Soltero(a)');
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();

      expect(find.text('Paso 2 de 3'), findsOneWidget);
      await escribir('registro_correoElectronico_field', 'Juan@Example.com');
      await escribir('registro_telefonoMovil_field', '4151234567');
      await elegir('registro_paisId_field', 'México');
      await escribir('registro_codigoPostal_field', '37900');
      await tester.pumpAndSettle();
      await elegir('registro_asentamientoId_field', 'Centro (Colonia)');
      await escribir('registro_calle_field', 'Calle Hidalgo');
      await escribir('registro_numeroExterior_field', '12');
      await tester.tap(find.byKey(const Key('registro_next_button')));
      await tester.pumpAndSettle();

      expect(find.text('Paso 3 de 3'), findsOneWidget);
      await escribir('registro_ocupacion_field', 'Ingeniero');
      await escribir('registro_empresa_field', 'ACME');
      await escribir('registro_ingresoMensual_field', '12500.50');
      await escribir('registro_password_field', 'Clave#2026ñ');
      await escribir('registro_confirmacionPassword_field', 'Clave#2026ñ');
      await tester.tap(find.byKey(const Key('registro_submit_button')));
      await tester.pumpAndSettle();

      expect(t.cuantas('POST', '/clientes'), 1);
      expect(t.peticiones.where((p) => p.path == '/clientes').single.body!['curp'],
          'GOMA900531HGTMRN08');
      expect(find.byKey(const Key('login_registro_exitoso_banner')), findsOneWidget);
      expect(find.text('Cuenta creada'), findsOneWidget);
      final correo = tester.widget<TextField>(campo('login_correo_field'));
      expect(correo.controller!.text, 'juan@example.com');
      final password = tester.widget<TextField>(campo('login_password_field'));
      expect(password.controller!.text, isEmpty);
      // El inicio de sesión sigue siendo el flujo OTP existente: no se inició solo.
      expect(t.cuantas('POST', '/auth/login'), 0);
    });
  });
}
