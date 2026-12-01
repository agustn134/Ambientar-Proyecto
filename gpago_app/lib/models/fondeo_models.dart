/// DTOs del fondeo administrativo de demostración (solo EJECUTIVO con permiso
/// explícito). Estos abonos son dinero ficticio de aula: nunca representan un
/// depósito bancario verificado ni fondean GestoPago real. El cliente jamás
/// calcula ni envía el saldo resultante: siempre lo determina el servidor.
class ResumenClienteFondeoDto {
  const ResumenClienteFondeoDto({
    required this.clienteId,
    required this.nombre,
    this.segundoNombre,
    this.apellidoPaterno,
    this.apellidoMaterno,
    this.correo,
    required this.estatus,
  });

  final int clienteId;
  final String nombre;
  final String? segundoNombre;
  final String? apellidoPaterno;
  final String? apellidoMaterno;
  final String? correo;
  final String estatus;

  String get nombreCompleto => [
    nombre,
    segundoNombre,
    apellidoPaterno,
    apellidoMaterno,
  ].where((p) => p != null && p.trim().isNotEmpty).join(' ');

  factory ResumenClienteFondeoDto.fromJson(Map<String, dynamic> json) {
    return ResumenClienteFondeoDto(
      clienteId: (json['clienteId'] as num).toInt(),
      nombre: json['nombre']?.toString() ?? '',
      segundoNombre: json['segundoNombre']?.toString(),
      apellidoPaterno: json['apellidoPaterno']?.toString(),
      apellidoMaterno: json['apellidoMaterno']?.toString(),
      correo: json['correo']?.toString(),
      estatus: json['estatus']?.toString() ?? '',
    );
  }
}

class PaginaClientesFondeoDto {
  const PaginaClientesFondeoDto({
    required this.contenido,
    required this.page,
    required this.size,
    required this.totalElementos,
    required this.totalPaginas,
  });

  final List<ResumenClienteFondeoDto> contenido;
  final int page;
  final int size;
  final int totalElementos;
  final int totalPaginas;

  factory PaginaClientesFondeoDto.fromJson(Map<String, dynamic> json) {
    final lista = (json['contenido'] as List? ?? const [])
        .map((e) => ResumenClienteFondeoDto.fromJson(e as Map<String, dynamic>))
        .toList();
    return PaginaClientesFondeoDto(
      contenido: lista,
      page: (json['page'] as num?)?.toInt() ?? 0,
      size: (json['size'] as num?)?.toInt() ?? lista.length,
      totalElementos: (json['totalElementos'] as num?)?.toInt() ?? lista.length,
      totalPaginas: (json['totalPaginas'] as num?)?.toInt() ?? 1,
    );
  }
}

class CuentaFondeoDto {
  const CuentaFondeoDto({
    required this.cuentaId,
    required this.numeroCuenta,
    required this.clienteId,
    required this.saldo,
    required this.estatus,
  });

  final int cuentaId;
  final String numeroCuenta;
  final int clienteId;
  final double saldo;
  final String estatus;

  bool get activa => estatus.toUpperCase() == 'ACTIVA';

  factory CuentaFondeoDto.fromJson(Map<String, dynamic> json) {
    return CuentaFondeoDto(
      cuentaId: (json['cuentaId'] as num).toInt(),
      numeroCuenta: json['numeroCuenta']?.toString() ?? '',
      clienteId: (json['clienteId'] as num).toInt(),
      saldo: (json['saldo'] as num).toDouble(),
      estatus: json['estatus']?.toString() ?? '',
    );
  }
}

/// Solicitud de abono: el servidor recalcula y persiste todo; aquí solo viaja
/// lo que el ejecutivo capturó.
class SolicitudAbonoDemoDto {
  const SolicitudAbonoDemoDto({
    required this.cuentaId,
    required this.monto,
    required this.motivo,
    this.referencia,
  });

  final int cuentaId;
  final double monto;
  final String motivo;
  final String? referencia;

