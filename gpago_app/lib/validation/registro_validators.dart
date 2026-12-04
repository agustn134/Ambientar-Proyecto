import 'dart:convert';
import '../models/gpago_money.dart';
import '../models/registro_ingresos.dart';
import 'gpago_validators.dart';

/// Normalización que el servidor aplica a los textos del registro
/// (`TextoEstricto`: recorta y reduce cualquier espacio a uno solo; el
/// constructor de `RegistroClienteRequest` pasa CURP/RFC a mayúsculas y el
/// correo a minúsculas). El cliente la repite para validar y enviar lo mismo
/// que el servidor evaluará. La contraseña nunca pasa por aquí.
abstract final class RegistroNormalizador {
  static final RegExp _espacios = RegExp(r'[\p{Z}\s]+', unicode: true);

  static String texto(String? valor) =>
      (valor ?? '').trim().replaceAll(_espacios, ' ').trim();

  static String curp(String? valor) => texto(valor).toUpperCase();
  static String rfc(String? valor) => texto(valor).toUpperCase();
  static String correo(String? valor) => texto(valor).toLowerCase();

  /// Opcional vacío → `null` (no se serializa).
  static String? opcional(String? valor) {
    final t = texto(valor);
    return t.isEmpty ? null : t;
  }
}

/// Validaciones del formulario de registro, copiadas de las reglas reales de
/// `RegistroClienteRequest`, `PasswordValidator`, `ValidacionDatosCliente` y
/// `RegistroClienteService`. Cada función devuelve `null` si el valor es
/// válido o el mensaje para mostrar junto al campo.
///
/// El servidor sigue siendo la autoridad: unicidad de correo/CURP/RFC,
/// pertenencia a catálogo e integridad del domicilio no se comprueban aquí.
abstract final class RegistroValidators {
  static const int edadMinima = 18;
  static const int passwordMinCaracteres = 8;

  static final RegExp _letrasYEspacios = RegExp(r'^[\p{L} ]+$', unicode: true);
  static final RegExp _fechaIso = RegExp(r'^\d{4}-\d{2}-\d{2}$');
  static final RegExp _curp = RegExp(
    r'^[A-Z][AEIOUX][A-Z]{2}[0-9]{6}[HM]'
    r'(AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)'
    r'[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9][0-9]$',
  );
  static final RegExp _rfc = RegExp(r'^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$');
  static final RegExp _diezDigitos = RegExp(r'^[0-9]{10}$');
  static final RegExp _cincoDigitos = RegExp(r'^[0-9]{5}$');
  static final RegExp _ingreso = RegExp(r'^\d{1,13}(\.\d{1,2})?$');
  static final RegExp _espacioOControl = RegExp(
    r'[\s\p{Z}\p{Cc}]',
    unicode: true,
  );
  static final RegExp _digitoAscii = RegExp(r'^[0-9]$');
  static final RegExp _mayuscula =RegExp(r'\p{Lu}', unicode: true);
  static final RegExp _minuscula = RegExp(r'\p{Ll}', unicode: true);
  static final RegExp _letraODigito = RegExp(r'[\p{L}\p{Nd}]', unicode: true);

  // ── Nombres ────────────────────────────────────────────────────────────

  static String? nombre(String? raw) => _nombrePropio(
    raw,
    articulo: 'El',
    etiqueta: 'nombre',
    min: 3,
    max: 38,
    obligatorio: true,
  );

  static String? segundoNombre(String? raw) => _nombrePropio(
    raw,
    articulo: 'El',
    etiqueta: 'segundo nombre',
    min: 3,
    max: 38,
    obligatorio: false,
  );

  static String? apellidoPaterno(String? raw) => _nombrePropio(
    raw,
    articulo: 'El',
    etiqueta: 'apellido paterno',
    min: 2,
    max: 50,
    obligatorio: true,
  );

  static String? apellidoMaterno(String? raw) => _nombrePropio(
    raw,
    articulo: 'El',
    etiqueta: 'apellido materno',
    min: 2,
    max: 50,
    obligatorio: true,
  );

  static String? _nombrePropio(
    String? raw, {
    required String articulo,
    required String etiqueta,
    required int min,
    required int max,
    required bool obligatorio,
  }) {
    final v = RegistroNormalizador.texto(raw);
    if (v.isEmpty) {
      return obligatorio ? '$articulo $etiqueta es obligatorio' : null;
    }
    if (v.length < min || v.length > max) {
      return '$articulo $etiqueta debe tener entre $min y $max caracteres';
    }
    if (!_letrasYEspacios.hasMatch(v)) {
      return '$articulo $etiqueta solo puede contener letras y espacios';
    }
    return null;
  }

  // ── Fecha de nacimiento ────────────────────────────────────────────────

  /// Analiza `YYYY-MM-DD` como fecha real (sin hora). `null` si no lo es.
  static DateTime? parseFecha(String? raw) {
    final v = (raw ?? '').trim();
    if (!_fechaIso.hasMatch(v)) return null;
    final y = int.parse(v.substring(0, 4));
    final m = int.parse(v.substring(5, 7));
    final d = int.parse(v.substring(8, 10));
    final fecha = DateTime(y, m, d);
    if (fecha.year != y || fecha.month != m || fecha.day != d) return null;
    return fecha;
  }

