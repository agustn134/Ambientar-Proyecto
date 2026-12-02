import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../controllers/registro_controller.dart';
import '../models/gpago_error_info.dart';
import '../models/registro_models.dart';
import '../services/gpago_api_client.dart';
import '../theme/gpago_theme.dart';
import '../models/registro_ingresos.dart';
import '../validation/captura_filtros.dart';
import '../validation/registro_validators.dart';
import '../widgets/gpago_form_fields.dart';

const List<String> _titulosPaso = [
  'Nombres',
  'Nacimiento y nacionalidad',
  'CURP y RFC',
  'Domicilio',
  'Contacto',
  'Ocupación',
  'Seguridad y revisión',
];

/// Formulario de "Crear cuenta" en siete pasos. Al terminar con éxito se
/// cierra devolviendo un [RegistroExitoso] para que el login lo confirme.
class RegistroScreen extends StatefulWidget {
  const RegistroScreen({super.key, this.apiClient, this.controller})
    : assert(apiClient != null || controller != null);

  final GpagoApiClient? apiClient;

  /// Solo para pruebas: un controlador ya construido (no se destruye aquí).
  final RegistroController? controller;

  @override
  State<RegistroScreen> createState() => _RegistroScreenState();
}

class _RegistroScreenState extends State<RegistroScreen> {
  late final RegistroController _ctrl;
  late final bool _poseeControlador;
  final ScrollController _scroll = ScrollController();
  final Map<RegistroCampo, FocusNode> _nodos = {};
  bool _cerradoConExito = false;

