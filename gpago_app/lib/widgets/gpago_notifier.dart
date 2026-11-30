import 'package:flutter/material.dart';
import 'package:my_toastify/my_toastify.dart';

import '../theme/gpago_theme.dart';

/// Servicio único para avisos temporales de GPago.
///
/// Usa `my_toastify` (ToastifyHost + ToastifyController) y concentra aquí el
/// estilo para que las pantallas no repitan llamadas ni colores:
/// esquinas de 8 px, sombra ligera, animación breve sin rebote y posición
/// superior, de modo que no tape campos, teclado ni botones principales.
///
/// Reglas de uso:
/// - Toast: solo confirmaciones breves («Código enviado», «Copiado»).
/// - Error de validación: junto al campo, no aquí.
/// - Resultados de pago pendientes o que requieren acción: aviso persistente
///   en pantalla (`GpagoStatusPill`/tarjetas), nunca solo un toast.
/// - No incluir datos sensibles (tokens, referencias completas, códigos).
class GpagoNotifier {
  GpagoNotifier({ToastifyController? controller})
    : _controller = controller ?? ToastifyController(
        maxVisibleToasts: 2,
        queuePolicy: ToastQueuePolicy.replaceOldest,
        theme: ToastifyThemeData(
          successColor: GpagoTokens.successInk,
          errorColor: GpagoTokens.rejectedInk,
          warningColor: GpagoTokens.pendingInk,
          infoColor: GpagoTokens.primary,
          surfaceColor: GpagoTokens.surface,
          foregroundColor: GpagoTokens.ink,
          borderRadius: BorderRadius.circular(8),
          boxShadow: const [
            BoxShadow(
              color: Color(0x290F172A),
              blurRadius: 6,
              offset: Offset(0, 2),
            ),
          ],
        ),
      );

  final ToastifyController _controller;

  static const Duration _duracion = Duration(seconds: 4);
  static const Duration _animacion = Duration(milliseconds: 160);

  /// Envuelve la app una sola vez (en `MaterialApp.builder`).
  Widget host({required Widget child}) =>
      ToastifyHost(controller: _controller, child: child);

  /// Confirmación breve y exitosa.
  String success(String message) => _mostrar(message, ToastType.success);

  /// Información neutra y breve.
  String info(String message) => _mostrar(message, ToastType.info);

  /// Aviso de atención que no requiere decisión inmediata.
  String warning(String message) => _mostrar(message, ToastType.warning);

  /// Error breve y recuperable. Los errores de campo y los resultados de pago
  /// deben mostrarse en pantalla, no solo aquí.
  String error(String message) => _mostrar(message, ToastType.error);

  void dismissAll() => _controller.dismissAll();

  String _mostrar(String message, ToastType type) {
    return _controller.show(
      message: message,
      type: type,
      position: ToastPosition.top,
      duration: _duracion,
      animationDuration: _animacion,
      appearCurve: Curves.easeOut,
      dismissCurve: Curves.easeIn,
      deduplicationKey: '${type.name}:$message',
      semanticLabel: message,
      announceToScreenReader: true,
    );
  }
}

/// Entrega el [GpagoNotifier] a las pantallas sin variables globales.
class GpagoNotifierScope extends InheritedWidget {
  const GpagoNotifierScope({
    super.key,
    required this.notifier,
    required super.child,
  });

  final GpagoNotifier notifier;

  static GpagoNotifier of(BuildContext context) {
    final scope = context
        .dependOnInheritedWidgetOfExactType<GpagoNotifierScope>();
    assert(scope != null, 'Falta GpagoNotifierScope sobre esta pantalla.');
    return scope?.notifier ?? _respaldo;
  }

  static final GpagoNotifier _respaldo = GpagoNotifier();

  @override
  bool updateShouldNotify(GpagoNotifierScope oldWidget) =>
      notifier != oldWidget.notifier;
}
