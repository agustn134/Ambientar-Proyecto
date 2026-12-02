import 'gpago_money.dart';

/// Campos del formulario de registro. `apiKey` es la ruta exacta que usa el
/// backend en `errores[].campo` y en el JSON de `POST /clientes`.
/// `paso` es la sección del formulario donde vive el campo.
enum RegistroCampo {
  nombre('nombre', 0),
  segundoNombre('segundoNombre', 0),
  apellidoPaterno('apellidoPaterno', 0),
  apellidoMaterno('apellidoMaterno', 0),
  fechaNacimiento('fechaNacimiento', 1),
  curp('curp', 2),
  rfc('rfc', 2),
  sexoId('sexoId', 1),
  nacionalidadId('nacionalidadId', 1),
  estadoCivilId('estadoCivilId', 1),
  estadoNacimiento('',1),
  correoElectronico('correoElectronico', 4),
  telefonoMovil('telefonoMovil', 4),
  telefonoAlternativo('telefonoAlternativo', 4),
  paisId('domicilio.paisId', 3),
  codigoPostal('domicilio.codigoPostal', 3),
  asentamientoId('domicilio.asentamientoId', 3),
  calle('domicilio.calle', 3),
  numeroExterior('domicilio.numeroExterior', 3),
  numeroInterior('domicilio.numeroInterior', 3),
  ocupacion('informacionLaboral.ocupacion', 5),

  /// Solo existe en el cliente: rango de referencia según la ocupación.
  rangoIngreso('', 5),
  empresa('informacionLaboral.empresa', 5),
  ingresoMensual('informacionLaboral.ingresoMensual', 5),
  password('password', 6),

  /// Solo existe en el cliente: nunca se envía al servidor.
  confirmacionPassword('', 6);

  const RegistroCampo(this.apiKey, this.paso);

  final String apiKey;
  final int paso;

  bool get esSoloCliente => apiKey.isEmpty;

  /// Devuelve el campo que corresponde a una ruta de error del servidor.
  static RegistroCampo? desdeApi(String ruta) {
    for (final campo in RegistroCampo.values) {
      if (!campo.esSoloCliente && campo.apiKey == ruta) return campo;
    }
    return null;
  }

  static List<RegistroCampo> delPaso(int paso) =>
      RegistroCampo.values.where((c) => c.paso == paso).toList();
}

/// Catálogos públicos consultados durante el registro.
enum CatalogoRegistro {
  sexos('/catalogos/sexos'),
  nacionalidades('/catalogos/nacionalidades'),
  estadosCiviles('/catalogos/estados-civiles'),
  paises('/catalogos/paises'),
  entidadesNacimiento('/catalogos/entidades-nacimiento'),
  ocupaciones('/catalogos/ocupaciones');

  const CatalogoRegistro(this.ruta);

  final String ruta;
}

/// Elemento de un catálogo (`GET /catalogos/sexos`, etc.): `{id, descripcion}`.
class OpcionCatalogoDto {
  const OpcionCatalogoDto({required this.id, required this.descripcion});

  final int id;
  final String descripcion;

  factory OpcionCatalogoDto.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    final descripcion = json['descripcion'];
    if (id is! int || descripcion is! String) {
      throw const FormatException('Opción de catálogo inválida');
    }
    return OpcionCatalogoDto(id: id, descripcion: descripcion);
  }
}

/// Asentamiento devuelto por `POST /catalogos/codigos-postales/consultar`.
class AsentamientoDto {
  const AsentamientoDto({
    required this.id,
    required this.codigoPostal,
    required this.colonia,
    required this.tipo,
    required this.municipio,
    required this.estado,
  });

  final int id;
  final String codigoPostal;
  final String colonia;
  final String tipo;
  final String municipio;
  final String estado;

  factory AsentamientoDto.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    final cp = json['codigoPostal'];
    final colonia = json['colonia'];
    if (id is! int || cp is! String || colonia is! String) {
      throw const FormatException('Asentamiento inválido');
    }
    return AsentamientoDto(
      id: id,
      codigoPostal: cp,
      colonia: colonia,
      tipo: json['tipo']?.toString() ?? '',
      municipio: json['municipio']?.toString() ?? '',
      estado: json['estado']?.toString() ?? '',
    );
  }

  /// Texto para elegir en la lista: colonia y tipo.
  String get etiqueta => tipo.isEmpty ? colonia : '$colonia ($tipo)';

  /// Municipio y estado que el servidor asociará al asentamiento.
  String get ubicacion => [municipio, estado].where((s) => s.isNotEmpty).join(', ');
}

