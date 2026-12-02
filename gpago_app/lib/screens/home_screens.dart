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
                GpagoTileGrid(
                  gridKey: const Key('home_quick_actions'),
                  tiles: [
                    GpagoTileData(
                      tileKey: const Key('home_action_services'),
                      icon: Icons.grid_view_rounded,
                      label: 'Servicios',
                      onTap: onPayService,
                    ),
                    GpagoTileData(
                      tileKey: const Key('home_action_history'),
                      icon: Icons.history_rounded,
                      label: 'Historial',
                      onTap: onOpenHistory,
                    ),
                    GpagoTileData(
                      tileKey: const Key('home_action_refresh'),
                      icon: Icons.sync_rounded,
                      label: 'Actualizar saldo',
                      onTap: controller.isBusy
                          ? null
                          : controller.refrescarSesionProtegida,
                    ),
                    GpagoTileData(
                      tileKey: const Key('home_action_profile'),
                      icon: Icons.person_rounded,
                      label: 'Mi perfil',
                      onTap: onOpenProfile,
                    ),
                  ],
                ),
                const SizedBox(height: 24),
                const GpagoFadeSlide(
                  index: 5,
                  child: GpagoSectionHeader(title: 'Descubre GPago'),
                ),
                const SizedBox(height: 12),
                GpagoFadeSlide(
                  index: 6,
                  child: _InfoCarousel(onPayService: onPayService),
                ),
                const SizedBox(height: 8),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _InfoCard {
  const _InfoCard({
    required this.icon,
    required this.titulo,
    required this.texto,
    required this.colores,
    this.accion,
  });

  final IconData icon;
  final String titulo;
  final String texto;
  final List<Color> colores;
  final String? accion;
}

/// Tarjetas informativas con desplazamiento horizontal y puntos de avance.
class _InfoCarousel extends StatefulWidget {
  const _InfoCarousel({required this.onPayService});

  final VoidCallback onPayService;

  @override
  State<_InfoCarousel> createState() => _InfoCarouselState();
}

class _InfoCarouselState extends State<_InfoCarousel> {
  static const _tarjetas = [
    _InfoCard(
      icon: Icons.bolt_rounded,
      titulo: 'Paga en pocos pasos',
      texto:
          'Elige el servicio, captura tu referencia y confirma. Tu folio queda guardado en el historial.',
      colores: [GpagoTokens.primary, GpagoTokens.primaryDeep],
      accion: 'Ir a servicios',
    ),
    _InfoCard(
      icon: Icons.mark_email_read_rounded,
      titulo: 'Tu ticket, por correo',
      texto:
          'Cada pago confirmado también se envía como ticket a tu correo electrónico.',
      colores: [Color(0xFF0F766E), Color(0xFF134E4A)],
    ),
    _InfoCard(
      icon: Icons.verified_user_rounded,
      titulo: 'Una sola sesión',
      texto:
          'Solo puedes tener una sesión activa entre la Web y la app, y se cierra sola por seguridad.',
      colores: [GpagoTokens.networkInk, Color(0xFF3B0764)],
    ),
  ];

  late final PageController _page = PageController(viewportFraction: 0.88);
  int _actual = 0;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        SizedBox(
          height: 176,
          child: PageView.builder(
            controller: _page,
            itemCount: _tarjetas.length,
            onPageChanged: (i) => setState(() => _actual = i),
            itemBuilder: (context, i) {
              final t = _tarjetas[i];
              return Padding(
                padding: const EdgeInsets.only(right: 12),
                child: GpagoPressable(
                  child: _InfoCardView(
                    card: t,
                    onTap: t.accion == null ? null : widget.onPayService,
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 12),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 0; i < _tarjetas.length; i++)
              AnimatedContainer(
                duration: const Duration(milliseconds: 260),
                curve: Curves.easeOutCubic,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: i == _actual ? 22 : 8,
                height: 8,
                decoration: BoxDecoration(
                  color: i == _actual ? GpagoTokens.primary : GpagoTokens.hairline,
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _InfoCardView extends StatelessWidget {
  const _InfoCardView({required this.card, required this.onTap});

  final _InfoCard card;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
      clipBehavior: Clip.antiAlias,
      child: Ink(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: card.colores,
          ),
        ),
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.18),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(card.icon, color: Colors.white),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        card.titulo,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: Text(
                    card.texto,
                    maxLines: 4,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.92),
                      fontSize: 14,
                      height: 1.4,
                    ),
                  ),
                ),
                if (card.accion != null)
                  Row(
                    children: [
                      Text(
                        card.accion!,
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(width: 4),
                      const Icon(
                        Icons.arrow_forward_rounded,
                        color: Colors.white,
                        size: 18,
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
