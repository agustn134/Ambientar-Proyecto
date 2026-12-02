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

/// Desplazamiento con rebote suave en todas las listas de la app.
class GpagoScrollBehavior extends MaterialScrollBehavior {
  const GpagoScrollBehavior();

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) =>
      const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics());
}

/// Respuesta al toque: el contenido se encoge un poco mientras se mantiene
/// presionado. No intercepta el gesto, así que convive con `InkWell`.
class GpagoPressable extends StatefulWidget {
  const GpagoPressable({super.key, required this.child, this.scale = 0.97});

  final Widget child;
  final double scale;

  @override
  State<GpagoPressable> createState() => _GpagoPressableState();
}

class _GpagoPressableState extends State<GpagoPressable> {
  bool _presionado = false;

  void _set(bool v) {
    if (_presionado != v) setState(() => _presionado = v);
  }

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return widget.child;
    return Listener(
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _presionado ? widget.scale : 1,
        duration: const Duration(milliseconds: 120),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
  }
}
