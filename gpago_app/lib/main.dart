import 'package:flutter/material.dart';
import 'widgets/gpago_motion.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'controllers/auth_controller.dart';
import 'models/auth_models.dart';
import 'screens/auth_screens.dart';
import 'screens/landing_screen.dart';
import 'services/gpago_api_client.dart';
import 'services/session_storage.dart';
import 'theme/gpago_theme.dart';
import 'widgets/gpago_notifier.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await dotenv.load(fileName: '.env');
  final controller = AuthController(
    apiClient: GpagoApiClient(
      baseUrl: GPagoApp.apiBaseUrl,
      plataforma: PlataformaCliente.android,
    ),
    storage: PlatformSecureSessionStorage(),
  );
  runApp(GPagoApp(controller: controller, mostrarPortada: true));
}

class GPagoApp extends StatefulWidget {
  const GPagoApp({super.key, this.controller, this.mostrarPortada = false});

  final AuthController? controller;

  /// Muestra la portada (inicio de la web) antes del login al abrir la app.
  final bool mostrarPortada;

  static String get apiBaseUrl => dotenv.get('API_BASE_URL');

  @override
  State<GPagoApp> createState() => _GPagoAppState();
}

class _GPagoAppState extends State<GPagoApp> {
  late final AuthController _controller;
  late final bool _ownsController;
  final GpagoNotifier _notifier = GpagoNotifier();
  late bool _portada = widget.mostrarPortada;
  bool _abrirRegistro = false;

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller =
        widget.controller ??
        AuthController(
          apiClient: GpagoApiClient(
            baseUrl: GPagoApp.apiBaseUrl,
            plataforma: PlataformaCliente.android,
          ),
          storage: PlatformSecureSessionStorage(),
        );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _controller.restoreSession();
    });
  }

  @override
  void dispose() {
    _notifier.dismissAll();
    if (_ownsController) {
      _controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'GPago',
      debugShowCheckedModeBanner: false,
      theme: GpagoTokens.lightTheme(),
      scrollBehavior: const GpagoScrollBehavior(),
      builder: (context, child) => GpagoNotifierScope(
        notifier: _notifier,
        child: _notifier.host(child: child ?? const SizedBox.shrink()),
      ),
      home: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          return switch (_controller.stage) {
            AuthStage.restoring => const _RestoringSessionView(),
            AuthStage.login when _portada => LandingScreen(
              onLogin: () => setState(() => _portada = false),
              onRegister: () => setState(() {
                _portada = false;
                _abrirRegistro = true;
              }),
            ),
            AuthStage.login => LoginScreen(
              controller: _controller,
              abrirRegistroAlInicio: _abrirRegistro,
              alAbrirRegistro: () => _abrirRegistro = false,
            ),
            AuthStage.otpVerification => OtpVerificationScreen(
              controller: _controller,
            ),
            AuthStage.sessionConflict => SessionConflictScreen(
              controller: _controller,
            ),
            AuthStage.authenticated => ProtectedHomeScreen(
              controller: _controller,
            ),
          };
        },
      ),
    );
  }
}

class _RestoringSessionView extends StatelessWidget {
  const _RestoringSessionView();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                CircularProgressIndicator(),
                SizedBox(height: 16),
                Text(
                  'Verificando sesión segura...',
                  style: GpagoTokens.bodyStyle,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