  @override
  void initState() {
    super.initState();
    _poseeControlador = widget.controller == null;
    _ctrl =
        widget.controller ?? RegistroController(apiClient: widget.apiClient!);
    _ctrl.addListener(_alCambiarControlador);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _ctrl.cargarCatalogos();
      if (mounted && _ctrl.esEdicion) _ctrl.reintentarAsentamientos();
    });
  }

  @override
  void dispose() {
    _ctrl.removeListener(_alCambiarControlador);
    for (final n in _nodos.values) {
      n.dispose();
    }
    _scroll.dispose();
    if (_poseeControlador) _ctrl.dispose();
    super.dispose();
  }

  FocusNode _nodo(RegistroCampo campo) =>
      _nodos.putIfAbsent(campo, () => FocusNode(debugLabel: campo.name));

  void _alCambiarControlador() {
    if (_ctrl.exitoso && !_cerradoConExito) {
      _cerradoConExito = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) Navigator.of(context).pop(_ctrl.resultado);
      });
    }
  }

  // ── Navegación y foco ──────────────────────────────────────────────────

  void _enfocar(RegistroCampo campo) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final nodo = _nodo(campo);
      nodo.requestFocus();
      final contexto = nodo.context;
      if (contexto != null) {
        Scrollable.ensureVisible(
          contexto,
          alignment: 0.15,
          duration: const Duration(milliseconds: 200),
        );
      }
    });
  }

  void _subir() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          0,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _continuar() async {
    final invalido = await _ctrl.avanzar();
    if (invalido != null) {
      _enfocar(invalido);
    } else {
      _subir();
    }
  }

  void _atras() {
    _ctrl.anterior();
    _subir();
  }

  Future<void> _enviar() async {
    final campo = await _ctrl.enviar();
    if (!mounted) return;
    if (campo != null) {
      _enfocar(campo);
    } else if (_ctrl.errorGeneral != null) {
      _subir();
    }
  }

  void _manejarRetroceso() {
    if (_ctrl.enviando) return;
    if (_ctrl.paso > 0) {
      _atras();
    } else {
      _pedirSalida();
    }
  }

  Future<void> _pedirSalida() async {
    if (_ctrl.enviando) return;
    if (!_ctrl.hayCambios) {
      Navigator.of(context).pop();
      return;
    }
    final salir = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('¿Salir del registro?'),
        content: const Text(
          'Se perderán los datos que capturaste. No se guardan en tu dispositivo.',
        ),
        actions: [
          TextButton(
            key: const Key('registro_seguir_editando_button'),
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Seguir editando'),
          ),
          TextButton(
            key: const Key('registro_descartar_button'),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Salir y descartar'),
          ),
        ],
      ),
    );
    if (salir == true && mounted) Navigator.of(context).pop();
  }

  // ── Construcción ───────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (context, _) {
        return PopScope(
          canPop: !_ctrl.hayCambios,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) _manejarRetroceso();
          },
          child: Scaffold(
            appBar: AppBar(
              leading: IconButton(
                key: const Key('registro_close_button'),
                tooltip: 'Cancelar registro',
                icon: const Icon(Icons.close_rounded),
                onPressed: _pedirSalida,
              ),
              title: Semantics(
                header: true,
                child: Text(
                  _ctrl.esEdicion ? 'Editar cliente' : 'Crear cuenta',
                ),
              ),
            ),
            body: SafeArea(
              child: SingleChildScrollView(
                controller: _scroll,
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 720),
                    child: FocusTraversalGroup(
                      policy: OrderedTraversalPolicy(),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _IndicadorPaso(paso: _ctrl.paso),
                          const SizedBox(height: 16),
                          if (_ctrl.errorGeneral != null) ...[
                            _BannerRegistro(
                              info: _ctrl.errorGeneral!,
                              onIrAlLogin: _pedirSalida,
                            ),
                            const SizedBox(height: 16),
                          ],
                          ..._contenidoDelPaso(),
                          const SizedBox(height: 8),
                          _Botones(
                            edicion: _ctrl.esEdicion,
                            paso: _ctrl.paso,
                            enviando: _ctrl.enviando || _ctrl.verificandoCorreo,
                            onContinuar: _continuar,
                            onEnviar: _enviar,
                            onAtras: _atras,
                            onCancelar: _pedirSalida,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  List<Widget> _contenidoDelPaso() => switch (_ctrl.paso) {
    0 => _pasoDatosPersonales(),
    1 => _pasoNacimiento(),
    2 => _pasoIdentificadores(),
    3 => _pasoContactoYDomicilio(),
    4 => _pasoContacto(),
    5 => _pasoLaboralYSeguridad(),
    _ => _pasoSeguridad(),
  };

  // ── Paso 1: datos personales ───────────────────────────────────────────

  List<Widget> _pasoDatosPersonales() => [
    if (!_ctrl.esEdicion) ...[
      const Text(
        'Necesitarás tus datos personales, entidad de nacimiento, CURP y RFC, domicilio con código postal, correo, teléfono y ocupación.',
        style: GpagoTokens.helpStyle,
      ),
      const SizedBox(height: 16),
    ],
    _texto(
      RegistroCampo.nombre,
      'Nombre',
      hint: 'Tu primer nombre',
      capitalizacion: TextCapitalization.words,
      autofill: const [AutofillHints.givenName],
    ),
    _texto(
      RegistroCampo.segundoNombre,
      'Segundo nombre',
      hint: 'Si tienes uno',
      capitalizacion: TextCapitalization.words,
    ),
    _texto(
      RegistroCampo.apellidoPaterno,
      'Apellido paterno',
      capitalizacion: TextCapitalization.words,
      autofill: const [AutofillHints.familyName],
    ),
    _texto(
      RegistroCampo.apellidoMaterno,
      'Apellido materno',
      capitalizacion: TextCapitalization.words,
      ultimo: true,
    ),
  ];
  List<Widget> _pasoNacimiento() => [
    _texto(
      RegistroCampo.fechaNacimiento,
      'Fecha de nacimiento',
      hint: 'AAAA-MM-DD',
      ayuda: 'Formato AAAA-MM-DD. Debes ser mayor de 18 años.',
      teclado: TextInputType.datetime,
      sufijo: IconButton(
        key: const Key('registro_fecha_picker_button'),
        constraints: const BoxConstraints(
          minWidth: GpagoTokens.minTouchTarget,
          minHeight: GpagoTokens.minTouchTarget,
        ),
        tooltip: 'Elegir fecha de nacimiento',
        icon: const Icon(Icons.calendar_month_rounded),
        onPressed: _elegirFecha,
      ),
    ),
    _lista(RegistroCampo.sexoId, CatalogoRegistro.sexos, 'Sexo'),
    _lista(
      RegistroCampo.estadoNacimiento,
      CatalogoRegistro.entidadesNacimiento,
      'Entidad de nacimiento',
    ),
    _lista(
      RegistroCampo.nacionalidadId,
      CatalogoRegistro.nacionalidades,
      'Nacionalidad',
    ),
    _lista(
      RegistroCampo.estadoCivilId,
      CatalogoRegistro.estadosCiviles,
      'Estado civil',
    ),
  ];

  List<Widget> _pasoIdentificadores() => [
    GpagoStatusBanner(
      key: const Key('registro_identificadores_banner'),
      tone: GpagoBannerTone.pending,
      title: 'Revisa tus datos de identificación',
      description: _ctrl.ayudaIdentificadores,
    ),
    const SizedBox(height: 16),
    _texto(
      RegistroCampo.curp,
      'CURP',
      hint: '18 caracteres',
      capitalizacion: TextCapitalization.characters,
      ayuda: '18 caracteres.',
    ),
    _texto(
      RegistroCampo.rfc,
      'RFC',
      hint: '12 o 13 caracteres',
      capitalizacion: TextCapitalization.characters,
      ayuda: '12 o 13 caracteres, con homoclave.',
      ultimo: true,
    ),
  ];
  Future<void> _elegirFecha() async {
    final hoy = DateTime.now();
    final actual = RegistroValidators.parseFecha(
      _ctrl.valor(RegistroCampo.fechaNacimiento),
    );
    var inicial = actual ?? DateTime(hoy.year - 18, hoy.month, hoy.day);
    if (inicial.isAfter(hoy)) inicial = hoy;
    final elegida = await showDatePicker(
      context: context,
      initialDate: inicial,
      firstDate: DateTime(1900),
      lastDate: hoy,
      helpText: 'Fecha de nacimiento',
    );
    if (elegida == null || !mounted) return;
    _ctrl.cambiar(
      RegistroCampo.fechaNacimiento,
      RegistroValidators.formatoFecha(elegida),
    );
    _ctrl.salir(RegistroCampo.fechaNacimiento);
  }

  // ── Paso 2: contacto y domicilio ───────────────────────────────────────

  List<Widget> _pasoContactoYDomicilio() {
    final cp = _ctrl.asentamientos;
    final seleccionado = _ctrl.asentamientoElegido;
    final idActual = int.tryParse(_ctrl.valor(RegistroCampo.asentamientoId));
    AsentamientoDto? valor;
    for (final a in cp.items) {
      if (a.id == idActual) valor = a;
    }
    final cpValido =
        RegistroValidators.codigoPostal(
          _ctrl.valor(RegistroCampo.codigoPostal),
        ) ==
        null;
    return [
      const _EncabezadoSeccion('Domicilio'),
      _lista(RegistroCampo.paisId, CatalogoRegistro.paises, 'País'),
      _texto(
        RegistroCampo.codigoPostal,
        'Código postal',
        hint: '5 dígitos',
        teclado: TextInputType.number,
        ayuda: '5 dígitos. Al escribirlo se cargan las colonias.',
        autofill: const [AutofillHints.postalCode],
      ),
      Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: GpagoDropdownField<AsentamientoDto>(
          key: const Key('registro_asentamientoId_field'),
          etiqueta: 'Colonia o asentamiento',
          valor: valor,
          opciones: cp.items,
          etiquetaDe: (a) => a.etiqueta,
          focusNode: _nodo(RegistroCampo.asentamientoId),
          error: _ctrl.error(RegistroCampo.asentamientoId),
          cargando: cp.cargando,
          errorDeCarga: cp.error?.mensaje,
          onReintentar: _ctrl.reintentarAsentamientos,
          enabled: !_ctrl.enviando,
          ayuda: seleccionado != null
              ? seleccionado.ubicacion
              : (cpValido
                    ? 'Elige tu colonia.'
                    : 'Primero ingresa un código postal de 5 dígitos.'),
          onChanged: (a) {
            _ctrl.cambiar(
              RegistroCampo.asentamientoId,
              a == null ? '' : '${a.id}',
            );
            _ctrl.salir(RegistroCampo.asentamientoId);
          },
        ),
      ),
      _texto(
        RegistroCampo.calle,
        'Calle',
        capitalizacion: TextCapitalization.words,
        autofill: const [AutofillHints.streetAddressLine1],
      ),
      _texto(RegistroCampo.numeroExterior, 'Número exterior'),
      _texto(
        RegistroCampo.numeroInterior,
        'Número interior',
        hint: 'Depto., piso o interior',
        ultimo: true,
      ),
    ];
  }

  List<Widget> _pasoContacto() => [
    _texto(
      RegistroCampo.correoElectronico,
      'Correo electrónico',
      teclado: TextInputType.emailAddress,
      ayuda: 'Verificamos que no esté registrado.',
    ),
    if (_ctrl.verificandoCorreo) const LinearProgressIndicator(),
    _texto(
      RegistroCampo.telefonoMovil,
      'Teléfono móvil',
      teclado: TextInputType.phone,
      ayuda: '10 dígitos, sin espacios.',
    ),
    _texto(
      RegistroCampo.telefonoAlternativo,
      'Teléfono alternativo',
      teclado: TextInputType.phone,
      ayuda: '10 dígitos, sin espacios.',
      ultimo: true,
    ),
  ];
  // ── Paso 3: información laboral y seguridad ────────────────────────────

  List<Widget> _pasoLaboralYSeguridad() => [
    const _EncabezadoSeccion('Información laboral'),
    _ocupacion(),
    _rangoIngreso(),
    _texto(
      RegistroCampo.empresa,
      'Empresa',
      capitalizacion: TextCapitalization.words,
    ),
    _texto(
      RegistroCampo.ingresoMensual,
      'Ingreso mensual (MXN)',
      hint: 'Ej. 12500.50',
      teclado: const TextInputType.numberWithOptions(decimal: true),
      ayuda: _ayudaIngreso(),
      ultimo: true,
    ),
  ];
  List<Widget> _pasoSeguridad() => [
    if (!_ctrl.esEdicion) ...[
      const _EncabezadoSeccion('Seguridad de tu cuenta'),
      Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: GpagoPasswordField(
          key: const Key('registro_password_field'),
          etiqueta: 'Contraseña',
          hint: 'Mínimo 8 caracteres',
          valor: _ctrl.valor(RegistroCampo.password),
          focusNode: _nodo(RegistroCampo.password),
          error: _ctrl.error(RegistroCampo.password),
          enabled: !_ctrl.enviando,
          ayuda: 'Mínimo 8 caracteres con mayúscula, minúscula, número y un carácter especial. Sin espacios. Máximo 72 bytes.',
          onChanged: (v) => _ctrl.cambiar(RegistroCampo.password, v),
          onBlur: () => _ctrl.salir(RegistroCampo.password),
        ),
      ),
      Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: GpagoPasswordField(
          key: const Key('registro_confirmacionPassword_field'),
          etiqueta: 'Confirmar contraseña',
          hint: 'Repite tu contraseña',
          valor: _ctrl.valor(RegistroCampo.confirmacionPassword),
          focusNode: _nodo(RegistroCampo.confirmacionPassword),
          error: _ctrl.error(RegistroCampo.confirmacionPassword),
          enabled: !_ctrl.enviando,
          textInputAction: TextInputAction.done,
          onSubmitted: (_) => _enviar(),
          onChanged: (v) =>
              _ctrl.cambiar(RegistroCampo.confirmacionPassword, v),
          onBlur: () => _ctrl.salir(RegistroCampo.confirmacionPassword),
        ),
      ),
    ],
    Semantics(
      header: true,
      child: const Text('Revisa tus datos', style: GpagoTokens.subtitleStyle),
    ),
    const SizedBox(height: 8),
    ..._revision(),
  ];

  List<Widget> _revision() {
    String v(RegistroCampo c) => RegistroNormalizador.texto(_ctrl.valor(c));
    Widget seccion(String titulo, int paso, List<(String, String)> filas) =>
        _SeccionRevision(
          titulo: titulo,
          paso: paso,
          filas: filas,
          onEditar: _ctrl.irAPaso,
        );
    final domicilio = _ctrl.asentamientoElegido;
    return [
      seccion('Nombres', 0, [
        (
          'Nombre',
          [
            v(RegistroCampo.nombre),
            v(RegistroCampo.segundoNombre),
            v(RegistroCampo.apellidoPaterno),
            v(RegistroCampo.apellidoMaterno),
          ].where((s) => s.isNotEmpty).join(' '),
        ),
      ]),
      seccion('Nacimiento y nacionalidad', 1, [
        ('Fecha de nacimiento', v(RegistroCampo.fechaNacimiento)),
        ('Sexo', _ctrl.descripcionDe(RegistroCampo.sexoId) ?? ''),
        if ((_ctrl.descripcionDe(RegistroCampo.estadoNacimiento) ?? '')
            .isNotEmpty)
          (
            'Entidad de nacimiento',
            _ctrl.descripcionDe(RegistroCampo.estadoNacimiento)!,
          ),
        (
          'Nacionalidad',
          _ctrl.descripcionDe(RegistroCampo.nacionalidadId) ?? '',
        ),
        (
          'Estado civil',
          _ctrl.descripcionDe(RegistroCampo.estadoCivilId) ?? '',
        ),
      ]),
      seccion('CURP y RFC', 2, [
        ('CURP', RegistroNormalizador.curp(v(RegistroCampo.curp))),
        ('RFC', RegistroNormalizador.rfc(v(RegistroCampo.rfc))),
      ]),
      seccion('Domicilio', 3, [
        ('País', _ctrl.descripcionDe(RegistroCampo.paisId) ?? ''),
        (
          'Calle y número',
          '${v(RegistroCampo.calle)} ${v(RegistroCampo.numeroExterior)} ${v(RegistroCampo.numeroInterior)}',
        ),
        ('Código postal', v(RegistroCampo.codigoPostal)),
        ('Colonia', domicilio?.etiqueta ?? ''),
        ('Municipio y estado', domicilio?.ubicacion ?? ''),
      ]),
      seccion('Contacto', 4, [
        (
          'Correo electrónico',
          RegistroNormalizador.correo(v(RegistroCampo.correoElectronico)),
        ),
        ('Teléfono móvil', v(RegistroCampo.telefonoMovil)),
        ('Teléfono alternativo', v(RegistroCampo.telefonoAlternativo)),
      ]),
      seccion('Información laboral', 5, [
        ('Ocupación', v(RegistroCampo.ocupacion)),
        (
          'Rango de ingreso',
          rangoPorId(
                v(RegistroCampo.ocupacion),
                v(RegistroCampo.rangoIngreso),
              )?.etiqueta ??
              '',
        ),
        ('Empresa', v(RegistroCampo.empresa)),
        (
          'Ingreso mensual',
          formatoIngresoMensual(v(RegistroCampo.ingresoMensual)),
        ),
      ]),
      const Text(
        'Revisa tu información antes de crear la cuenta. Antes de cada pago verifica el servicio, la referencia y el importe.',
      ),
    ];
  }
  // ── Ocupación e ingreso ────────────────────────────────────────────────

  Widget _ocupacion() {
    final estado = _ctrl.catalogo(CatalogoRegistro.ocupaciones);
    final actual = _ctrl.valor(RegistroCampo.ocupacion).trim();
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: GpagoDropdownField<String>(
        key: const Key('registro_ocupacion_field'),
        etiqueta: 'Ocupación',
        valor: actual.isEmpty ? null : actual,
        opciones: _ctrl.opcionesOcupacion,
        etiquetaDe: (o) => o,
        focusNode: _nodo(RegistroCampo.ocupacion),
        error: _ctrl.error(RegistroCampo.ocupacion),
        cargando: estado.cargando && estado.items.isEmpty,
        enabled: !_ctrl.enviando,
        ayuda: estado.error != null && estado.items.isEmpty
            ? 'No pudimos consultar el catálogo; mostramos ocupaciones comunes.'
            : 'Elige la que más se parezca a tu actividad.',
        onChanged: (o) {
          _ctrl.cambiar(RegistroCampo.ocupacion, o ?? '');
          _ctrl.salir(RegistroCampo.ocupacion);
        },
      ),
    );
  }

  Widget _rangoIngreso() {
    final ocupacion = _ctrl.valor(RegistroCampo.ocupacion);
    final rangos = ocupacion.trim().isEmpty
        ? <RangoIngreso>[]
        : rangosDeIngreso(ocupacion);
    final actual = rangoPorId(ocupacion, _ctrl.valor(RegistroCampo.rangoIngreso));
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: GpagoDropdownField<RangoIngreso>(
        key: const Key('registro_rangoIngreso_field'),
        etiqueta: 'Rango de ingreso mensual',
        valor: actual,
        opciones: rangos,
        etiquetaDe: (r) => r.etiqueta,
        focusNode: _nodo(RegistroCampo.rangoIngreso),
        error: _ctrl.error(RegistroCampo.rangoIngreso),
        enabled: !_ctrl.enviando && rangos.isNotEmpty,
        hint: rangos.isEmpty ? 'Primero elige tu ocupación' : null,
        ayuda: 'Referencia según tu ocupación (en MXN).',
        onChanged: (r) {
          _ctrl.cambiar(RegistroCampo.rangoIngreso, r?.id ?? '');
          _ctrl.salir(RegistroCampo.rangoIngreso);
        },
      ),
    );
  }

  String _ayudaIngreso() {
    final r = rangoPorId(
      _ctrl.valor(RegistroCampo.ocupacion),
      _ctrl.valor(RegistroCampo.rangoIngreso),
    );
    return r == null
        ? 'Solo números, hasta 2 decimales. Ej. 12500.50'
        : 'Debe quedar dentro del rango elegido (${r.etiqueta.toLowerCase()}).';
  }

  // ── Constructores de campos ────────────────────────────────────────────

  /// Filtros de captura por campo (mismas reglas que la versión web).
  List<TextInputFormatter>? _filtroDe(RegistroCampo campo) => switch (campo) {
    RegistroCampo.nombre || RegistroCampo.segundoNombre => [GpagoFiltros.nombre],
    RegistroCampo.apellidoPaterno ||
    RegistroCampo.apellidoMaterno => [GpagoFiltros.apellido],
    RegistroCampo.curp => [GpagoFiltros.curp],
    RegistroCampo.rfc => [GpagoFiltros.rfc],
    RegistroCampo.codigoPostal => [GpagoFiltros.codigoPostal],
    RegistroCampo.telefonoMovil ||
    RegistroCampo.telefonoAlternativo => [GpagoFiltros.telefono],
    RegistroCampo.correoElectronico => [GpagoFiltros.correo],
    RegistroCampo.calle => [GpagoFiltros.calle],
    RegistroCampo.numeroExterior ||
    RegistroCampo.numeroInterior => [GpagoFiltros.numero],
    RegistroCampo.empresa => [GpagoFiltros.empresa],
    RegistroCampo.ingresoMensual => [GpagoFiltros.importe],
    _ => null,
  };

  Widget _texto(
    RegistroCampo campo,
    String etiqueta, {
    String? ayuda,
    String? hint,
    TextInputType? teclado,
    TextCapitalization capitalizacion = TextCapitalization.none,
    Iterable<String>? autofill,
    Widget? sufijo,
    bool ultimo = false,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: GpagoFormTextField(
        key: Key('registro_${campo.name}_field'),
        etiqueta: etiqueta,
        hint: hint,
        opcional: !_ctrl.esObligatorio(campo),
        valor: _ctrl.valor(campo),
        focusNode: _nodo(campo),
        error: _ctrl.error(campo),
        ayuda: ayuda,
        enabled: !_ctrl.enviando && !_ctrl.inmutable(campo),
        keyboardType: teclado,
        textCapitalization: capitalizacion,
        autofillHints: autofill,
        inputFormatters: _filtroDe(campo),
        sufijo: sufijo,
        textInputAction: ultimo ? TextInputAction.done : TextInputAction.next,
        onSubmitted: ultimo ? (_) => _continuar() : null,
        onChanged: (v) => _ctrl.cambiar(campo, v),
        onBlur: () => _ctrl.salir(campo),
      ),
    );
  }

  Widget _lista(
    RegistroCampo campo,
    CatalogoRegistro catalogo,
    String etiqueta,
  ) {
    final estado = _ctrl.catalogo(catalogo);
    final id = int.tryParse(_ctrl.valor(campo));
    OpcionCatalogoDto? seleccion;
    for (final o in estado.items) {
      if (o.id == id) seleccion = o;
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: GpagoDropdownField<OpcionCatalogoDto>(
        key: Key('registro_${campo.name}_field'),
        etiqueta: etiqueta,
        opcional: !_ctrl.esObligatorio(campo),
        valor: seleccion,
        opciones: estado.items,
        etiquetaDe: (o) => o.descripcion,
        focusNode: _nodo(campo),
        error: _ctrl.error(campo),
        cargando: estado.cargando,
        errorDeCarga: estado.error?.mensaje,
        onReintentar: () => _ctrl.reintentarCatalogo(catalogo),
        enabled: !_ctrl.enviando,
        onChanged: (o) {
          _ctrl.cambiar(campo, o == null ? '' : '${o.id}');
          _ctrl.salir(campo);
        },
      ),
    );
  }
}

