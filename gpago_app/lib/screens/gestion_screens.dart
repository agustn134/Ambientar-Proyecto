import 'package:flutter/material.dart';

import '../validation/captura_filtros.dart';
import '../controllers/gestion_controller.dart';
import '../controllers/purchase_controller.dart' show generateUuidV4Key;
import '../controllers/registro_controller.dart';
import '../services/gpago_api_client.dart';
import '../models/auth_models.dart' show GpagoApiException;
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_widgets.dart';
import 'registro_screens.dart';

const _permisos = {
  'permisoConsultaClientes': 'Consultar clientes, cuentas y usuarios',
  'permisoEdicionClientes': 'Editar clientes',
  'permisoHistorialAjeno': 'Consultar historiales de clientes',
  'permisoFondeoDemo': 'Abonos de demostración',
  'permisoRestablecimiento': 'Solicitar recuperación de contraseña',
  'permisoGestionRoles': 'Administrar roles y permisos',
};

/// Lista de pantalla con ancho máximo legible (tabletas, ventanas) y espacio uniforme
/// entre bloques, para que los elementos no queden pegados.
class _ListaAdaptable extends StatelessWidget {
  const _ListaAdaptable({
    required this.children,
    this.padding = const EdgeInsets.all(20),
    this.gap = 16,
  });

  final List<Widget> children;
  final EdgeInsetsGeometry padding;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final conEspacio = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (conEspacio.isNotEmpty) conEspacio.add(SizedBox(height: gap));
      conEspacio.add(GpagoFadeSlide(index: i, offset: 12, child: children[i]));
    }
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: ListView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          padding: padding,
          children: conEspacio,
        ),
      ),
    );
  }
}

class GestionScreen extends StatefulWidget {
  const GestionScreen({
    super.key,
    required this.api,
    required this.readToken,
    required this.onUnauthorized,
    required this.onFondeo,
  });
  final GpagoApiClient api;
  final String Function() readToken;
  final VoidCallback onUnauthorized;
  final VoidCallback onFondeo;
  @override
  State<GestionScreen> createState() => _GestionScreenState();
}

class _GestionScreenState extends State<GestionScreen> {
  late final GestionController c;
  final correo = TextEditingController();
  @override
  void initState() {
    super.initState();
    c = GestionController(
      api: widget.api,
      readToken: widget.readToken,
      onUnauthorized: widget.onUnauthorized,
    );
    // Precarga la lista para no tener que pulsar Buscar con el campo vacío.
    // `ejecutar` ignora llamadas mientras hay otra en curso, así que van en serie.
    c.cargarPermisos().then((_) {
      if (mounted) c.buscar();
    });
  }

  @override
  void dispose() {
    c.dispose();
    correo.dispose();
    super.dispose();
  }

