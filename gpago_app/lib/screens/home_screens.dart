import 'package:flutter/material.dart';
import '../controllers/auth_controller.dart';
import '../models/auth_models.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_widgets.dart';

/// Inicio: saludo, panel de saldo y acceso destacado a "Pagar un servicio".
class HomeView extends StatelessWidget {
  const HomeView({
    super.key,
    required this.controller,
    required this.onPayService,
    required this.onOpenHistory,
    required this.onOpenProfile,
  });

  final AuthController controller;
  final VoidCallback onPayService;
  final VoidCallback onOpenHistory;
  final VoidCallback onOpenProfile;

  static String _primerNombre(ClienteResumenDto? cliente) {
    final nombre = cliente?.nombreCompleto.trim() ?? '';
    if (nombre.isEmpty) return '';
    return nombre.split(RegExp(r'\s+')).first;
  }

  @override
  Widget build(BuildContext context) {
    final cliente = controller.cliente;
    final perfil = controller.perfil;
    final cuentas = controller.cuentas;
    final activas = cuentas
        .where((c) => c.estatus.toUpperCase() == 'ACTIVA')
        .toList();
    final cuenta = activas.isNotEmpty
        ? activas.first
        : (cuentas.isNotEmpty ? cuentas.first : null);
    final feedback = controller.feedback;
    final nombre = _primerNombre(cliente);
    final avatarNombre = cliente?.nombreCompleto.isNotEmpty == true
        ? cliente!.nombreCompleto
        : (perfil?.correo ?? '');

    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            maxWidth: GpagoTokens.maxContentWidth,
          ),
          child: RefreshIndicator(
            onRefresh: controller.refrescarSesionProtegida,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              children: [
                Row(
                  children: [
                    Semantics(
                      button: true,
                      label: 'Abrir perfil',
                      child: InkWell(
                        key: const Key('home_avatar_button'),
                        customBorder: const CircleBorder(),
                        onTap: onOpenProfile,
                        child: GpagoAvatar(nombre: avatarNombre),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Hola,', style: GpagoTokens.helpStyle),
                          Semantics(
                            header: true,
                            child: Text(
                              nombre.isNotEmpty ? nombre : 'bienvenido',
                              key: const Key('home_greeting_name'),
                              style: GpagoTokens.titleStyle.copyWith(
                                fontSize: 24,
                                height: 30 / 24,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const GpagoBrandMark(size: 40),
                  ],
                ),
                if (feedback != null) ...[
                  const SizedBox(height: 16),
                  GpagoStatusBanner(
                    tone: feedback.tone,
                    title: feedback.title,
                    description: feedback.description,
                  ),
                ],
                const SizedBox(height: 20),
                GpagoFadeSlide(
                  index: 1,
                  child: GpagoBalancePanel(
                    cuenta: cuenta,
                    cuentasTotales: cuentas.length,
                    titular: cliente?.nombreCompleto,
                  ),
                ),
                const SizedBox(height: 16),
                if (cuenta?.saldoDemostracion == true)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 16),
                    child: GpagoStatusBanner(
                      key: Key('home_demo_balance_banner'),
                      tone: GpagoBannerTone.pending,
                      title: 'Saldo de demostración',
                      description:
                          'Dinero ficticio. Esta cuenta no puede usarse para pagos reales.',
                    ),
                  ),
                GpagoFadeSlide(
                  index: 2,
                  child: SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    key: const Key('home_pay_service_button'),
                    onPressed: onPayService,
                    icon: const Icon(Icons.receipt_long_rounded),
                    label: const Text('Pagar un servicio'),
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size.fromHeight(56),
                    ),
                  ),
                  ),
                ),
                const SizedBox(height: 24),
                const GpagoFadeSlide(
                  index: 3,
                  child: GpagoSectionHeader(title: 'Accesos'),
                ),
                const SizedBox(height: 12),
                GpagoFadeSlide(
                  index: 4,
                  child: _QuickActions(
                  actions: [
                    _QuickAction(
                      key: const Key('home_action_services'),
                      icon: Icons.grid_view_rounded,
                      label: 'Servicios',
                      onTap: onPayService,
                    ),
                    _QuickAction(
                      key: const Key('home_action_history'),
                      icon: Icons.history_rounded,
                      label: 'Historial',
                      onTap: onOpenHistory,
                    ),
                    _QuickAction(
                      key: const Key('home_action_refresh'),
                      icon: Icons.sync_rounded,
                      label: 'Actualizar saldo',
                      onTap: controller.isBusy
                          ? null
                          : controller.refrescarSesionProtegida,
                    ),
                  ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _QuickAction {
  const _QuickAction({
    this.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final Key? key;
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.actions});

  final List<_QuickAction> actions;

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
    return LayoutBuilder(
      builder: (context, constraints) {
        // Con texto ampliado o pantallas muy angostas, una acción por fila.
        final columns = (scale > 1.3 || constraints.maxWidth < 300) ? 1 : 3;
        const spacing = 12.0;
        final tileWidth =
            (constraints.maxWidth - spacing * (columns - 1)) / columns;
        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final action in actions)
              SizedBox(width: tileWidth, child: _QuickActionTile(action: action)),
          ],
        );
      },
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  const _QuickActionTile({required this.action});

  final _QuickAction action;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: GpagoTokens.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
        side: const BorderSide(color: GpagoTokens.hairline),
      ),
      child: InkWell(
        key: action.key,
        borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
        onTap: action.onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 96),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                GpagoIconTile(icon: action.icon),
                const SizedBox(height: 8),
                Text(
                  action.label,
                  textAlign: TextAlign.center,
                  style: GpagoTokens.helpStyle.copyWith(
                    color: GpagoTokens.ink,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
