import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gpago_app/screens/landing_screen.dart';

void main() {
  testWidgets('la portada muestra el mensaje y sus accesos', (tester) async {
    var login = 0;
    var registro = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: LandingScreen(
          onLogin: () => login++,
          onRegister: () => registro++,
          conVideo: false,
        ),
      ),
    );
    // La flecha del pie repite su animación: no se usa pumpAndSettle.
    await tester.pump(const Duration(milliseconds: 800));

    expect(find.text('Pagos de servicios y recargas'), findsOneWidget);
    expect(find.text('Todo empieza con un paso.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('landing_login_button')));
    await tester.tap(find.byKey(const Key('landing_register_button')));
    await tester.tap(find.byKey(const Key('landing_top_login')));
    await tester.tap(find.byKey(const Key('landing_top_register')));
    expect(login, 2);
    expect(registro, 2);
  });
}