  Future<bool> confirmar(String mensaje) async =>
      await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Confirmar acción'),
          content: Text(mensaje),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Confirmar'),
            ),
          ],
        ),
      ) ??
      false;

  Future<void> editar({Map<String, dynamic>? detalle}) async {
    final controller = RegistroController(
      apiClient: widget.api,
      edicion: detalle,
      accessToken: widget.readToken(),
      onUnauthorized: widget.onUnauthorized,
    );
    try {
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => RegistroScreen(controller: controller),
        ),
      );
      if (controller.exitoso && mounted) await c.buscar();
    } finally {
      controller.dispose();
    }
  }

  Future<void> accion(
    String accion,
    Map<String, dynamic> datos,
    String pregunta,
  ) async {
    if (!await confirmar(pregunta) || !mounted) return;
    await c.ejecutar(() async {
      await widget.api.gestion(
        accion: accion,
        accessToken: widget.readToken(),
        datos: datos,
      );
      c.detalle = null;
      c.resultados = [];
      c.mensaje = accion == 'restablecer'
          ? 'Si la cuenta está activa, recibirá las instrucciones por correo.'
          : 'Cambio guardado. Actualiza la consulta.';
    });
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: c,
    builder: (context, _) {
      final detalle = c.detalle;
      return SafeArea(
        child: _ListaAdaptable(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Gestión', style: Theme.of(context).textTheme.headlineMedium),
                const SizedBox(height: 4),
                const Text('Las acciones disponibles dependen de tus permisos.'),
              ],
            ),
            if (c.busy) const LinearProgressIndicator(),
            if (c.mensaje != null)
              Text(c.mensaje!, semanticsLabel: c.mensaje),
            GpagoTileGrid(
              gridKey: const Key('gestion_tile_grid'),
              tiles: [
                for (final seccion in ['clientes', 'usuarios', 'cuentas'])
                  GpagoTileData(
                    label: seccion == 'clientes'
                        ? 'Clientes'
                        : seccion == 'usuarios'
                        ? 'Usuarios'
                        : 'Cuentas',
                    icon: seccion == 'clientes'
                        ? Icons.people_alt_rounded
                        : seccion == 'usuarios'
                        ? Icons.badge_rounded
                        : Icons.account_balance_wallet_rounded,
                    selected: c.seccion == seccion,
                    onTap: c.busy
                        ? null
                        : () => setState(() {
                            c.seccion = seccion;
                            c.detalle = null;
                            c.resultados = [];
                            c.page = 0;
                            c.totalPaginas = 0;
                            c.consulta = '';
                            correo.clear();
                            c.buscar();
                          }),
                  ),
                if (c.permite('permisoFondeoDemo'))
                  GpagoTileData(
                    label: 'Abonos',
                    icon: Icons.add_card_rounded,
                    onTap: widget.onFondeo,
                  ),
              ],
            ),
            if (detalle == null) ...[
              TextField(
                controller: correo,
                keyboardType: c.seccion == 'cuentas'
                    ? TextInputType.number
                    : TextInputType.emailAddress,
                inputFormatters: [
                  c.seccion == 'cuentas'
                      ? GpagoFiltros.idCliente
                      : GpagoFiltros.correo,
                ],
                maxLength: 100,
                decoration: InputDecoration(
                  labelText: c.seccion == 'cuentas'
                      ? 'ID del cliente'
                      : 'Correo del cliente o usuario',
                  helperText: 'Deja vacío para ver la lista.',
                ),
                onSubmitted: (_) {
                  c.consulta = correo.text;
                  c.buscar();
                },
              ),
              FilledButton(
                onPressed: c.busy
                    ? null
                    : () {
                        c.consulta = correo.text;
                        c.buscar();
                      },
                child: const Text('Buscar'),
              ),
              if (c.seccion == 'clientes')
                TextButton.icon(
                  onPressed: c.busy ? null : () => editar(),
                  icon: const Icon(Icons.person_add_rounded),
                  label: const Text('Dar de alta un cliente'),
                ),
              for (final fila in c.resultados)
                Card(
                  child: ListTile(
                    title: Text(
                      fila['correo']?.toString() ??
                          fila['nombre']?.toString() ??
                          'Cuenta #${fila['cuentaId']}',
                    ),
                    subtitle: Text(
                      fila['rol']?.toString() ??
                          fila['estatus']?.toString() ??
                          '',
                    ),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: c.busy ? null : () => c.seleccionar(fila),
                  ),
                ),
              if (c.totalPaginas > 0)
                GpagoPaginationBar(
                  currentPage: c.page,
                  totalPages: c.totalPaginas,
                  isLoading: c.busy,
                  semanticsLabel: 'Paginación de clientes',
                  onPageSelected: (p) => c.buscar(pagina: p),
                ),
            ] else ...[
              TextButton(
                onPressed: c.busy
                    ? null
                    : () => setState(() => c.detalle = null),
                child: const Text('Volver a la lista'),
              ),
              if (c.seccion == 'usuarios')
                ...usuario(detalle)
              else
                ...cliente(detalle),
            ],
          ],
        ),
      );
    },
  );

  List<Widget> usuario(Map<String, dynamic> u) {
    final propio = u['usuarioId'] == c.permisos['usuarioId'];
    final habilitado = c.permite('permisoGestionRoles') && !propio && !c.busy;
    return [
      Text(u['correo']?.toString() ?? ''),
      if (propio)
        const Text('Tus propios roles y permisos no se pueden modificar aquí.'),
      DropdownButtonFormField<String>(
        initialValue: u['rol'] as String?,
        decoration: const InputDecoration(labelText: 'Rol'),
        items: const [
          DropdownMenuItem(value: 'CLIENTE', child: Text('Cliente')),
          DropdownMenuItem(value: 'EJECUTIVO', child: Text('Ejecutivo')),
        ],
        onChanged: habilitado
            ? (valor) => setState(() {
                u['rol'] = valor;
                if (valor == 'CLIENTE') {
                  for (final key in _permisos.keys) {
                    u[key] = false;
                  }
                }
              })
            : null,
      ),
      for (final p in _permisos.entries)
        CheckboxListTile(
          title: Text(p.value),
          value: u[p.key] == true,
          onChanged: habilitado && u['rol'] == 'EJECUTIVO'
              ? (v) => setState(() => u[p.key] = v == true)
              : null,
        ),
      FilledButton(
        onPressed: habilitado
            ? () => accion(
                'roles',
                {
                  'usuarioId': u['usuarioId'],
                  'rol': u['rol'],
                  for (final key in _permisos.keys) key: u[key] == true,
                },
                '¿Guardar estos roles y permisos? Sus sesiones actuales se cerrarán.',
              )
            : null,
        child: const Text('Guardar permisos'),
      ),
      if (c.permite('permisoRestablecimiento'))
        OutlinedButton(
          onPressed: c.busy
              ? null
              : () => accion(
                  'restablecer',
                  {'usuarioId': u['usuarioId']},
                  '¿Enviar instrucciones al correo registrado? Nunca recibirás su contraseña.',
                ),
          child: const Text('Enviar recuperación de contraseña'),
        ),
    ];
  }

  List<Widget> cliente(Map<String, dynamic> d) {
    final cliente = Map<String, dynamic>.from(d['cliente'] as Map);
    final activo = cliente['estatus'] == 'ACTIVO';
    return [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${cliente['nombre'] ?? ''} ${cliente['apellidoPaterno'] ?? ''}',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 4),
          Text('${cliente['correo'] ?? ''} · ${cliente['estatus'] ?? ''}'),
        ],
      ),
      for (final cuenta in d['cuentas'] as List? ?? [])
        Card(
          margin: EdgeInsets.zero,
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            title: Text('Cuenta #${cuenta['cuentaId']}'),
            subtitle: Text('${cuenta['estatus']}'),
            trailing: Text('\$${cuenta['saldo']} MXN'),
          ),
        ),
      if (c.permite('permisoEdicionClientes')) ...[
        FilledButton(
          onPressed: c.busy ? null : () => editar(detalle: d),
          child: const Text('Editar cliente'),
        ),
        OutlinedButton(
          onPressed: c.busy
              ? null
              : () => accion(activo ? 'desactivar' : 'reactivar', {
                  'id': cliente['clienteId'],
                }, '¿${activo ? 'Desactivar' : 'Reactivar'} este cliente?'),
          child: Text(activo ? 'Desactivar cliente' : 'Reactivar cliente'),
        ),
      ],
      if (c.permite('permisoHistorialAjeno'))
        OutlinedButton(
          onPressed: c.busy
              ? null
              : () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => HistorialClienteScreen(
                      api: widget.api,
                      readToken: widget.readToken,
                      clienteId: cliente['clienteId'] as int,
                      onUnauthorized: widget.onUnauthorized,
                    ),
                  ),
                ),
          child: const Text('Ver historial del cliente'),
        ),
      if (c.permite('permisoFondeoDemo'))
        OutlinedButton(
          onPressed: c.busy
              ? null
              : () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => ReversionAbonoScreen(
                      api: widget.api,
                      readToken: widget.readToken,
                      onUnauthorized: widget.onUnauthorized,
                    ),
                  ),
                ),
          child: const Text('Revertir un abono de demostración'),
        ),
    ];
  }
}

