import 'package:flutter/material.dart';
import '../models/auth_models.dart';
import '../theme/gpago_theme.dart';

/// Componentes reutilizables del rediseño móvil de GPago.
///
/// Todos usan [GpagoTokens]; no contienen datos de negocio.

/// Marca GPago: cuadro redondeado azul con una "G" y una moneda de acento.
class GpagoBrandMark extends StatelessWidget {
  const GpagoBrandMark({super.key, this.size = 56});

  final double size;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: SizedBox(
        width: size,
        height: size,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              width: size,
              height: size,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(size * 0.3),
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [GpagoTokens.primary, GpagoTokens.primaryDeep],
                ),
              ),
              child: Text(
                'G',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: size * 0.55,
                  fontWeight: FontWeight.w800,
                  height: 1,
                ),
              ),
            ),
            Positioned(
              right: -size * 0.04,
              bottom: -size * 0.04,
              child: Container(
                width: size * 0.3,
                height: size * 0.3,
                decoration: BoxDecoration(
                  color: GpagoTokens.accent,
                  shape: BoxShape.circle,
                  border: Border.all(color: GpagoTokens.canvas, width: 2),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Cuadro redondeado con un icono (categorías, acciones, filas de ajustes).
class GpagoIconTile extends StatelessWidget {
  const GpagoIconTile({
    super.key,
    required this.icon,
    this.size = 44,
    this.background = GpagoTokens.primarySoft,
    this.foreground = GpagoTokens.primary,
  });

  final IconData icon;
  final double size;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(size * 0.3),
        ),
        child: Icon(icon, color: foreground, size: size * 0.52),
      ),
    );
  }
}

/// Círculo con iniciales (no usa fotos que el proyecto no entrega).
class GpagoAvatar extends StatelessWidget {
  const GpagoAvatar({super.key, required this.nombre, this.size = 48});

  final String nombre;
  final double size;

  String get _iniciales {
    final partes = nombre
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (partes.isEmpty) return 'G';
    final a = partes.first.substring(0, 1).toUpperCase();
    final b = partes.length > 1 ? partes[1].substring(0, 1).toUpperCase() : '';
    return '$a$b';
  }

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: const BoxDecoration(
          color: GpagoTokens.primarySoft,
          shape: BoxShape.circle,
        ),
        child: Text(
          _iniciales,
          style: TextStyle(
            color: GpagoTokens.primary,
            fontSize: size * 0.38,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

/// Título de sección con acción opcional.
class GpagoSectionHeader extends StatelessWidget {
  const GpagoSectionHeader({
    super.key,
    required this.title,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              title,
              style: GpagoTokens.subtitleStyle.copyWith(fontSize: 18),
            ),
          ),
        ),
        if (actionLabel != null && onAction != null)
          TextButton(onPressed: onAction, child: Text(actionLabel!)),
      ],
    );
  }
}

/// Distintivo con icono y texto (el color nunca es el único indicador).
class GpagoStatusPill extends StatelessWidget {
  const GpagoStatusPill({
    super.key,
    required this.label,
    required this.icon,
    required this.ink,
    required this.background,
  });

  const GpagoStatusPill.success({super.key, required this.label})
    : icon = Icons.check_circle_rounded,
      ink = GpagoTokens.successInk,
      background = GpagoTokens.successBg;

  const GpagoStatusPill.pending({super.key, required this.label})
    : icon = Icons.schedule_rounded,
      ink = GpagoTokens.pendingInk,
      background = GpagoTokens.pendingBg;

  final String label;
  final IconData icon;
  final Color ink;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: ink),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              label,
              style: TextStyle(
                color: ink,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Estado de carga uniforme.
class GpagoLoadingState extends StatelessWidget {
  const GpagoLoadingState({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48),
      child: Center(
        child: Semantics(
          liveRegion: true,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircularProgressIndicator(),
              const SizedBox(height: 16),
              Text(
                message,
                style: GpagoTokens.bodyStyle,
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Estado vacío / sin resultados con icono, texto y acción opcional.
class GpagoEmptyState extends StatelessWidget {
  const GpagoEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.description,
    this.action,
  });

  final IconData icon;
  final String title;
  final String description;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            GpagoIconTile(icon: icon, size: 64),
            const SizedBox(height: 16),
            Text(
              title,
              style: GpagoTokens.subtitleStyle,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              description,
              style: GpagoTokens.helpStyle,
              textAlign: TextAlign.center,
            ),
            if (action != null) ...[const SizedBox(height: 16), action!],
          ],
        ),
      ),
    );
  }
}

