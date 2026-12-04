/// Ocupaciones de respaldo: las mismas que publica `GET /catalogos/ocupaciones`.
/// Se usan solo si el catálogo no responde, para que el formulario siga siendo
/// utilizable.
const List<String> ocupacionesRespaldo = [
  'Estudiante',
  'Empleado del sector privado',
  'Empleado del sector público',
  'Comerciante',
  'Profesionista independiente',
  'Trabajador por cuenta propia',
  'Docente',
  'Personal de salud',
  'Agricultor o ganadero',
  'Operador o conductor',
  'Trabajador de la construcción',
  'Trabajo del hogar y cuidados',
  'Jubilado o pensionado',
  'En búsqueda de empleo',
  'Otra ocupación',
];

/// Formato MXN sin decimales con separador de miles: `$12,500`.
String mxn0(num n) {
  final s = n.round().abs().toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(',');
    b.write(s[i]);
  }
  return '\$$b';
}

/// Rango de ingreso mensual de referencia (MXN). Solo existe en el cliente:
/// no se envía al servidor.
class RangoIngreso {
  const RangoIngreso({
    required this.id,
    required this.etiqueta,
    required this.min,
    this.max,
  });

  final String id;
  final String etiqueta;
  final double min;
  final double? max;

  bool contiene(double monto) => monto >= min && (max == null || monto <= max!);

  /// Texto para el error cuando el ingreso escrito queda fuera del rango.
  String get limites => max == null
      ? 'ser mayor a ${mxn0(min)}'
      : 'estar entre ${mxn0(min < 1 ? 1 : min)} y ${mxn0(max!)}';
}

/// Rangos contiguos a partir de sus cortes superiores.
List<RangoIngreso> _construir(List<int> cortes) {
  final rangos = <RangoIngreso>[];
  for (var i = 0; i < cortes.length; i++) {
    final previo = i == 0 ? 0 : cortes[i - 1];
    rangos.add(
      RangoIngreso(
        id: 'r$i',
        min: i == 0 ? 0.01 : previo + 0.01,
        max: cortes[i].toDouble(),
        etiqueta: i == 0
            ? 'Hasta ${mxn0(cortes[i])}'
            : '${mxn0(previo + 1)} a ${mxn0(cortes[i])}',
      ),
    );
  }
  final ultimo = cortes.last;
  rangos.add(
    RangoIngreso(
      id: 'r${cortes.length}',
      min: ultimo + 0.01,
      etiqueta: 'Más de ${mxn0(ultimo)}',
    ),
  );
  return List.unmodifiable(rangos);
}

/// Tabulador de referencia por ocupación (mismo que la versión web).
final Map<String, List<RangoIngreso>> tabuladorIngresos = {
  'Estudiante': _construir([2000, 5000, 10000]),
  'Empleado del sector privado': _construir([9000, 15000, 25000, 50000, 100000]),
  'Empleado del sector público': _construir([10000, 18000, 30000, 60000]),
  'Comerciante': _construir([8000, 15000, 30000, 60000, 120000]),
  'Profesionista independiente': _construir([10000, 25000, 50000, 100000]),
  'Trabajador por cuenta propia': _construir([6000, 12000, 20000, 40000]),
  'Docente': _construir([10000, 18000, 30000]),
  'Personal de salud': _construir([12000, 22000, 40000, 80000]),
  'Agricultor o ganadero': _construir([5000, 10000, 20000, 50000]),
  'Operador o conductor': _construir([8000, 14000, 22000]),
  'Trabajador de la construcción': _construir([8000, 14000, 25000]),
  'Trabajo del hogar y cuidados': _construir([4000, 8000, 15000]),
  'Jubilado o pensionado': _construir([6000, 12000, 25000, 50000]),
  'En búsqueda de empleo': _construir([3000, 6000, 12000]),
};

final List<RangoIngreso> tabuladorGenerico = _construir([
  5000,
  10000,
  20000,
  40000,
  80000,
]);

class TabuladorSueldo {
  const TabuladorSueldo({
    required this.id,
    required this.min,
    this.max,
    required this.etiqueta,
  });

  final String id;
  final double min;
  final double? max;
  final String etiqueta;
}

/// Tabulador desplegable de sueldos mensuales (MXN) a partir de $5,000.
const List<TabuladorSueldo> tabuladorSueldosMensuales = [
  TabuladorSueldo(id: '5000', min: 1, max: 5000, etiqueta: 'Hasta \$5,000'),
  TabuladorSueldo(id: '10000', min: 5001, max: 10000, etiqueta: '\$5,001 a \$10,000'),
  TabuladorSueldo(id: '15000', min: 10001, max: 15000, etiqueta: '\$10,001 a \$15,000'),
  TabuladorSueldo(id: '25000', min: 15001, max: 25000, etiqueta: '\$15,001 a \$25,000'),
  TabuladorSueldo(id: '50000', min: 25001, max: 50000, etiqueta: '\$25,001 a \$50,000'),
  TabuladorSueldo(id: '60000', min: 50001, etiqueta: '\$50,001 en adelante'),
];

String? etiquetaSueldoMensual(String? valor) {
  final s = (valor ?? '').trim();
  for (final t in tabuladorSueldosMensuales) {
    if (t.id == s) return t.etiqueta;
  }
  final n = double.tryParse(s.replaceAll(',', '.'));
  if (n == null || !n.isFinite || n <= 0) return null;
  for (final t in tabuladorSueldosMensuales) {
    if (n >= t.min && (t.max == null || n <= t.max!)) return t.etiqueta;
  }
  return null;
}

/// Importe orientativo precargado al elegir una ocupación (corresponde a un rango del tabulador).
const Map<String, String> ingresosSugeridosOcupacion = {
  'Estudiante': '5000',
  'Empleado del sector privado': '15000',
  'Empleado del sector público': '15000',
  'Comerciante': '15000',
  'Profesionista independiente': '25000',
  'Trabajador por cuenta propia': '10000',
  'Docente': '15000',
  'Personal de salud': '25000',
  'Agricultor o ganadero': '10000',
  'Operador o conductor': '15000',
  'Trabajador de la construcción': '15000',
  'Trabajo del hogar y cuidados': '10000',
  'Jubilado o pensionado': '10000',
  'En búsqueda de empleo': '5000',
};

String ingresoSugeridoParaOcupacion(String? ocupacion) =>
    ingresosSugeridosOcupacion[(ocupacion ?? '').trim()] ?? '';

List<RangoIngreso> rangosDeIngreso(String? ocupacion) =>
    tabuladorIngresos[(ocupacion ?? '').trim()] ?? tabuladorGenerico;

RangoIngreso? rangoPorId(String? ocupacion, String? id) {
  for (final r in rangosDeIngreso(ocupacion)) {
    if (r.id == id) return r;
  }
  return null;
}

RangoIngreso? rangoParaMonto(String? ocupacion, double monto) {
  if (!monto.isFinite || monto <= 0) return null;
  for (final r in rangosDeIngreso(ocupacion)) {
    if (r.contiene(monto)) return r;
  }
  return null;
}
