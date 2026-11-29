/// Importe en pesos mexicanos guardado en centavos enteros.
///
/// Evita aritmética de punto flotante en cualquier comparación o conversión
/// de dinero que haga el cliente. El servidor sigue siendo la autoridad: este
/// tipo solo valida forma y formatea.
class GpagoMoney implements Comparable<GpagoMoney> {
  const GpagoMoney.centavos(this.centavos);

  /// Convierte un número que ya viene del servidor (saldo, precio de catálogo).
  /// Se redondea una sola vez a centavos; no se encadenan operaciones.
  factory GpagoMoney.fromServerNumber(num valor) =>
      GpagoMoney.centavos((valor * 100).round());

  final int centavos;

  /// Hasta 12 enteros y 2 decimales, igual que `@Digits(integer=12,fraction=2)`.
  static final RegExp _plano = RegExp(r'^\d{1,12}(\.\d{1,2})?$');
  static final RegExp _conMiles = RegExp(r'^\d{1,3}(,\d{3})+(\.\d{1,2})?$');

  /// Devuelve `null` si el texto no es un importe con forma válida.
  /// Acepta "150", "150.5", "150.50" y "1,500.00" (miles bien agrupados).
  static GpagoMoney? tryParse(String raw) {
    final texto = raw.trim();
    if (texto.isEmpty) return null;
    final String normal;
    if (_plano.hasMatch(texto)) {
      normal = texto;
    } else if (_conMiles.hasMatch(texto)) {
      normal = texto.replaceAll(',', '');
      if (!_plano.hasMatch(normal)) return null;
    } else {
      return null;
    }
    final partes = normal.split('.');
    final enteros = int.parse(partes[0]);
    final dec = partes.length == 1 ? 0 : int.parse(partes[1].padRight(2, '0'));
    return GpagoMoney.centavos(enteros * 100 + dec);
  }

  bool get esPositivo => centavos > 0;
  bool operator <(GpagoMoney otro) => centavos < otro.centavos;
  bool operator >(GpagoMoney otro) => centavos > otro.centavos;
  bool operator <=(GpagoMoney otro) => centavos <= otro.centavos;
  bool operator >=(GpagoMoney otro) => centavos >= otro.centavos;

  /// Texto decimal exacto, p. ej. "150.50" (para campos y comparaciones).
  String get plano {
    final negativo = centavos < 0;
    final abs = centavos.abs();
    final e = abs ~/ 100;
    final d = (abs % 100).toString().padLeft(2, '0');
    return '${negativo ? '-' : ''}$e.$d';
  }

  /// Valor para el cuerpo JSON. Un double de 2 decimales se serializa sin
  /// ruido (150.5 → 150.5) y el backend lo lee como BigDecimal.
  double toJsonNumber() => centavos / 100;

  /// "$1,500.00 MXN".
  String formato() {
    final negativo = centavos < 0;
    final abs = centavos.abs();
    final enteros = (abs ~/ 100).toString();
    final d = (abs % 100).toString().padLeft(2, '0');
    final buf = StringBuffer();
    for (var i = 0; i < enteros.length; i++) {
      final restantes = enteros.length - i;
      if (i > 0 && restantes % 3 == 0) buf.write(',');
      buf.write(enteros[i]);
    }
    return '${negativo ? '-' : ''}\$${buf.toString()}.$d MXN';
  }

  @override
  int compareTo(GpagoMoney other) => centavos.compareTo(other.centavos);

  @override
  bool operator ==(Object other) =>
      other is GpagoMoney && other.centavos == centavos;

  @override
  int get hashCode => centavos.hashCode;

  @override
  String toString() => 'GpagoMoney($plano)';
}