/// Cuerpo de `POST /clientes`. Los valores llegan ya normalizados.
///
/// Los opcionales vacíos son `null` y NO se serializan: el backend rechaza
/// una cadena vacía en `segundoNombre` y `telefonoAlternativo` (tamaño mínimo
/// y patrón) y trata `numeroInterior` ausente como sin valor.
/// La confirmación de contraseña no forma parte de este DTO.
class RegistroClienteRequestDto {
  const RegistroClienteRequestDto({
    required this.nombre,
    this.segundoNombre,
    required this.apellidoPaterno,
    required this.apellidoMaterno,
    required this.fechaNacimiento,
    required this.curp,
    required this.rfc,
    required this.sexoId,
    required this.nacionalidadId,
    required this.estadoCivilId,
    required this.correoElectronico,
    required this.telefonoMovil,
    this.telefonoAlternativo,
    required this.domicilio,
    required this.informacionLaboral,
    required this.password,
  });

  final String nombre;
  final String? segundoNombre;
  final String apellidoPaterno;
  final String apellidoMaterno;

  /// Fecha real `YYYY-MM-DD`, sin hora (el backend rechaza otro formato).
  final String fechaNacimiento;
  final String curp;
  final String rfc;
  final int sexoId;
  final int nacionalidadId;
  final int estadoCivilId;
  final String correoElectronico;
  final String telefonoMovil;
  final String? telefonoAlternativo;
  final DomicilioRegistroDto domicilio;
  final LaboralRegistroDto informacionLaboral;

  /// Se envía tal como se escribió: sin recortar ni normalizar.
  final String password;

  Map<String, dynamic> toJson() => {
    'nombre': nombre,
    if (segundoNombre != null) 'segundoNombre': segundoNombre,
    'apellidoPaterno': apellidoPaterno,
    'apellidoMaterno': apellidoMaterno,
    'fechaNacimiento': fechaNacimiento,
    'curp': curp,
    'rfc': rfc,
    'sexoId': sexoId,
    'nacionalidadId': nacionalidadId,
    'estadoCivilId': estadoCivilId,
    'correoElectronico': correoElectronico,
    'telefonoMovil': telefonoMovil,
    if (telefonoAlternativo != null) 'telefonoAlternativo': telefonoAlternativo,
    'domicilio': domicilio.toJson(),
    'informacionLaboral': informacionLaboral.toJson(),
    'password': password,
  };

  /// Nunca incluye datos personales ni la contraseña.
  @override
  String toString() => 'RegistroClienteRequestDto(datos protegidos)';
}

class DomicilioRegistroDto {
  const DomicilioRegistroDto({
    required this.calle,
    required this.numeroExterior,
    this.numeroInterior,
    required this.asentamientoId,
    required this.codigoPostal,
    required this.paisId,
  });

  final String calle;
  final String numeroExterior;
  final String? numeroInterior;
  final int asentamientoId;
  final String codigoPostal;
  final int paisId;

  Map<String, dynamic> toJson() => {
    'calle': calle,
    'numeroExterior': numeroExterior,
    if (numeroInterior != null) 'numeroInterior': numeroInterior,
    'asentamientoId': asentamientoId,
    'codigoPostal': codigoPostal,
    'paisId': paisId,
  };
}

class LaboralRegistroDto {
  const LaboralRegistroDto({
    required this.ocupacion,
    required this.empresa,
    required this.ingresoMensual,
  });

  final String ocupacion;
  final String empresa;

  /// Importe en centavos enteros (hasta 13 enteros y 2 decimales).
  final GpagoMoney ingresoMensual;

  Map<String, dynamic> toJson() => {
    'ocupacion': ocupacion,
    'empresa': empresa,
    // El backend exige un número JSON (no texto). Con ≤15 cifras
    // significativas, `double.parse` del decimal exacto se imprime con los
    // mismos dígitos, sin ruido de punto flotante.
    'ingresoMensual': double.parse(ingresoMensual.plano),
  };
}

/// Datos mínimos de la respuesta `201` de `POST /clientes`. El análisis es
/// tolerante: el éxito lo decide el estado HTTP, no la forma del cuerpo.
class RegistroClienteResponseDto {
  const RegistroClienteResponseDto({this.clienteId, this.estatus, this.correo});

  final int? clienteId;
  final String? estatus;
  final String? correo;

  factory RegistroClienteResponseDto.fromJson(dynamic datos) {
    if (datos is! Map<String, dynamic>) return const RegistroClienteResponseDto();
    final usuario = datos['usuario'];
    final id = datos['clienteId'];
    return RegistroClienteResponseDto(
      clienteId: id is int ? id : null,
      estatus: datos['estatus'] is String ? datos['estatus'] as String : null,
      correo: usuario is Map<String, dynamic> && usuario['correo'] is String
          ? usuario['correo'] as String
          : null,
    );
  }
}

/// Valor que la pantalla de registro devuelve al login tras un alta exitosa.
/// Solo lleva el correo para que el login lo muestre; no hay contraseña.
class RegistroExitoso {
  const RegistroExitoso({this.correo});

  final String? correo;
}
