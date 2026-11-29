import 'dart:developer' as developer;
import 'package:flutter/foundation.dart';

/// Registro de una llamada a la API, sin datos sensibles.
///
/// Solo contiene la operación (método + plantilla de ruta, sin ids ni query),
/// el status, la duración y el resultado. NUNCA cuerpos, cabeceras, tokens,
/// OTP, teléfonos, referencias ni datos personales.
///
/// El backend no emite ni acepta un identificador de correlación (ver
/// docs/calidad-registro-monitoreo.md), por lo que no se genera ninguno aquí.
class GpagoApiCallRecord {
  const GpagoApiCallRecord({
    required this.operacion,
    required this.statusCode,
    required this.duracionMs,
    required this.exito,
    this.codigoError,
  });

  final String operacion;
  final int statusCode;
  final int duracionMs;
  final bool exito;

  /// `codigo` del contrato de error (p. ej. `OTP_EXPIRADO`) o código local.
  final String? codigoError;

  @override
  String toString() =>
      'op=$operacion status=$statusCode ms=$duracionMs '
      'resultado=${exito ? 'EXITO' : 'ERROR'}'
      '${codigoError != null ? ' codigo=$codigoError' : ''}';
}

typedef GpagoApiLogSink = void Function(GpagoApiCallRecord record);

abstract final class GpagoApiLog {
  /// Destino de los registros. Por defecto, la consola de desarrollo
  /// (`dart:developer`) y solo en modo debug; las pruebas lo sustituyen.
  static GpagoApiLogSink sink = _sinkPorDefecto;

  static void _sinkPorDefecto(GpagoApiCallRecord r) {
    if (kDebugMode) {
      developer.log(r.toString(), name: 'gpago.api');
    }
  }

  static final RegExp _segmentoId = RegExp(
    r'^(\d+|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$',
  );

  /// "GET /pagos/123?page=2" → "GET /pagos/{id}".
  static String operacion(String method, String path) {
    final sinQuery = path.split('?').first;
    final partes = sinQuery
        .split('/')
        .map((s) => _segmentoId.hasMatch(s) ? '{id}' : s)
        .join('/');
    return '$method $partes';
  }
}
