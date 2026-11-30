import 'package:flutter/foundation.dart';
import '../models/auth_models.dart';
import '../models/history_models.dart';
import '../services/gpago_api_client.dart';

/// Filtro de estado del historial; `apiValue` es el valor que acepta el servidor (null = todas).
enum FiltroEstadoHistorial {
  todas('Todas', null),
  pagadas('Pagadas', 'CAPTURED'),
  rechazadas('Rechazadas', 'FAILED'),
  pendientes('Pendientes', 'PENDIENTE');

  const FiltroEstadoHistorial(this.etiqueta, this.apiValue);
  final String etiqueta;
  final String? apiValue;
}

class HistoryController extends ChangeNotifier {
  HistoryController({required GpagoApiClient apiClient, this.pageSize = 10})
    : _api = apiClient;

  final GpagoApiClient _api;
  final int pageSize;

  bool _isLoading = false;
  bool _hasLoadedOnce = false;
  bool _isLoadingDetail = false;
  int _currentPage = 0;
  int _totalElementos = 0;
  int _totalPaginas = 0;
  List<ComprobanteHistorialDto> _items = const [];
  ComprobanteHistorialDto? _selectedDetail;
  GpagoApiException? _error;
  GpagoApiException? _detailError;
  String _searchQuery = '';
  FiltroEstadoHistorial _filtroEstado = FiltroEstadoHistorial.todas;
  DateTime? _desde;
  DateTime? _hasta;

  bool get isLoading => _isLoading;
  bool get hasLoadedOnce => _hasLoadedOnce;
  bool get isLoadingDetail => _isLoadingDetail;
  int get currentPage => _currentPage;
  int get totalElementos => _totalElementos;
  int get totalPaginas => _totalPaginas;
  List<ComprobanteHistorialDto> get items => _items;
  ComprobanteHistorialDto? get selectedDetail => _selectedDetail;
  GpagoApiException? get error => _error;
  GpagoApiException? get detailError => _detailError;

  String get searchQuery => _searchQuery;
  FiltroEstadoHistorial get filtroEstado => _filtroEstado;
  DateTime? get desde => _desde;
  DateTime? get hasta => _hasta;

  static String _fechaApi(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  /// Cambia filtros; el llamador debe recargar desde la página 0 con [cargarPagina].
  /// Devuelve false si el rango de fechas es inválido (desde posterior a hasta).
  bool aplicarFiltros({
    required FiltroEstadoHistorial estado,
    DateTime? desde,
    DateTime? hasta,
  }) {
    if (desde != null && hasta != null && desde.isAfter(hasta)) return false;
    _filtroEstado = estado;
    _desde = desde;
    _hasta = hasta;
    notifyListeners();
    return true;
  }

  /// Filtro local sobre la página cargada (producto, servicio, folio o monto).
  List<ComprobanteHistorialDto> get itemsFiltrados {
    final q = _searchQuery.trim().toLowerCase();
    if (q.isEmpty) return _items;
    return _items.where((c) {
      return c.nombreProductoVisible.toLowerCase().contains(q) ||
          c.nombreServicioVisible.toLowerCase().contains(q) ||
          (c.folioExternoDisponible ?? '').toLowerCase().contains(q) ||
          c.monto.toStringAsFixed(2).contains(q);
    }).toList();
  }

  void actualizarBusqueda(String query) {
    if (_searchQuery == query) return;
    _searchQuery = query;
    notifyListeners();
  }

  bool get hasPreviousPage => _currentPage > 0;
  bool get hasNextPage =>
      _totalPaginas > 0 && (_currentPage + 1) < _totalPaginas;

  Future<void> cargarPagina({
    required String accessToken,
    required int page,
    required Future<void> Function(GpagoApiException) onUnauthorized,
  }) async {
    if (_isLoading || page < 0) return;
    _isLoading = true;
    _error = null;
    notifyListeners();
    try {
      final result = await _api.consultarHistorialPagos(
        accessToken: accessToken,
        page: page,
        size: pageSize,
        estado: _filtroEstado.apiValue,
        desde: _desde != null ? _fechaApi(_desde!) : null,
        hasta: _hasta != null ? _fechaApi(_hasta!) : null,
      );
      _items = result.contenido;
      _currentPage = result.page;
      _totalElementos = result.totalElementos;
      _totalPaginas = result.totalPaginas;
      _hasLoadedOnce = true;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        limpiar();
        await onUnauthorized(ex);
        return;
      }
      _error = ex;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> cargarDetalle({
    required String accessToken,
    required String pagoId,
    required Future<void> Function(GpagoApiException) onUnauthorized,
  }) async {
    if (_isLoadingDetail) return;
    _isLoadingDetail = true;
    _detailError = null;
    _selectedDetail = null;
    notifyListeners();
    try {
      final detalle = await _api.consultarDetalleHistorialPago(
        accessToken: accessToken,
        pagoId: pagoId,
      );
      _selectedDetail = detalle;
    } on GpagoApiException catch (ex) {
      if (ex.esNoAutenticado) {
        limpiar();
        await onUnauthorized(ex);
        return;
      }
      _detailError = ex;
    } finally {
      _isLoadingDetail = false;
      notifyListeners();
    }
  }

  void limpiar() {
    _isLoading = false;
    _hasLoadedOnce = false;
    _isLoadingDetail = false;
    _currentPage = 0;
    _totalElementos = 0;
    _totalPaginas = 0;
    _items = const [];
    _selectedDetail = null;
    _error = null;
    _detailError = null;
    _searchQuery = '';
    _filtroEstado = FiltroEstadoHistorial.todas;
    _desde = null;
    _hasta = null;
    notifyListeners();
  }
}