  /// Texto `YYYY-MM-DD` de una fecha.
  static String formatoFecha(DateTime fecha) =>
      '${fecha.year.toString().padLeft(4, '0')}-'
      '${fecha.month.toString().padLeft(2, '0')}-'
      '${fecha.day.toString().padLeft(2, '0')}';

  /// Reglas del servidor: fecha real pasada (`@Past`) y mínimo 18 años
  /// (`ValidacionDatosCliente`: `nacimiento.plusYears(18)` no puede ser
  /// posterior a hoy; un 29 de febrero cumple el 28 en años no bisiestos).
  static String? fechaNacimiento(String? raw, {required DateTime hoy}) {
    final v = (raw ?? '').trim();
    if (v.isEmpty) return 'La fecha de nacimiento es obligatoria';
    final fecha = parseFecha(v);
    if (fecha == null) return 'Ingresa una fecha real con formato AAAA-MM-DD';
    final dia = DateTime(hoy.year, hoy.month, hoy.day);
    if (!fecha.isBefore(dia)) {
      return 'La fecha de nacimiento debe ser una fecha pasada';
    }
    if (_cumpleaniosMayoria(fecha).isAfter(dia)) {
      return 'Debes tener al menos $edadMinima años';
    }
    return null;
  }

  static DateTime _cumpleaniosMayoria(DateTime nacimiento) {
    final anio = nacimiento.year + edadMinima;
    var dia = nacimiento.day;
    if (nacimiento.month == 2 && dia == 29 && !_esBisiesto(anio)) dia = 28;
    return DateTime(anio, nacimiento.month, dia);
  }