class HistorialClienteScreen extends StatefulWidget {
  const HistorialClienteScreen({
    super.key,
    required this.api,
    required this.readToken,
    required this.clienteId,
    required this.onUnauthorized,
  });
  final GpagoApiClient api;
  final String Function() readToken;
  final int clienteId;
  final VoidCallback onUnauthorized;
  @override
  State<HistorialClienteScreen> createState() => _HistorialClienteScreenState();
}

class _HistorialClienteScreenState extends State<HistorialClienteScreen> {
  late final GestionController c;
  List<Map<String, dynamic>> items = [];
  int page = 0, total = 0;
  String estado = '';
  @override
  void initState() {
    super.initState();
    c = GestionController(
      api: widget.api,
      readToken: widget.readToken,
      onUnauthorized: widget.onUnauthorized,
    );
    cargar(0);
  }

  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  Future<void> cargar(int pagina) => c.ejecutar(() async {
    final r = await widget.api.gestion(
      accion: 'historial',
      accessToken: widget.readToken(),
      datos: {
        'clienteId': widget.clienteId,
        'page': pagina,
        'size': 10,
        if (estado.isNotEmpty) 'estado': estado,
      },
    );
    items = (r['contenido'] as List)
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    page = pagina;
    total = (r['totalPaginas'] as num).toInt();
  });
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Historial del cliente')),
    body: AnimatedBuilder(
      animation: c,
      builder: (_, _) => _ListaAdaptable(
        padding: const EdgeInsets.all(20),
        children: [
          DropdownButtonFormField<String>(
            initialValue: estado,
            decoration: const InputDecoration(labelText: 'Estado'),
            items: [
              for (final e in [
                '',
                'CAPTURED',
                'FAILED',
                'UNKNOWN',
                'RESERVED',
                'PROCESSING',
              ])
                DropdownMenuItem(
                  value: e,
                  child: Text(e.isEmpty ? 'Todos' : e),
                ),
            ],
            onChanged: c.busy
                ? null
                : (v) {
                    estado = v ?? '';
                    cargar(0);
                  },
          ),
          if (c.busy) const LinearProgressIndicator(),
          if (c.mensaje != null) Text(c.mensaje!),
          if (!c.busy && items.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Center(
                child: Column(
                  children: [
                    Icon(Icons.receipt_long_outlined, size: 40),
                    SizedBox(height: 8),
                    Text('No hay operaciones para este filtro.'),
                  ],
                ),
              ),
            ),
          for (final item in items)
            Card(
              margin: EdgeInsets.zero,
              child: ListTile(
                title: Text(item['producto']?.toString() ?? 'Operación'),
                subtitle: Text('${item['estado']} · ${item['id']}'),
                trailing: Text('\$${item['monto']} MXN'),
              ),
            ),
          if (total > 0)
            GpagoPaginationBar(
              currentPage: page,
              totalPages: total,
              isLoading: c.busy,
              semanticsLabel: 'Paginación de historial',
              onPageSelected: cargar,
            ),
        ],
      ),
    ),
  );
}

