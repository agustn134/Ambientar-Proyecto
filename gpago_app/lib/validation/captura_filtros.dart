import 'package:flutter/services.dart';

/// Filtros de captura: bloquean al teclear o pegar lo que el campo no admite
/// (mismas reglas que la versión web). Ningún campo acepta emojis.
///
/// Se evitan propiedades Unicode poco comunes: los emojis se retiran por
/// rangos de puntos de código.
final RegExp _emoji = RegExp(
  r'[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{25A0}-\u{25FF}'
  r'\u{2600}-\u{27BF}\u{2900}-\u{297F}\u{2B00}-\u{2BFF}\u{E0020}-\u{E007F}'
  r'\u{00A9}\u{00AE}\u{203C}\u{2049}\u{2122}\u{2139}\u{24C2}\u{3030}\u{303D}'
  r'\u{3297}\u{3299}\u{200D}\u{20E3}\u{FE0E}\u{FE0F}]',
  unicode: true,
);
final RegExp _noLetra = RegExp(r'[^\p{L} ]', unicode: true);
final RegExp _espaciosIniciales = RegExp(r'^ +');
final RegExp _espaciosMultiples = RegExp(r' {2,}');
final RegExp _espacioOControl = RegExp(r'[\s\p{Z}\p{Cc}]', unicode: true);
final RegExp _control = RegExp(r'\p{Cc}', unicode: true);
final RegExp _noDigito = RegExp(r'\D');

String quitarEmojis(String v) => v.replaceAll(_emoji, '');

String _recortar(String v, int max) => v.length > max ? v.substring(0, max) : v;

String _compactar(String v) => v
    .replaceFirst(_espaciosIniciales, '')
    .replaceAll(_espaciosMultiples, ' ');

String soloLetras(String v, int max) =>
    _recortar(_compactar(v.replaceAll(_noLetra, '')), max);

String soloDigitos(String v, int max) =>
    _recortar(v.replaceAll(_noDigito, ''), max);

String _alfanum(String v, RegExp fuera, int max) =>
    _recortar(v.toUpperCase().replaceAll(fuera, ''), max);

String _texto(String v, RegExp fuera, int max) =>
    _recortar(_compactar(v.replaceAll(fuera, '')), max);

String soloImporte(String v) {
  final s = v.replaceFirst(',', '.').replaceAll(RegExp(r'[^0-9.]'), '');
  final i = s.indexOf('.');
  if (i == -1) return _recortar(s, 13);
  final enteros = _recortar(s.substring(0, i), 13);
  final decimales = _recortar(s.substring(i + 1).replaceAll('.', ''), 2);
  return '$enteros.$decimales';
}

final RegExp _fueraCurp = RegExp(r'[^A-Z0-9]');
final RegExp _fueraRfc = RegExp(r'[^A-ZÑ&0-9]');
final RegExp _fueraCorreo = RegExp(r'[^A-Za-z0-9._%+\-@]');
final RegExp _fueraDireccion = RegExp(r"[^\p{L}\p{Nd} .,#°'\-/]", unicode: true);
final RegExp _fueraEmpresa = RegExp(
  r"[^\p{L}\p{Nd} .,&'’()\-/]",
  unicode: true,
);
final RegExp _fueraReferencia = RegExp(r'[^\p{L}\p{Nd}\-._/ ]', unicode: true);
final RegExp _fueraHex = RegExp(r'[^0-9a-fA-F-]');

/// Reglas por tipo de dato. Cada una recibe el texto completo y devuelve el
/// texto depurado.
abstract final class CapturaFiltros {
  static String nombre(String v) => soloLetras(v, 38);
  static String apellido(String v) => soloLetras(v, 50);
  static String curp(String v) => _alfanum(v, _fueraCurp, 18);
  static String rfc(String v) => _alfanum(v, _fueraRfc, 13);
  static String codigoPostal(String v) => soloDigitos(v, 5);
  static String telefono(String v) => soloDigitos(v, 10);
  static String calle(String v) => _texto(v, _fueraDireccion, 100);
  static String numeroDomicilio(String v, {String anterior = ''}) {
    final s = quitarEmojis(v).toUpperCase().replaceAll(RegExp(r'\s+'), '');
    final acotado = _recortar(s, 20);
    if (acotado.isEmpty) return '';
    if (RegExp(r'^[0-9]+[A-Z]?$').hasMatch(acotado)) return acotado;
    final prev = anterior.toUpperCase();
    if (prev.isNotEmpty &&
        acotado.startsWith(prev) &&
        acotado.length == prev.length + 1) {
      return prev;
    }
    if (RegExp(r'[0-9][^0-9]+[0-9]').hasMatch(acotado) ||
        (acotado.length > prev.length + 1 &&
            RegExp(r'[0-9]').hasMatch(acotado))) {
      return acotado;
    }
    final limpio = acotado.replaceAll(RegExp(r'[^0-9A-Z]'), '');
    final m = RegExp(r'^[0-9]+[A-Z]?').firstMatch(limpio);
    return m == null ? '' : _recortar(m.group(0)!, 20);
  }

