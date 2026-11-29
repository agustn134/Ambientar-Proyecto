import 'package:flutter/material.dart';

/// Movimiento de GPago: transiciones de ruta y entradas suaves.
///
/// Todo respeta el ajuste del sistema "reducir animaciones"
/// (`MediaQuery.disableAnimationsOf`): en ese caso no hay movimiento.

/// Transición de rutas: la pantalla entra deslizándose y con fundido; la que
/// queda atrás se desvanece ligeramente.
class GpagoPageTransitionsBuilder extends PageTransitionsBuilder {
  const GpagoPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (MediaQuery.disableAnimationsOf(context)) return child;

    final enter = CurvedAnimation(
      parent: animation,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeInCubic,
    );
    final leave = CurvedAnimation(
      parent: secondaryAnimation,
      curve: Curves.easeInOut,
    );

    return FadeTransition(
      opacity: Tween<double>(begin: 1, end: 0.0).animate(leave),
      child: SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0.0, 0.08),
          end: Offset.zero,
        ).animate(enter),
        child: FadeTransition(opacity: enter, child: child),
      ),
    );
  }
}

/// Entrada con fundido y desplazamiento corto. Usar `index` para escalonar
/// listas: los elementos posteriores tardan un poco más en aparecer.
class GpagoFadeSlide extends StatelessWidget {
  const GpagoFadeSlide({
    super.key,
    required this.child,
    this.index = 0,
    this.offset = 18,
  });

  final Widget child;
  final int index;
  final double offset;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    final capped = index > 8 ? 8 : index;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: 320 + capped * 70),
      curve: Curves.easeOutCubic,
      child: child,
      builder: (context, value, child) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, offset * (1 - value)),
            child: child,
          ),
        );
      },
    );
  }
}
