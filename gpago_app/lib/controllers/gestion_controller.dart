import 'package:flutter/foundation.dart';

import '../models/auth_models.dart';
import '../services/gpago_api_client.dart';

/// Datos administrativos efímeros. No conserva contraseñas ni altera saldos.
class GestionController extends ChangeNotifier {
  GestionController({
    required this.api,
    required this.readToken,
    required this.onUnauthorized,
  });
  final GpagoApiClient api;
  final String Function() readToken;
  final VoidCallback onUnauthorized;
  Map<String, dynamic> permisos = {};
  Map<String, dynamic>? detalle;
  List<Map<String, dynamic>> resultados = [];
  String seccion = 'clientes';
  String consulta = '';
  String? mensaje;
  bool busy = false;
  bool _disposed = false;
  int page = 0;
  int totalPaginas = 0;
  bool permite(String permiso) => permisos[permiso] == true;

  Future<void> cargarPermisos() => ejecutar(() async {
    permisos = Map<String, dynamic>.from(
      await api.gestion(accion: 'permisos', accessToken: readToken()) as Map,
    );
  });

  Future<void> buscar({int pagina = 0}) => ejecutar(() async {
    final filtro = <String, dynamic>{'page': pagina, 'size': 10};
    // Los filtros son explícitos; nunca se construyen consultas SQL en el cliente.
    if (consulta.trim().isNotEmpty) {
      filtro[seccion == 'cuentas'
          ? 'clienteId'
          : 'correo'] = seccion == 'cuentas'
          ? int.tryParse(consulta.trim())
          : consulta.trim();
      if (seccion == 'cuentas' && filtro['clienteId'] == null) {
        mensaje = 'El identificador del cliente debe ser un entero positivo.';
        return;
      }
    }
    final datos = Map<String, dynamic>.from(
      await api.gestion(
        accion: seccion,
        accessToken: readToken(),
        datos: filtro,
      ) as Map,
    );
    resultados = (datos['contenido'] as List? ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    page = pagina;
    totalPaginas = (datos['totalPaginas'] as num?)?.toInt() ?? 0;
    detalle = null;
  });

  Future<void> seleccionar(Map<String, dynamic> fila) => ejecutar(() async {
    detalle = seccion == 'usuarios'
        ? Map.of(fila)
        : Map<String, dynamic>.from(
            await api.gestion(
              accion: 'cliente',
              accessToken: readToken(),
              datos: {'id': fila['clienteId']},
            ) as Map,
          );
  });

  Future<void> ejecutar(Future<void> Function() trabajo) async {
    if (busy || _disposed) return;
    busy = true;
    mensaje = null;
    notifyListeners();
    try {
      await trabajo();
    } on GpagoApiException catch (e) {
      if (_disposed) return;
      if (e.statusCode == 401) onUnauthorized();
      mensaje = e.statusCode == 403
          ? 'No tienes permiso para esta acción.'
          : e.statusCode == 409
          ? 'La información cambió o la operación ya existe. Actualiza antes de continuar.'
          : e.statusCode == 422
          ? 'No se puede realizar la operación con estos datos.'
          : 'No fue posible completar la solicitud. Intenta de nuevo más tarde.';
    } finally {
      busy = false;
      if (!_disposed) notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    resultados.clear();
    detalle = null;
    permisos.clear();
    super.dispose();
  }
}