  static String numero(String v) => numeroDomicilio(v);
  static String empresa(String v) => _texto(v, _fueraEmpresa, 100);
  static String correo(String v) => _recortar(v.replaceAll(_fueraCorreo, ''), 100);
  static String password(String v) =>
      _recortar(quitarEmojis(v).replaceAll(_espacioOControl, ''), 72);
  static String codigoRecuperacion(String v) =>
      _recortar(quitarEmojis(v).replaceAll(_espacioOControl, ''), 128);
  static String busqueda(String v) =>
      _recortar(quitarEmojis(v).replaceAll(_control, ''), 100);
  static String nombreFiltro(String v) => soloLetras(v, 50);
  static String idCliente(String v) => soloDigitos(v, 15);
  static String folioUuid(String v) =>
      _recortar(v.replaceAll(_fueraHex, ''), 36);
  static String motivo(String v) =>
      _recortar(quitarEmojis(v).replaceAll(_control, ''), 140);
  static String referenciaFondeo(String v) =>
      _recortar(quitarEmojis(v).replaceAll(_control, ''), 60);
  static String referenciaPago(String v) =>
      _texto(v, _fueraReferencia, 100);
  static String curpFiltro(String v) => curp(v);
}

/// Aplica un filtro de [CapturaFiltros] al teclear o pegar sin mover el cursor
/// de lugar cuando el filtro retira caracteres.
class GpagoFiltroFormatter extends TextInputFormatter {
  const GpagoFiltroFormatter(this.filtrar);

  final String Function(String) filtrar;

  /// Ningún campo admite emojis; es la regla mínima para texto libre.
  static const GpagoFiltroFormatter sinEmojis = GpagoFiltroFormatter(
    quitarEmojis,
  );

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue anterior,
    TextEditingValue nuevo,
  ) {
    final crudo = nuevo.text;
    final depurado = filtrar(crudo);
    if (depurado == crudo) return nuevo;
    final base = nuevo.selection.baseOffset;
    final pos = base < 0
        ? depurado.length
        : filtrar(crudo.substring(0, base.clamp(0, crudo.length))).length;
    return TextEditingValue(
      text: depurado,
      selection: TextSelection.collapsed(offset: pos.clamp(0, depurado.length)),
    );
  }
}

class _GpagoNumeroDomicilioFormatter extends TextInputFormatter {
  const _GpagoNumeroDomicilioFormatter();

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue anterior,
    TextEditingValue nuevo,
  ) {
    final crudo = nuevo.text;
    final depurado = CapturaFiltros.numeroDomicilio(
      crudo,
      anterior: anterior.text,
    );
    if (depurado == crudo) return nuevo;
    final base = nuevo.selection.baseOffset;
    final pos = base < 0
        ? depurado.length
        : CapturaFiltros.numeroDomicilio(
            crudo.substring(0, base.clamp(0, crudo.length)),
          ).length;
    return TextEditingValue(
      text: depurado,
      selection: TextSelection.collapsed(offset: pos.clamp(0, depurado.length)),
    );
  }
}

/// Atajos para pasar a `inputFormatters`.
abstract final class GpagoFiltros {
  static const sinEmojis = GpagoFiltroFormatter.sinEmojis;
  static const nombre = GpagoFiltroFormatter(CapturaFiltros.nombre);
  static const apellido = GpagoFiltroFormatter(CapturaFiltros.apellido);
  static const curp = GpagoFiltroFormatter(CapturaFiltros.curp);
  static const rfc = GpagoFiltroFormatter(CapturaFiltros.rfc);
  static const codigoPostal = GpagoFiltroFormatter(CapturaFiltros.codigoPostal);
  static const telefono = GpagoFiltroFormatter(CapturaFiltros.telefono);
  static const calle = GpagoFiltroFormatter(CapturaFiltros.calle);
  static const TextInputFormatter numero = _GpagoNumeroDomicilioFormatter();
  static const empresa = GpagoFiltroFormatter(CapturaFiltros.empresa);
  static const importe = GpagoFiltroFormatter(soloImporte);
  static const correo = GpagoFiltroFormatter(CapturaFiltros.correo);
  static const password = GpagoFiltroFormatter(CapturaFiltros.password);
  static const codigoRecuperacion = GpagoFiltroFormatter(
    CapturaFiltros.codigoRecuperacion,
  );
  static const busqueda = GpagoFiltroFormatter(CapturaFiltros.busqueda);
  static const nombreFiltro = GpagoFiltroFormatter(CapturaFiltros.nombreFiltro);
  static const idCliente = GpagoFiltroFormatter(CapturaFiltros.idCliente);
  static const folioUuid = GpagoFiltroFormatter(CapturaFiltros.folioUuid);
  static const motivo = GpagoFiltroFormatter(CapturaFiltros.motivo);
  static const referenciaFondeo = GpagoFiltroFormatter(
    CapturaFiltros.referenciaFondeo,
  );
  static const referenciaPago = GpagoFiltroFormatter(
    CapturaFiltros.referenciaPago,
  );
}