class _EncabezadoSeccion extends StatelessWidget {
  const _EncabezadoSeccion(this.titulo);

  final String titulo;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Semantics(
        header: true,
        child: Text(titulo, style: GpagoTokens.subtitleStyle),
      ),
    );
  }
}

class _IndicadorPaso extends StatelessWidget {
  const _IndicadorPaso({required this.paso});

  final int paso;

  @override
  Widget build(BuildContext context) {
    final total = RegistroController.totalPasos;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          label: 'Paso ${paso + 1} de $total: ${_titulosPaso[paso]}',
          child: ExcludeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Paso ${paso + 1} de $total',
                  style: GpagoTokens.helpStyle,
                ),
                Text(_titulosPaso[paso], style: GpagoTokens.titleStyle),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        ExcludeSemantics(
          child: LinearProgressIndicator(
            value: (paso + 1) / total,
            minHeight: 6,
            borderRadius: BorderRadius.circular(3),
            color: GpagoTokens.primary,
            backgroundColor: GpagoTokens.primarySoft,
          ),
        ),
        LayoutBuilder(
          builder: (context, constraints) {
            if (constraints.maxWidth < 560) return const SizedBox.shrink();
            return Padding(
              padding: const EdgeInsets.only(top: 10),
              child: ExcludeSemantics(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (var i = 0; i < total; i++)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: i == paso
                              ? GpagoTokens.primary
                              : (i < paso
                                    ? GpagoTokens.primarySoft
                                    : GpagoTokens.surfaceSoft),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: i == paso
                                ? GpagoTokens.primary
                                : GpagoTokens.hairline,
                          ),
                        ),
                        child: Text(
                          '${i + 1}. ${_titulosPaso[i]}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: i == paso
                                ? FontWeight.w600
                                : FontWeight.w400,
                            color: i == paso
                                ? Colors.white
                                : (i < paso
                                      ? GpagoTokens.primary
                                      : GpagoTokens.muted),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            );
          },
        ),
        const SizedBox(height: 6),
        Text(
          '* Campos obligatorios',
          style: GpagoTokens.helpStyle.copyWith(fontSize: 13),
        ),
      ],
    );
  }
}

