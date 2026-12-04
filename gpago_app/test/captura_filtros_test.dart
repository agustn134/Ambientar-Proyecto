import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/models/registro_ingresos.dart';
import 'package:gpago_app/validation/captura_filtros.dart';
import 'package:gpago_app/validation/registro_validators.dart';

void main() {
  group('CapturaFiltros', () {
    test('nombres: solo letras y espacios, sin dígitos ni emojis', () {
      expect(CapturaFiltros.nombre('454343'), '');
      expect(CapturaFiltros.nombre('José 😀 Ñandú'), 'José Ñandú');
    });

    test('teléfonos y código postal: solo dígitos con tope', () {
      expect(CapturaFiltros.telefono('46-81 13a4556789'), '4681134556');
      expect(CapturaFiltros.codigoPostal('3790012'), '37900');
    });

    test('importe: coma a punto y dos decimales', () {
      expect(soloImporte('12,505'), '12.50');
      expect(soloImporte('1a2.3.4'), '12.34');
    });

    test('CURP y RFC en mayúsculas; RFC admite Ñ y &', () {
      expect(CapturaFiltros.curp('abcd-12'), 'ABCD12');
      expect(CapturaFiltros.rfc('ñ&a-1'), 'Ñ&A1');
    });

    test('correo y contraseña sin espacios ni emojis', () {
      expect(CapturaFiltros.correo('a b@é.com'), 'ab@.com');
      expect(CapturaFiltros.password('Cl 😀ave#1'), 'Clave#1');
    });

    test('texto libre sin emojis', () {
      expect(quitarEmojis('hola 🙂 mundo ✅'), 'hola  mundo ');
    });

    test('el formateador conserva el cursor al retirar caracteres', () {
      const f = GpagoFiltros.nombre;
      final r = f.formatEditUpdate(
        const TextEditingValue(text: 'Ana'),
        const TextEditingValue(
          text: 'An1a',
          selection: TextSelection.collapsed(offset: 3),
        ),
      );
      expect(r.text, 'Ana');
      expect(r.selection.baseOffset, 2);
    });
  });

  group('Tabulador de ingresos', () {
    test('cada ocupación tiene rangos contiguos', () {
      final rangos = rangosDeIngreso('Estudiante');
      expect(rangos.first.etiqueta, 'Hasta \$2,000');
      expect(rangos.last.etiqueta, 'Más de \$10,000');
      expect(rangos.length, 4);
    });

    test('ocupación desconocida usa el tabulador genérico', () {
      expect(rangosDeIngreso('Ingeniero'), tabuladorGenerico);
    });

    test('ingresoMensual valida formato decimal y coma sin imponer rango', () {
      expect(RegistroValidators.ingresoMensual('3000'), isNull);
      expect(RegistroValidators.ingresoMensual('900000,50'), isNull);
      expect(RegistroValidators.ingresoMensual('0'), isNotNull);
    });

    test('numeroDomicilio filtra captura y conserva ambiguos para avisar', () {
      expect(CapturaFiltros.numeroDomicilio('843a'), '843A');
      expect(
        CapturaFiltros.numeroDomicilio('843AB', anterior: '843A'),
        '843A',
      );
      expect(CapturaFiltros.numeroDomicilio('84A3'), '84A3');
      expect(RegistroValidators.numeroExterior('84A3'), isNotNull);
      expect(RegistroValidators.numeroExterior('843-A'), isNotNull);
      expect(RegistroValidators.numeroInterior(''), isNull);
      expect(RegistroValidators.numeroInterior('843B'), isNull);
      expect(RegistroValidators.empresa('   '), isNull);
      expect(ingresoSugeridoParaOcupacion('Estudiante'), '5000');
      expect(ingresoSugeridoParaOcupacion('Ocupación inexistente'), '');
      expect(tabuladorSueldosMensuales.first.etiqueta, 'Hasta \$5,000');
      expect(tabuladorSueldosMensuales.last.etiqueta, '\$50,001 en adelante');
    });
  });
}
