import 'package:flutter/material.dart';
import '../controllers/fondeo_controller.dart';
import '../models/gpago_money.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_form_fields.dart';
import '../widgets/gpago_widgets.dart';

const _leyendaDemo =
    'Abono de demostración: dinero ficticio de aula, no es un depósito bancario verificado.';

/// Pantalla del fondeo administrativo de demostración (solo EJECUTIVO con
/// permiso explícito). Ocultarla a un CLIENTE no es la autorización real: el
/// backend revalida rol y permiso en cada petición.
class FondeoHomeScreen extends StatefulWidget {
  const FondeoHomeScreen({super.key, required this.controller});

  final FondeoController controller;

  @override
  State<FondeoHomeScreen> createState() => _FondeoHomeScreenState();
}

class _FondeoHomeScreenState extends State<FondeoHomeScreen> {
  final _nombreCtrl = TextEditingController();
  final _correoCtrl = TextEditingController();
  final _curpCtrl = TextEditingController();
  final _nombreFoco = FocusNode();
  final _correoFoco = FocusNode();
  final _curpFoco = FocusNode();
  final _montoFoco = FocusNode();
  final _motivoFoco = FocusNode();
  final _referenciaFoco = FocusNode();

  @override
  void dispose() {
    _nombreCtrl.dispose();
    _correoCtrl.dispose();
    _curpCtrl.dispose();
    _nombreFoco.dispose();
    _correoFoco.dispose();
    _curpFoco.dispose();
    _montoFoco.dispose();
    _motivoFoco.dispose();
    _referenciaFoco.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.controller,
      builder: (context, _) {
        final c = widget.controller;
        return Scaffold(
          appBar: AppBar(
            title: const Text('Fondeo de demostración'),
            leading: c.stage == FondeoStage.buscar
                ? null
                : IconButton(
                    icon: const Icon(Icons.arrow_back_rounded),
                    onPressed: () => switch (c.stage) {
                      FondeoStage.cuentas => c.volverABuscar(),
                      FondeoStage.formulario => c.volverACuentas(),
                      FondeoStage.confirmar => c.volverAFormulario(),
                      FondeoStage.constancia => c.volverABuscar(),
                      FondeoStage.buscar => null,
                    },
                  ),
          ),
          body: SafeArea(
            child: switch (c.stage) {
              FondeoStage.buscar => _buildBuscar(c),
              FondeoStage.cuentas => _buildCuentas(c),
              FondeoStage.formulario => _buildFormulario(c),
              FondeoStage.confirmar => _buildConfirmar(c),
              FondeoStage.constancia => _buildConstancia(c),
            },
          ),
        );
      },
    );
  }

  Widget _buildBuscar(FondeoController c) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Buscar cliente', style: GpagoTokens.titleStyle),
        const SizedBox(height: 4),
        Text(
          'Busca por nombre, correo o CURP. Solo se muestran los datos necesarios.',
          style: GpagoTokens.bodyStyle,
        ),
        const SizedBox(height: 16),
        GpagoFormTextField(
          etiqueta: 'Nombre',
          valor: _nombreCtrl.text,
          focusNode: _nombreFoco,
          opcional: true,
          onChanged: (v) {
            _nombreCtrl.text = v;
          },
        ),
        const SizedBox(height: 12),
        GpagoFormTextField(
          etiqueta: 'Correo electrónico',
          valor: _correoCtrl.text,
          focusNode: _correoFoco,
          opcional: true,
          keyboardType: TextInputType.emailAddress,
          onChanged: (v) {
            _correoCtrl.text = v;
          },
        ),
        const SizedBox(height: 12),
        GpagoFormTextField(
          etiqueta: 'CURP',
          valor: _curpCtrl.text,
          focusNode: _curpFoco,
          opcional: true,
          textCapitalization: TextCapitalization.characters,
          onChanged: (v) {
            _curpCtrl.text = v;
          },
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: c.isLoading
              ? null
              : () => c.buscarClientes(
                  nombre: _nombreCtrl.text,
                  correo: _correoCtrl.text,
                  curp: _curpCtrl.text,
                ),
          icon: const Icon(Icons.search_rounded),
          label: const Text('Buscar'),
        ),
        const SizedBox(height: 16),
        if (c.isLoading) const GpagoLoadingState(message: 'Buscando clientes…'),
        if (c.error != null)
          GpagoStatusBanner(
            tone: GpagoBannerTone.rejected,
            title: 'No se pudo buscar',
            description: c.error!,
          ),
        if (!c.isLoading && c.busquedaHecha && c.resultados.isEmpty)
          const GpagoEmptyState(
            icon: Icons.search_off_rounded,
            title: 'Sin resultados',
            description: 'Ningún cliente coincide con esos datos.',
          ),
        ...c.resultados.map(
          (cliente) => Card(
            margin: const EdgeInsets.only(top: 8),
            child: ListTile(
              leading: const Icon(Icons.person_outline_rounded),
              title: Text(cliente.nombreCompleto),
              subtitle: Text('${cliente.correo ?? ''} · ${cliente.estatus}'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => c.seleccionarCliente(cliente),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCuentas(FondeoController c) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(c.clienteSeleccionado?.nombreCompleto ?? '', style: GpagoTokens.titleStyle),
        const SizedBox(height: 4),
        Text('Selecciona la cuenta activa a la que se abonará.', style: GpagoTokens.bodyStyle),
        const SizedBox(height: 16),
        if (c.isLoading) const GpagoLoadingState(message: 'Cargando cuentas…'),
        if (c.error != null)
          GpagoStatusBanner(tone: GpagoBannerTone.rejected, title: 'Error', description: c.error!),
        if (!c.isLoading && c.cuentas.isEmpty)
          const GpagoEmptyState(
            icon: Icons.info_outline_rounded,
            title: 'Sin cuentas activas',
            description: 'Este cliente no tiene cuentas activas disponibles para fondeo.',
          ),
        ...c.cuentas.map(
          (cuenta) => Card(
            margin: const EdgeInsets.only(top: 8),
            child: ListTile(
              leading: const Icon(Icons.account_balance_rounded),
              title: Text('Cuenta ${cuenta.cuentaId}'),
              subtitle: Text('Saldo actual: ${GpagoMoney.fromServerNumber(cuenta.saldo).formato()}'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => c.seleccionarCuenta(cuenta),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildFormulario(FondeoController c) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Registrar abono de demostración', style: GpagoTokens.titleStyle),
        const SizedBox(height: 4),
        Text(
          'Para ${c.clienteSeleccionado?.nombreCompleto ?? ''}. No representa un depósito real.',
          style: GpagoTokens.bodyStyle,
        ),
        const SizedBox(height: 16),
        GpagoFormTextField(
          etiqueta: 'Importe (MXN)',
          valor: c.montoTexto,
          focusNode: _montoFoco,
          error: c.errorMonto,
          ayuda: 'Hasta dos decimales.',
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          onChanged: c.actualizarMonto,
        ),
        const SizedBox(height: 12),
        GpagoFormTextField(
          etiqueta: 'Motivo',
          valor: c.motivo,
          focusNode: _motivoFoco,
          error: c.errorMotivo,
          onChanged: c.actualizarMotivo,
        ),
        const SizedBox(height: 12),
        GpagoFormTextField(
          etiqueta: 'Referencia',
          valor: c.referencia,
          focusNode: _referenciaFoco,
          error: c.errorReferencia,
          opcional: true,
          ayuda: 'Si existe un comprobante, anota su folio.',
          onChanged: c.actualizarReferencia,
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () => c.revisar(),
          child: const Text('Revisar'),
        ),
      ],
    );
  }

  Widget _buildConfirmar(FondeoController c) {
    final monto = double.tryParse(c.montoTexto.trim().replaceAll(',', '.')) ?? 0;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Confirma el abono', style: GpagoTokens.titleStyle),
        const SizedBox(height: 16),
        const GpagoStatusBanner(
          tone: GpagoBannerTone.pending,
          title: 'Dinero ficticio de demostración',
          description: '$_leyendaDemo No se envía ningún pago real a GestoPago.',
        ),
        const SizedBox(height: 16),
        _resumenFila('Cliente', c.clienteSeleccionado?.nombreCompleto ?? ''),
        _resumenFila('Cuenta', '${c.cuentaSeleccionada?.cuentaId ?? ''}'),
        _resumenFila('Importe', GpagoMoney.fromServerNumber(monto).formato()),
        _resumenFila('Motivo', c.motivo),
        if (c.referencia.trim().isNotEmpty) _resumenFila('Referencia', c.referencia),
        const SizedBox(height: 16),
        if (c.error != null)
          GpagoStatusBanner(tone: GpagoBannerTone.rejected, title: 'Error', description: c.error!),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: c.isSubmitting ? null : () => c.volverAFormulario(),
                child: const Text('Editar'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: FilledButton(
                onPressed: c.isSubmitting ? null : () => c.confirmarYEnviar(),
                child: c.isSubmitting
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Confirmar abono'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildConstancia(FondeoController c) {
    final a = c.abono!;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        GpagoStatusBanner(
          tone: GpagoBannerTone.success,
          title: 'Abono registrado',
          description: a.leyenda.isNotEmpty ? a.leyenda : _leyendaDemo,
        ),
        const SizedBox(height: 16),
        _resumenFila('Folio', a.folio),
        _resumenFila('Origen', a.origen),
        _resumenFila('Importe', GpagoMoney.fromServerNumber(a.monto).formato()),
        _resumenFila('Motivo', a.motivo),
        if (a.referenciaEnmascarada != null) _resumenFila('Referencia', a.referenciaEnmascarada!),
        _resumenFila('Saldo disponible de la cuenta', GpagoMoney.fromServerNumber(a.saldoDisponible).formato()),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () => c.volverABuscar(),
          child: const Text('Registrar otro abono'),
        ),
      ],
    );
  }

  Widget _resumenFila(String etiqueta, String valor) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(etiqueta, style: GpagoTokens.bodyStyle),
          Flexible(
            child: Text(
              valor,
              textAlign: TextAlign.right,
              style: GpagoTokens.bodyStyle.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

/// Bloque "Abonos de demostración" embebido en Historial/Perfil, para el
/// cliente dueño de la cuenta.
class MisAbonosDemoSection extends StatelessWidget {
  const MisAbonosDemoSection({super.key, required this.controller});

  final MisAbonosDemoController controller;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        if (!controller.hasLoadedOnce && !controller.isLoading) {
          return const SizedBox.shrink();
        }
        if (controller.isLoading && !controller.hasLoadedOnce) {
          return const GpagoLoadingState(message: 'Cargando abonos de demostración…');
        }
        if (controller.error != null) {
          return GpagoStatusBanner(
            tone: GpagoBannerTone.rejected,
            title: 'No se pudieron cargar',
            description: controller.error!,
          );
        }
        if (controller.items.isEmpty) return const SizedBox.shrink();
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Abonos de demostración', style: GpagoTokens.titleStyle),
            const SizedBox(height: 4),
            Text(_leyendaDemo, style: GpagoTokens.bodyStyle),
            const SizedBox(height: 8),
            ...controller.items.map(
              (a) => Card(
                margin: const EdgeInsets.only(top: 8),
                child: ListTile(
                  leading: const Icon(Icons.science_outlined),
                  title: Text(GpagoMoney.fromServerNumber(a.monto).formato()),
                  subtitle: Text(a.motivo),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