class _BannerRegistro extends StatelessWidget {
  const _BannerRegistro({required this.info, required this.onIrAlLogin});

  final GpagoErrorInfo info;
  final VoidCallback onIrAlLogin;

  @override
  Widget build(BuildContext context) {
    final tono = switch (info.kind) {
      GpagoErrorKind.registroNoConfirmado => GpagoBannerTone.pending,
      GpagoErrorKind.sinConexion ||
      GpagoErrorKind.tiempoAgotado ||
      GpagoErrorKind.certificado ||
      GpagoErrorKind.limiteSolicitudes ||
      GpagoErrorKind.proveedorNoDisponible => GpagoBannerTone.network,
      _ => GpagoBannerTone.rejected,
    };
    return GpagoStatusBanner(
      key: const Key('registro_error_banner'),
      tone: tono,
      title: info.titulo,
      description: info.mensaje,
      action: info.kind == GpagoErrorKind.registroNoConfirmado
          ? OutlinedButton.icon(
              key: const Key('registro_go_login_button'),
              onPressed: onIrAlLogin,
              icon: const Icon(Icons.login_rounded),
              label: const Text('Ir a iniciar sesión'),
            )
          : null,
    );
  }
}

class _SeccionRevision extends StatelessWidget {
  const _SeccionRevision({
    required this.titulo,
    required this.paso,
    required this.filas,
    required this.onEditar,
  });