class ReversionAbonoScreen extends StatefulWidget {
  const ReversionAbonoScreen({
    super.key,
    required this.api,
    required this.readToken,
    required this.onUnauthorized,
  });
  final GpagoApiClient api;
  final String Function() readToken;
  final VoidCallback onUnauthorized;
  @override
  State<ReversionAbonoScreen> createState() => _ReversionAbonoScreenState();
}

class _ReversionAbonoScreenState extends State<ReversionAbonoScreen> {
  final form = GlobalKey<FormState>();
  final folio = TextEditingController(), motivo = TextEditingController();
  String? key, payload, mensaje;
  bool busy = false, completado = false;
  @override
  void dispose() {
    folio.dispose();
    motivo.dispose();
    super.dispose();
  }

  Future<void> enviar() async {
    if (busy || completado || !form.currentState!.validate()) return;
    final confirma = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Revertir abono ficticio'),
        content: const Text(
          'Se registrará un movimiento compensatorio por el importe completo. El abono original se conserva.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Revertir'),
          ),
        ],
      ),
    );
    if (confirma != true || !mounted) return;
    final huella = '${folio.text.trim()}\n${motivo.text.trim()}';
    if (payload != huella) {
      payload = huella;
      key = generateUuidV4Key();
    }
    setState(() {
      busy = true;
      mensaje = null;
    });
    try {
      final r = await widget.api.gestion(
        accion: 'revertir',
        accessToken: widget.readToken(),
        idempotencyKey: key,
        datos: {'abonoFolio': folio.text.trim(), 'motivo': motivo.text.trim()},
      );
      completado = true;
      mensaje =
          'DEMOSTRACIÓN · Reversión registrada. Folio: ${r['folio']}. Importe: \$${r['monto']} MXN.';
    } on GpagoApiException catch (ex) {
      if (ex.statusCode == 401) widget.onUnauthorized();
      mensaje = 'No se confirmó la reversión. Puedes consultar o reintentar con los mismos datos; se conservará la misma clave.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Revertir abono de demostración')),
    body: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Align(alignment: Alignment.topCenter, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Form(
        key: form,
        child: Column(
          spacing: 16,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Solo dinero ficticio. No se permite editar directamente el saldo.',
            ),
            TextFormField(
              controller: folio,
              enabled: !busy && !completado,
              inputFormatters: const [GpagoFiltros.folioUuid],
              maxLength: 36,
              decoration: const InputDecoration(
                labelText: 'Folio del abono original',
              ),
              validator: (v) =>
                  RegExp(
                    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
                  ).hasMatch(v?.trim() ?? '')
                  ? null
                  : 'Ingresa un folio válido.',
            ),
            TextFormField(
              controller: motivo,
              enabled: !busy && !completado,
              inputFormatters: const [GpagoFiltros.motivo],
              maxLength: 140,
              decoration: const InputDecoration(labelText: 'Motivo'),
              validator: (v) => (v?.trim().length ?? 0) < 5
                  ? 'Explica el motivo (mínimo 5 caracteres).'
                  : null,
            ),
            if (mensaje != null) Text(mensaje!),
            FilledButton(
              onPressed: busy || completado ? null : enviar,
              child: Text(busy ? 'Procesando…' : 'Revertir abono'),
            ),
          ],
        ),
      ))),
    ),
  );
}
