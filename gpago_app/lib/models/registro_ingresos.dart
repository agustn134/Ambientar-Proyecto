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

/// Importe orientativo precargado al elegir una ocupación (editable libremente).
const Map<String, String> ingresosSugeridosOcupacion = {
  'Estudiante': '3500',
  'Empleado del sector privado': '12000',
  'Empleado del sector público': '14000',
  'Comerciante': '12000',
  'Profesionista independiente': '18000',
  'Trabajador por cuenta propia': '9000',
  'Docente': '14000',
  'Personal de salud': '18000',
  'Agricultor o ganadero': '8000',
  'Operador o conductor': '11000',
  'Trabajador de la construcción': '11000',
  'Trabajo del hogar y cuidados': '6500',
  'Jubilado o pensionado': '9000',
  'En búsqueda de empleo': '4500',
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
