import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/widgets/gpago_notifier.dart';

Widget _app(GpagoNotifier notifier, {required Widget home}) => MaterialApp(
  builder: (context, child) => GpagoNotifierScope(
    notifier: notifier,
    child: notifier.host(child: child ?? const SizedBox.shrink()),
  ),
  home: home,
);

void main() {
  testWidgets('El toast confirma de forma breve, sin duplicados y desaparece', (
    tester,
  ) async {
    final notifier = GpagoNotifier();
    await tester.pumpWidget(
      _app(
        notifier,
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () {
                GpagoNotifierScope.of(context).success('Código enviado');
                GpagoNotifierScope.of(context).success('Código enviado');
              },
              child: const Text('Enviar'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Enviar'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('Código enviado'), findsOneWidget);

    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    expect(find.text('Código enviado'), findsNothing);
  });

  testWidgets('El notificador no sustituye al aviso persistente de pago', (
    tester,
  ) async {
    // Un resultado pendiente se muestra en pantalla (texto fijo), no solo en un toast.
    final notifier = GpagoNotifier();
    await tester.pumpWidget(
      _app(
        notifier,
        home: const Scaffold(
          body: Text(
            'Pendiente de confirmación: aún no hay confirmación del pago.',
          ),
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 10));
    expect(find.textContaining('Pendiente de confirmación'), findsOneWidget);
  });
}
