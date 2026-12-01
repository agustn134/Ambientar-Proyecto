/// Prefijos orientativos. Los últimos caracteres los completa el titular con su documento.
abstract final class IdentificadoresSugeridos {
  static const entidades = [
    '',
    'AS',
    'BC',
    'BS',
    'CC',
    'CL',
    'CM',
    'CS',
    'CH',
    'DF',
    'DG',
    'GT',
    'GR',
    'HG',
    'JC',
    'MC',
    'MN',
    'MS',
    'NT',
    'NL',
    'OC',
    'PL',
    'QT',
    'QR',
    'SP',
    'SL',
    'SR',
    'TC',
    'TS',
    'TL',
    'VZ',
    'YN',
    'ZS',
  ];
  static String palabra(String valor) {
    var texto = valor.toUpperCase();
    const origen = 'ÁÉÍÓÚÜÑ';
    const destino = 'AEIOUUX';
    for (var i = 0; i < origen.length; i++) {
      texto = texto.replaceAll(origen[i], destino[i]);
    }
    return texto
            .replaceAll(RegExp('[^A-Z ]'), '')
            .split(RegExp(r'\s+'))
            .where(
              (p) =>
                  p.isNotEmpty &&
                  !['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y'].contains(p),
            )
            .firstOrNull ??
        '';
  }

  static ({String rfc, String curp}) sugerir({
    required String nombre,
    required String segundoNombre,
    required String paterno,
    required String materno,
    required String fecha,
    required String sexo,
    required String entidad,
  }) {
    final p = palabra(paterno), m = palabra(materno);
    var n = palabra(nombre);
    if (['MARIA', 'JOSE'].contains(n) && palabra(segundoNombre).isNotEmpty) {
      n = palabra(segundoNombre);
    }
    if (p.isEmpty ||
        m.isEmpty ||
        n.isEmpty ||
        !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(fecha)) {
      return (rfc: '', curp: '');
    }
    final letras =
        p[0] +
        (RegExp('[AEIOU]').firstMatch(p.substring(1))?.group(0) ?? 'X') +
        m[0] +
        n[0];
    final rfc = letras + fecha.substring(2).replaceAll('-', '');
    final id = int.tryParse(entidad) ?? 0;
    final e = id == 99
        ? 'NE'
        : id > 0 && id < entidades.length
        ? entidades[id]
        : '';
    final s = sexo == '1'
        ? 'H'
        : sexo == '2'
        ? 'M'
        : '';
    String consonante(String t) =>
        RegExp('[B-DF-HJ-NP-TV-Z]').firstMatch(t.substring(1))?.group(0) ?? 'X';
    return (
      rfc: rfc,
      curp: e.isNotEmpty && s.isNotEmpty
          ? rfc + s + e + consonante(p) + consonante(m) + consonante(n)
          : '',
    );
  }
}