  Map<String, dynamic> toJson() {
    final ref = referencia?.trim();
    return {
      'cuentaId': cuentaId,
      'monto': double.parse(monto.toStringAsFixed(2)),
      'motivo': motivo.trim(),
      if (ref != null && ref.isNotEmpty) 'referencia': ref,
    };
  }
}

/// Constancia de un abono ya registrado. `saldoDisponible` y
/// `referenciaEnmascarada` siempre vienen del servidor; nunca se recalculan
/// ni se completan en el cliente.
class AbonoDemoDto {
  const AbonoDemoDto({
    required this.folio,
    required this.cuentaId,
    required this.monto,
    required this.motivo,
    this.referenciaEnmascarada,
    required this.origen,
    this.creadoEnServidor,
    required this.saldoDisponible,
    required this.leyenda,
  });

  final String folio;
  final int cuentaId;
  final double monto;
  final String motivo;
  final String? referenciaEnmascarada;
  final String origen;
  final DateTime? creadoEnServidor;
  final double saldoDisponible;
  final String leyenda;

  factory AbonoDemoDto.fromJson(Map<String, dynamic> json) {
    return AbonoDemoDto(
      folio: json['folio']?.toString() ?? '',
      cuentaId: (json['cuentaId'] as num).toInt(),
      monto: (json['monto'] as num).toDouble(),
      motivo: json['motivo']?.toString() ?? '',
      referenciaEnmascarada: json['referenciaEnmascarada']?.toString(),
      origen: json['origen']?.toString() ?? 'DEMOSTRACION',
      creadoEnServidor: DateTime.tryParse(
        json['creadoEnServidor']?.toString() ?? '',
      ),
      saldoDisponible: (json['saldoDisponible'] as num).toDouble(),
      leyenda: json['leyenda']?.toString() ?? '',
    );
  }
}

/// Vista del cliente sobre su propio abono: sin datos del ejecutivo que lo
/// registró ni de otras cuentas.
class AbonoClienteDemoDto {
  const AbonoClienteDemoDto({
    required this.folio,
    required this.cuentaId,
    required this.monto,
    required this.motivo,
    this.referenciaEnmascarada,
    required this.origen,
    this.creadoEnServidor,
    required this.leyenda,
  });

  final String folio;
  final int cuentaId;
  final double monto;
  final String motivo;
  final String? referenciaEnmascarada;
  final String origen;
  final DateTime? creadoEnServidor;
  final String leyenda;

  factory AbonoClienteDemoDto.fromJson(Map<String, dynamic> json) {
    return AbonoClienteDemoDto(
      folio: json['folio']?.toString() ?? '',
      cuentaId: (json['cuentaId'] as num).toInt(),
      monto: (json['monto'] as num).toDouble(),
      motivo: json['motivo']?.toString() ?? '',
      referenciaEnmascarada: json['referenciaEnmascarada']?.toString(),
      origen: json['origen']?.toString() ?? 'DEMOSTRACION',
      creadoEnServidor: DateTime.tryParse(
        json['creadoEnServidor']?.toString() ?? '',
      ),
      leyenda: json['leyenda']?.toString() ?? '',
    );
  }
}

class PaginaAbonosClienteDto {
  const PaginaAbonosClienteDto({
    required this.contenido,
    required this.page,
    required this.totalPaginas,
  });

  final List<AbonoClienteDemoDto> contenido;
  final int page;
  final int totalPaginas;

  factory PaginaAbonosClienteDto.fromJson(Map<String, dynamic> json) {
    final lista = (json['contenido'] as List? ?? const [])
        .map((e) => AbonoClienteDemoDto.fromJson(e as Map<String, dynamic>))
        .toList();
    return PaginaAbonosClienteDto(
      contenido: lista,
      page: (json['page'] as num?)?.toInt() ?? 0,
      totalPaginas: (json['totalPaginas'] as num?)?.toInt() ?? 1,
    );
  }
}
