class ComprobanteHistorialDto {
  const ComprobanteHistorialDto({
    required this.id,
    required this.cuentaId,
    required this.idServicio,
    required this.servicio,
    required this.idProducto,
    required this.producto,
    required this.monto,
    required this.estado,
    required this.referenciaInternaUpc,
    required this.folioProveedorIdTx,
    required this.creadoEn,
    required this.capturadoEn,
    this.referenciaEnmascarada,
    this.tipoDocumento,
    this.leyenda,
    this.requiereRevisionManual = false,
    this.actualizadoEn,
    this.leyendaProducto,
    this.codigoProveedor,
  });

  final String id;
  final int cuentaId;
  final int idServicio;
  final String? servicio;
  final int idProducto;
  final String? producto;
  final double monto;
  final String estado;
  final String referenciaInternaUpc;
  final String? folioProveedorIdTx;
  final DateTime? creadoEn;
  final DateTime? capturadoEn;

  /// Solo los últimos 4 caracteres; la referencia completa nunca llega al cliente.
  final String? referenciaEnmascarada;
  final String? tipoDocumento;
  final String? leyenda;
  final bool requiereRevisionManual;
  final DateTime? actualizadoEn;
  final String? leyendaProducto;
  final String? codigoProveedor;

  String get estadoNormalizado => estado.trim().toUpperCase();
  bool get esCapturada => estadoNormalizado == 'CAPTURED';
  bool get esRechazada => estadoNormalizado == 'FAILED';
  bool get esPendiente =>
      estadoNormalizado == 'UNKNOWN' ||
      estadoNormalizado == 'RESERVED' ||
      estadoNormalizado == 'PROCESSING';

  /// Etiqueta corta del estado (texto, además del icono y el color).
  String get etiquetaEstado => switch (estadoNormalizado) {
    'CAPTURED' => 'Pago confirmado',
    'FAILED' => 'Rechazada',
    'UNKNOWN' => 'Pendiente de confirmación',
    'RESERVED' || 'PROCESSING' => 'En proceso',
    _ => 'Estado no reconocido',
  };

  /// Leyenda del documento derivada del estado persistido (el servidor la envía; este es el respaldo).
  String get leyendaVisible {
    if (esCapturada) return 'Comprobante de pago';
    final l = leyenda?.trim();
    if (l != null && l.isNotEmpty) return l;
    return switch (estadoNormalizado) {
      'FAILED' => 'Constancia de intento — no acredita un pago',
      'UNKNOWN' =>
        'Operación pendiente de confirmación — no acredita un pago confirmado',
      'RESERVED' ||
      'PROCESSING' => 'Operación en proceso — no acredita un pago confirmado',
      _ => 'Estado no reconocido — no acredita un pago',
    };
  }

  String get tituloDocumento => esCapturada
      ? 'Comprobante de pago'
      : esRechazada
      ? 'Constancia de intento'
      : 'Operación pendiente';

  String get nombreProductoVisible =>
      (producto != null && producto!.trim().isNotEmpty)
      ? producto!.trim()
      : 'Producto #$idProducto';

  String get nombreServicioVisible =>
      (servicio != null && servicio!.trim().isNotEmpty)
      ? servicio!.trim()
      : 'Servicio #$idServicio';

  /// Folio externo reportado por GestoPago (`id_tx`); nunca se fabrica si viene nulo.
  String? get folioExternoDisponible =>
      (folioProveedorIdTx != null && folioProveedorIdTx!.trim().isNotEmpty)
      ? folioProveedorIdTx!.trim()
      : null;

  DateTime? get fechaVisible => esCapturada ? (capturadoEn ?? creadoEn) : creadoEn;

  factory ComprobanteHistorialDto.fromJson(Map<String, dynamic> json) {
    return ComprobanteHistorialDto(
      id: json['id']?.toString() ?? '',
      cuentaId: (json['cuentaId'] as num?)?.toInt() ?? 0,
      idServicio: (json['idServicio'] as num?)?.toInt() ?? 0,
      servicio: json['servicio']?.toString(),
      idProducto: (json['idProducto'] as num?)?.toInt() ?? 0,
      producto: json['producto']?.toString(),
      monto: (json['monto'] as num?)?.toDouble() ?? 0.0,
      estado: json['estado']?.toString() ?? '',
      referenciaInternaUpc: json['referenciaInternaUpc']?.toString() ?? '',
      leyendaProducto: json['leyendaProducto']?.toString(),
      codigoProveedor: json['codigoProveedor']?.toString(),
      folioProveedorIdTx: json['folioProveedorIdTx']?.toString(),
      creadoEn: json['creadoEn'] != null
          ? DateTime.tryParse(json['creadoEn'].toString())
          : null,
      capturadoEn: json['capturadoEn'] != null
          ? DateTime.tryParse(json['capturadoEn'].toString())
          : null,
      referenciaEnmascarada: json['referenciaEnmascarada']?.toString(),
      tipoDocumento: json['tipoDocumento']?.toString(),
      leyenda: json['leyenda']?.toString(),
      requiereRevisionManual: json['requiereRevisionManual'] == true,
      actualizadoEn: json['actualizadoEn'] != null
          ? DateTime.tryParse(json['actualizadoEn'].toString())
          : null,
    );
  }
}

class PaginaHistorialDto {
  const PaginaHistorialDto({
    required this.contenido,
    required this.page,
    required this.size,
    required this.totalElementos,
    required this.totalPaginas,
  });

  final List<ComprobanteHistorialDto> contenido;
  final int page;
  final int size;
  final int totalElementos;
  final int totalPaginas;

  factory PaginaHistorialDto.fromJson(Map<String, dynamic> json) {
    final rawList = (json['contenido'] as List<dynamic>?) ?? const [];
    // Se conservan todos los estados que entrega el servidor (propios del usuario).
    final operaciones = rawList
        .whereType<Map<String, dynamic>>()
        .map(ComprobanteHistorialDto.fromJson)
        .toList();
    return PaginaHistorialDto(
      contenido: operaciones,
      page: (json['page'] as num?)?.toInt() ?? 0,
      size: (json['size'] as num?)?.toInt() ?? 10,
      totalElementos: (json['totalElementos'] as num?)?.toInt() ?? 0,
      totalPaginas: (json['totalPaginas'] as num?)?.toInt() ?? 0,
    );
  }
}