  static bool _esBisiesto(int y) => (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;

  // ── Identificadores ────────────────────────────────────────────────────

  static String? curp(String? raw) {
    final v = RegistroNormalizador.curp(raw);
    if (v.isEmpty) return 'La CURP es obligatoria';
    if (!_curp.hasMatch(v)) return 'La CURP no tiene un formato válido';
    if (!_fechaIdentificadorValida(v.substring(4, 10))) {
      return 'La CURP contiene una fecha inválida';
    }
    return null;
  }

  static String? rfc(String? raw) {
    final v = RegistroNormalizador.rfc(raw);
    if (v.isEmpty) return 'El RFC es obligatorio';
    if (!_rfc.hasMatch(v)) return 'El RFC no tiene un formato válido';
    if (!_fechaIdentificadorValida(v.substring(v.length - 9, v.length - 3))) {
      return 'El RFC contiene una fecha inválida';
    }
    return null;
  }

  /// El servidor valida AAMMDD con el siglo 2000 (admite 29 de febrero).
  static bool _fechaIdentificadorValida(String aammdd) {
    final y = 2000 + int.parse(aammdd.substring(0, 2));
    final m = int.parse(aammdd.substring(2, 4));
    final d = int.parse(aammdd.substring(4, 6));
    final fecha = DateTime(y, m, d);
    return fecha.year == y && fecha.month == m && fecha.day == d;
  }

  // ── Catálogos ──────────────────────────────────────────────────────────

  /// El valor debe ser el id de una opción cargada del catálogo.
  static String? seleccion(
    String? idTexto,
    Iterable<int> opcionesValidas, {
    required String etiqueta,
    String articulo = 'el',
  }) {
    final id = int.tryParse((idTexto ?? '').trim());
    if (id == null) return 'Selecciona $articulo $etiqueta';
    if (!opcionesValidas.contains(id)) {
      return 'Selecciona una opción válida de $etiqueta';
    }
    return null;
  }

  // ── Contacto ───────────────────────────────────────────────────────────

  static String? correo(String? raw) =>
      GpagoValidators.correo(RegistroNormalizador.correo(raw));

  static String? telefonoMovil(String? raw) {
    final v = RegistroNormalizador.texto(raw);
    if (v.isEmpty) return 'El teléfono móvil es obligatorio';
    if (!_diezDigitos.hasMatch(v)) {
      return 'El teléfono móvil debe contener exactamente 10 dígitos';
    }
    return null;
  }

  static String? telefonoAlternativo(String? raw) {
    final v = RegistroNormalizador.texto(raw);
    if (v.isEmpty) return null;
    if (!_diezDigitos.hasMatch(v)) {
      return 'El teléfono alternativo debe contener exactamente 10 dígitos';
    }
    return null;
  }

  // ── Domicilio ──────────────────────────────────────────────────────────

  static String? codigoPostal(String? raw) {
    final v = RegistroNormalizador.texto(raw);
    if (v.isEmpty) return 'El código postal es obligatorio';
    if (!_cincoDigitos.hasMatch(v)) {
      return 'El código postal debe contener exactamente 5 dígitos';
    }
    return null;
  }

  static final RegExp _numeroDomicilio = RegExp(r'^[0-9]+[A-Z]?$');

  static String? calle(String? raw) =>
      _textoLibre(raw, etiqueta: 'La calle', max: 100, obligatorio: true);

  static String? numeroExterior(String? raw) {
    final v = RegistroNormalizador.texto(raw).toUpperCase();
    if (v.isEmpty) return 'El número exterior es obligatorio';
    if (v.length > 20) return 'El número exterior no debe exceder 20 caracteres';
    if (!_numeroDomicilio.hasMatch(v)) {
      return 'Escribe solo dígitos y, si corresponde, una letra al final (ej. 843A)';
    }
    return null;
  }

  static String? numeroInterior(String? raw) {
    final v = RegistroNormalizador.texto(raw).toUpperCase();
    if (v.isEmpty) return null;
    if (v.length > 20) return 'El número interior no debe exceder 20 caracteres';
    if (!_numeroDomicilio.hasMatch(v)) {
      return 'Escribe solo dígitos y, si corresponde, una letra al final (ej. 843A)';
    }
    return null;
  }

  // ── Información laboral ────────────────────────────────────────────────

  static String? ocupacion(String? raw) =>
      _textoLibre(raw, etiqueta: 'La ocupación', max: 100, obligatorio: true);

  static String? empresa(String? raw) =>
      _textoLibre(raw, etiqueta: 'La empresa', max: 100, obligatorio: false);

  static String? _textoLibre(
    String? raw, {
    required String etiqueta,
    required int max,
    required bool obligatorio,
  }) {
    final v = RegistroNormalizador.texto(raw);
    if (v.isEmpty) {
      if (!obligatorio) return null;
      final femenino = etiqueta.startsWith('La ');
      return '$etiqueta es obligatori${femenino ? 'a' : 'o'}';
    }
    if (v.length > max) return '$etiqueta no debe exceder $max caracteres';
    return null;
  }

  /// Decimal exacto en centavos: hasta 13 enteros y 2 decimales, mayor a cero
  /// (`@Digits(integer=13, fraction=2)` y `@DecimalMin(0, inclusive=false)`).
  static GpagoMoney? parseIngreso(String? raw) {
    final v = (raw ?? '').trim().replaceAll(',', '.');
    if (!_ingreso.hasMatch(v)) return null;
    final partes = v.split('.');
    final centavos =
        int.parse(partes[0]) * 100 +
        (partes.length == 1 ? 0 : int.parse(partes[1].padRight(2, '0')));
    return GpagoMoney.centavos(centavos);
  }

  static String? ingresoMensual(String? raw) {
    final v = (raw ?? '').trim().replaceAll(',', '.');
    if (v.isEmpty) return 'El ingreso mensual es obligatorio';
    final dinero = parseIngreso(v);
    if (dinero == null) {
      return 'Usa solo números, hasta 13 enteros y 2 decimales (ej. 12500.50)';
    }
    if (!dinero.esPositivo) return 'El ingreso mensual debe ser mayor a cero';
    return null;
  }

  /// El rango es solo de referencia y depende de la ocupación elegida.
  static String? rangoIngreso(String? ocupacion, String? id) {
    if ((ocupacion ?? '').trim().isEmpty) return 'Primero elige tu ocupación';
    if ((id ?? '').isEmpty) return 'Selecciona un rango de ingreso mensual';
    return rangoPorId(ocupacion, id) == null
        ? 'Ese rango no corresponde a la ocupación elegida'
        : null;
  }

  // ── Contraseña ─────────────────────────────────────────────────────────

  /// Política real de `PasswordValidator`: al menos 8 caracteres, máximo 72
  /// bytes UTF-8, sin espacios ni caracteres de control, y mayúscula,
  /// minúscula, número (0-9) y un carácter especial. No recorta ni altera.
  static String? password(String? valor) {
    final p = valor ?? '';
    if (p.isEmpty) return 'La contraseña es obligatoria';
    final caracteres = p.runes.map(String.fromCharCode).toList();
    if (caracteres.length < passwordMinCaracteres) {
      return 'La contraseña debe tener al menos $passwordMinCaracteres caracteres';
    }
    if (utf8.encode(p).length > GpagoValidators.passwordMaxBytes) {
      return 'La contraseña no puede superar ${GpagoValidators.passwordMaxBytes} bytes (UTF-8)';
    }
    if (caracteres.any(_espacioOControl.hasMatch)) {
      return 'La contraseña no puede contener espacios ni caracteres de control';
    }
    if (!caracteres.any(_mayuscula.hasMatch)) {
      return 'La contraseña debe incluir una mayúscula';
    }
    if (!caracteres.any(_minuscula.hasMatch)) {
      return 'La contraseña debe incluir una minúscula';
    }
    if (!caracteres.any(_digitoAscii.hasMatch)) {
      return 'La contraseña debe incluir un número';
    }
    if (caracteres.every(_letraODigito.hasMatch)) {
      return 'La contraseña debe incluir un carácter especial';
    }
    return null;
  }

  /// Compara sin alterar ninguna de las dos contraseñas.
  static String? confirmacionPassword(String? password, String? confirmacion) {
    if ((confirmacion ?? '').isEmpty) return 'Confirma tu contraseña';
    if (password != confirmacion) return 'Las contraseñas no coinciden';
    return null;
  }
}