/// Fila de ajustes / datos: icono, título, subtítulo y control final.
class GpagoSettingsTile extends StatelessWidget {
  const GpagoSettingsTile({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
    this.destructive = false,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final ink = destructive ? GpagoTokens.rejectedInk : GpagoTokens.ink;
    return InkWell(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: GpagoTokens.minTouchTarget),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            children: [
              GpagoIconTile(
                icon: icon,
                size: 40,
                background: destructive
                    ? GpagoTokens.rejectedBg
                    : GpagoTokens.primarySoft,
                foreground: destructive
                    ? GpagoTokens.rejectedInk
                    : GpagoTokens.primary,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: GpagoTokens.bodyStyle.copyWith(
                        color: ink,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (subtitle != null)
                      Text(subtitle!, style: GpagoTokens.helpStyle),
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 8), trailing!],
              if (trailing == null && onTap != null)
                const Icon(
                  Icons.chevron_right_rounded,
                  color: GpagoTokens.muted,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Tarjeta que agrupa filas con separadores (secciones del perfil).
class GpagoSection extends StatelessWidget {
  const GpagoSection({super.key, required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) rows.add(const Divider(indent: 68));
      rows.add(children[i]);
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
          child: Semantics(
            header: true,
            child: Text(
              title,
              style: GpagoTokens.helpStyle.copyWith(
                fontWeight: FontWeight.w700,
                letterSpacing: 0.4,
              ),
            ),
          ),
        ),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(children: rows),
        ),
      ],
    );
  }
}

/// Panel de saldo con identidad propia de GPago (degradado azul profundo).
class GpagoBalancePanel extends StatefulWidget {
  const GpagoBalancePanel({
    super.key,
    required this.cuenta,
    this.cuentasTotales = 1,
    this.titular,
  });

  /// Nombre del titular (del backend); si falta no se muestra.
  final String? titular;

  /// Cuenta propia que entrega el backend; `null` si no hay una activa.
  final CuentaPropiaDto? cuenta;
  final int cuentasTotales;

  @override
  State<GpagoBalancePanel> createState() => _GpagoBalancePanelState();
}

class _GpagoBalancePanelState extends State<GpagoBalancePanel> {
  bool _oculto = false;

  @override
  Widget build(BuildContext context) {
    final cuenta = widget.cuenta;
    final monto = cuenta == null
        ? 'Sin cuenta activa'
        : (_oculto ? '\$ ••••••' : GpagoTokens.formatMxn(cuenta.saldo));

    return Semantics(
      container: true,
      label: cuenta == null
          ? 'Saldo no disponible: sin cuenta activa'
          : 'Saldo en cuenta ${_oculto ? 'oculto' : GpagoTokens.formatMxn(cuenta.saldo)}',
      child: ClipRRect(
        borderRadius: BorderRadius.circular(GpagoTokens.radiusPanel),
        child: Container(
          width: double.infinity,
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [GpagoTokens.primary, GpagoTokens.primaryDeep],
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                right: -40,
                top: -40,
                child: _Orb(size: 150, alpha: 0.10),
              ),
              Positioned(
                right: 40,
                bottom: -50,
                child: _Orb(size: 110, alpha: 0.07),
              ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const ExcludeSemantics(
                          child: Padding(
                            padding: EdgeInsets.only(right: 8),
                            child: Icon(
                              Icons.contactless_rounded,
                              color: Colors.white70,
                              size: 22,
                            ),
                          ),
                        ),
                        const Expanded(
                          child: Text(
                            'Saldo en cuenta',
                            style: TextStyle(
                              color: Color(0xFFD3EFE1),
                              fontSize: 14,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                        if (cuenta != null)
                          IconButton(
                            key: const Key('balance_visibility_button'),
                            tooltip: _oculto ? 'Mostrar saldo' : 'Ocultar saldo',
                            onPressed: () => setState(() => _oculto = !_oculto),
                            color: Colors.white,
                            icon: Icon(
                              _oculto
                                  ? Icons.visibility_off_rounded
                                  : Icons.visibility_rounded,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      monto,
                      key: const Key('balance_amount'),
                      style: GpagoTokens.amountStyle.copyWith(
                        color: Colors.white,
                        fontSize: cuenta == null ? 22 : 32,
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (cuenta != null &&
                        (widget.titular ?? '').trim().isNotEmpty) ...[
                      Text(
                        widget.titular!.trim().toUpperCase(),
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 13,
                          letterSpacing: 1.2,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 4),
                    ],
                    if (cuenta != null)
                      Wrap(
                        spacing: 12,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            _enmascarar(cuenta.numeroCuenta),
                            style: const TextStyle(
                              color: Colors.white,
                              fontFamily: 'monospace',
                              fontSize: 14,
                            ),
                          ),
                          if (widget.cuentasTotales > 1)
                            Text(
                              '+${widget.cuentasTotales - 1} cuenta(s) más en Perfil',
                              style: const TextStyle(
                                color: Color(0xFFD3EFE1),
                                fontSize: 13,
                              ),
                            ),
                        ],
                      )
                    else
                      const Text(
                        'Cuando el servidor registre una cuenta activa, tu saldo aparecerá aquí.',
                        style: TextStyle(color: Color(0xFFD3EFE1), fontSize: 14),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static String _enmascarar(String numero) {
    final n = numero.trim();
    if (n.length <= 4) return n;
    return '•••• ${n.substring(n.length - 4)}';
  }
}

class _Orb extends StatelessWidget {
  const _Orb({required this.size, required this.alpha});

  final double size;
  final double alpha;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: Colors.white.withValues(alpha: alpha),
        ),
      ),
    );
  }
}
