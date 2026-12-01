import 'package:flutter/material.dart';
import '../controllers/auth_controller.dart';
import '../models/auth_models.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_widgets.dart';

/// Perfil organizado en secciones: datos, cuentas, seguridad y sesión.
class ProfileView extends StatelessWidget {
  const ProfileView({
    super.key,
    required this.controller,
    required this.onLogout,
    this.onBackHome,
    this.misAbonosDemo,
  });

  /// Vuelve a Inicio; si es nulo no se muestra el botón.
  final VoidCallback? onBackHome;

  final AuthController controller;
  final VoidCallback onLogout;

  /// Bloque opcional "Abonos de demostración" (dinero ficticio de aula) para
  /// el cliente dueño de la cuenta. Null si no aplica (p. ej. sin abonos aún
  /// consultados).
  final Widget? misAbonosDemo;

  @override
  Widget build(BuildContext context) {
    final perfil = controller.perfil;
    final cliente = controller.cliente;
    final tokens = controller.tokens;
    final feedback = controller.feedback;
    if (perfil == null || tokens == null) return const SizedBox.shrink();

    final nombre = cliente?.nombreCompleto.isNotEmpty == true
        ? cliente!.nombreCompleto
        : perfil.correo;
    final estatus =
        cliente?.estatus ?? (perfil.activo ? 'ACTIVO' : 'INACTIVO');

    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            maxWidth: GpagoTokens.maxFormWidth * 1.5,
          ),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  if (onBackHome != null)
                    IconButton(
                      key: const Key('profile_back_home_button'),
                      tooltip: 'Volver a Inicio',
                      onPressed: onBackHome,
                      icon: const Icon(Icons.arrow_back_rounded),
                    ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: const Text('Perfil', style: GpagoTokens.titleStyle),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              GpagoFadeSlide(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(GpagoTokens.radiusPanel),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(20),
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [GpagoTokens.primary, GpagoTokens.primaryDeep],
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(3),
                          decoration: const BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                          ),
                          child: GpagoAvatar(nombre: nombre, size: 56),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                nombre,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 18,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                perfil.correo,
                                style: const TextStyle(
                                  color: Color(0xFFD3EFE1),
                                  fontSize: 14,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              if (feedback != null) ...[
                const SizedBox(height: 16),
                GpagoStatusBanner(
                  tone: feedback.tone,
                  title: feedback.title,
                  description: feedback.description,
                ),
              ],
              const SizedBox(height: 24),
              GpagoFadeSlide(
                index: 1,
                child: GpagoSection(
                title: 'CUENTAS PROPIAS',
                children: controller.cuentas.isEmpty
                    ? const [
                        Padding(
                          padding: EdgeInsets.all(16),
                          child: Text(
                            'No se encontraron cuentas asociadas a este cliente.',
                            style: GpagoTokens.helpStyle,
                          ),
                        ),
                      ]
                    : controller.cuentas.map(_cuentaRow).toList(),
              ),
              ),
              const SizedBox(height: 24),
              GpagoFadeSlide(
                index: 2,
                child: GpagoSection(
                title: 'DATOS DE LA CUENTA',
                children: [
                  GpagoSettingsTile(
                    icon: Icons.badge_rounded,
                    title: 'Rol',
                    trailing: Text(perfil.rol, style: GpagoTokens.bodyStyle),
                  ),
                  GpagoSettingsTile(
                    icon: Icons.verified_rounded,
                    title: 'Estatus del cliente',
                    trailing: Text(estatus, style: GpagoTokens.bodyStyle),
                  ),
                ],
              ),
              ),
              const SizedBox(height: 24),
              GpagoFadeSlide(
                index: 3,
                child: GpagoSection(
                title: 'SEGURIDAD',
                children: [
                  GpagoSettingsTile(
                    icon: Icons.lock_outline_rounded,
                    title: 'Cuenta verificada',
                    subtitle:
                        'Sesión única activa en ${tokens.plataforma.etiqueta}.',
                  ),
                  GpagoSettingsTile(
                    key: const Key('refresh_session_button'),
                    icon: Icons.sync_rounded,
                    title: 'Verificar sesión',
                    subtitle: 'Confirma que tu sesión y cuentas siguen vigentes.',
                    onTap: controller.isBusy
                        ? null
                        : controller.refrescarSesionProtegida,
                  ),
                ],
              ),
              ),
              const SizedBox(height: 24),
              GpagoFadeSlide(
                index: 4,
                child: GpagoSection(
                title: 'SESIÓN',
                children: [
                  GpagoSettingsTile(
                    key: const Key('logout_button'),
                    icon: Icons.logout_rounded,
                    title: 'Cerrar sesión',
                    destructive: true,
                    onTap: controller.isBusy ? null : onLogout,
                  ),
                ],
              ),
              ),
              const SizedBox(height: 16),
              if (misAbonosDemo != null) ...[
                misAbonosDemo!,
                const SizedBox(height: 16),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _cuentaRow(CuentaPropiaDto cuenta) {
    final activa = cuenta.estatus.toUpperCase() == 'ACTIVA';
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const GpagoIconTile(
                icon: Icons.account_balance_wallet_rounded,
                size: 40,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Cuenta ID #${cuenta.cuentaId}',
                  style: GpagoTokens.bodyStyle.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              if (activa)
                GpagoStatusPill.success(label: cuenta.estatus)
              else
                GpagoStatusPill.pending(label: cuenta.estatus),
            ],
          ),
          const SizedBox(height: 12),
          SelectableText(cuenta.numeroCuenta, style: GpagoTokens.folioStyle),
          const SizedBox(height: 4),
          Text(
            GpagoTokens.formatMxn(cuenta.saldo),
            style: GpagoTokens.amountStyle.copyWith(
              fontSize: 24,
              height: 32 / 24,
            ),
          ),
        ],
      ),
    );
  }
}