  final String titulo;
  final int paso;
  final List<(String, String)> filas;
  final ValueChanged<int> onEditar;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Semantics(
                header: true,
                child: Text(titulo, style: GpagoTokens.subtitleStyle),
              ),
              const SizedBox(height: 8),
              for (final (etiqueta, valor) in filas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Semantics(
                    container: true,
                    label: '$etiqueta: ${valor.isEmpty ? 'sin dato' : valor}',
                    child: ExcludeSemantics(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(etiqueta, style: GpagoTokens.helpStyle),
                          Text(
                            valor.isEmpty ? '—' : valor,
                            style: GpagoTokens.bodyStyle,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  key: Key('registro_editar_paso_$paso'),
                  onPressed: () => onEditar(paso),
                  icon: const Icon(Icons.edit_rounded),
                  label: Text('Editar ${titulo.toLowerCase()}'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Botones extends StatelessWidget {
  const _Botones({
    required this.paso,
    this.edicion = false,
    required this.enviando,
    required this.onContinuar,
    required this.onEnviar,
    required this.onAtras,
    required this.onCancelar,
  });

  final int paso;
  final bool edicion;
  final bool enviando;
  final VoidCallback onContinuar;
  final VoidCallback onEnviar;
  final VoidCallback onAtras;
  final VoidCallback onCancelar;

  @override
  Widget build(BuildContext context) {
    final ultimo = paso == RegistroController.totalPasos - 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ElevatedButton(
          key: Key(ultimo ? 'registro_submit_button' : 'registro_next_button'),
          onPressed: enviando ? null : (ultimo ? onEnviar : onContinuar),
          child: enviando
              ? Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: const [
                    SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    ),
                    SizedBox(width: 12),
                    Flexible(child: Text('Procesando…')),
                  ],
                )
              : Text(
                  ultimo
                      ? (edicion ? 'Guardar cambios' : 'Crear cuenta')
                      : 'Continuar',
                ),
        ),
        if (paso > 0) ...[
          const SizedBox(height: 12),
          OutlinedButton(
            key: const Key('registro_back_button'),
            onPressed: enviando ? null : onAtras,
            child: const Text('Anterior'),
          ),
        ],
        const SizedBox(height: 12),
        TextButton(
          key: const Key('registro_cancel_button'),
          onPressed: enviando ? null : onCancelar,
          child: const Text('Cancelar'),
        ),
      ],
    );
  }
}
