import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../validation/captura_filtros.dart';
import '../controllers/auth_controller.dart';
import '../controllers/catalog_controller.dart';
import '../controllers/history_controller.dart';
import '../models/auth_models.dart';
import '../models/catalog_models.dart';
import '../models/history_models.dart';
import '../models/registro_models.dart';
import '../validation/gpago_validators.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_notifier.dart';
import '../widgets/gpago_widgets.dart';
import 'catalog_screens.dart';
import 'history_screens.dart';
import 'home_screens.dart';
import 'profile_screens.dart';
import '../controllers/fondeo_controller.dart';
import 'fondeo_screens.dart';
import 'purchase_screens.dart';
import 'registro_screens.dart';
import 'gestion_screens.dart';
import 'restablecimiento_screen.dart';

class _CenteredFormShell extends StatelessWidget {
  const _CenteredFormShell({required this.child, this.showBrand = false});

  final Widget child;
  final bool showBrand;

  @override
  Widget build(BuildContext context) {
    if (showBrand) {
      return LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 900;
          return Stack(
            children: [
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: constraints.maxHeight,
                child: ExcludeSemantics(
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Image.asset(
                        'assets/gpago-access.png',
                        fit: BoxFit.cover,
                        alignment: wide
                            ? Alignment.center
                            : const Alignment(0.65, -0.2),
                        errorBuilder: (_, error, stack) =>
                            const ColoredBox(color: GpagoTokens.primarySoft),
                      ),
                      if (!wide)
                        const DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              stops: [0, 0.4, 1],
                              colors: [
                                Color(0x4D00348C),
                                Color(0x73005BE2),
                                Color(0xD1002466),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              SafeArea(
                child: SingleChildScrollView(
                  padding: EdgeInsets.fromLTRB(
                    wide ? 64 : 16,
                    wide
                        ? 40
                        : (constraints.maxHeight * 0.14).clamp(72.0, 120.0),
                    wide ? 64 : 16,
                    24,
                  ),
                  child: Align(
                    alignment: wide
                        ? Alignment.centerLeft
                        : Alignment.topCenter,
                    child: Container(
                      constraints: const BoxConstraints(
                        maxWidth: GpagoTokens.maxFormWidth,
                      ),
                      padding: const EdgeInsets.fromLTRB(0, 28, 0, 12),
                      decoration: BoxDecoration(
                        color: GpagoTokens.surface,
                        borderRadius: BorderRadius.circular(28),
                        boxShadow: const [
                          BoxShadow(
                            color: Color(0x140F2448),
                            blurRadius: 40,
                            offset: Offset(0, 12),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const _BrandHeader(),
                          const SizedBox(height: 24),
                          child,
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      );
    }
    return SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              maxWidth: GpagoTokens.maxFormWidth,
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _BrandHeader extends StatelessWidget {
  const _BrandHeader();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const GpagoBrandMark(size: 38),
            const SizedBox(width: 12),
            Text(
              'GPago',
              style: GpagoTokens.titleStyle.copyWith(
                fontWeight: FontWeight.w800,
                color: GpagoTokens.primaryDeep,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        const Text(
          'Paga tus servicios de forma segura',
          style: GpagoTokens.helpStyle,
          textAlign: TextAlign.center,
        ),
      ],
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.controller,
    this.abrirRegistroAlInicio = false,
    this.alAbrirRegistro,
  });

  final AuthController controller;

  /// Abre el registro al mostrarse (viene de «Crear cuenta» en la portada).
  final bool abrirRegistroAlInicio;

  /// Se avisa al abrirlo para que no se repita si el login se reconstruye.
  final VoidCallback? alAbrirRegistro;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _correoController = TextEditingController();
  final _passwordController = TextEditingController();
  final _correoFocus = FocusNode();
  final _passwordFocus = FocusNode();
  bool _obscurePassword = true;
  bool _avisoSesionAbierto = false;
  RegistroExitoso? _registroExitoso;

  @override
  void initState() {
    super.initState();
    // Fuera de la fase de construcción: la comprobación notifica al controlador.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      widget.controller.comprobarDisponibilidad();
      if (widget.abrirRegistroAlInicio) {
        widget.alAbrirRegistro?.call();
        _abrirRegistro();
      }
    });
  }

  @override
  void dispose() {
    _correoController.dispose();
    _passwordController.dispose();
    _correoFocus.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (widget.controller.isBusy ||
        widget.controller.availability == ApiAvailability.checking) {
      return;
    }
    if (!(_formKey.currentState?.validate() ?? false)) {
      // Lleva el foco al primer campo con error (también para teclado/lector).
      if (GpagoValidators.correo(_correoController.text) != null) {
        _correoFocus.requestFocus();
      } else {
        _passwordFocus.requestFocus();
      }
      return;
    }
    if (_registroExitoso != null) setState(() => _registroExitoso = null);
    await widget.controller.iniciarLogin(
      correo: _correoController.text.trim(),
      password: _passwordController.text,
    );
  }

  Future<void> _abrirRegistro() async {
    final resultado = await Navigator.of(context).push<RegistroExitoso>(
      MaterialPageRoute(
        builder: (_) => RegistroScreen(apiClient: widget.controller.apiClient),
      ),
    );
    if (!mounted || resultado == null) return;
    setState(() {
      _registroExitoso = resultado;
      // Solo el correo (no es secreto); la contraseña la escribe la persona.
      if (resultado.correo != null) _correoController.text = resultado.correo!;
      _passwordController.clear();
    });
    _passwordFocus.requestFocus();
  }

  void _mostrarAvisoSesionSiHaceFalta() {
    if (!widget.controller.hasSessionExpiredNotice || _avisoSesionAbierto) return;
    _avisoSesionAbierto = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) {
        _avisoSesionAbierto = false;
        return;
      }
      await mostrarAvisoSesionTerminada(context);
      _avisoSesionAbierto = false;
      widget.controller.descartarAvisoSesionExpirada();
    });
  }

  @override
  Widget build(BuildContext context) {
    final ctrl = widget.controller;
    final feedback = ctrl.feedback;
    _mostrarAvisoSesionSiHaceFalta();

    return Scaffold(
      body: _CenteredFormShell(
        showBrand: true,
        child: Card(
          shape: const RoundedRectangleBorder(),
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: FocusTraversalGroup(
              policy: OrderedTraversalPolicy(),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Semantics(
                      header: true,
                      child: const Text(
                        'Iniciar sesión',
                        style: GpagoTokens.titleStyle,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Ingresa tus credenciales para recibir un código de verificación en tu correo.',
                      style: GpagoTokens.helpStyle,
                    ),
                    if (feedback != null) ...[
                      const SizedBox(height: 16),
                      GpagoStatusBanner(
                        tone: feedback.tone,
                        title: feedback.title,
                        description: feedback.description,
                      ),
                    ],
                    if (ctrl.availability == ApiAvailability.checking) ...[
                      const SizedBox(height: 16),
                      const _ConnectingBanner(),
                    ] else if (ctrl.availability ==
                        ApiAvailability.unavailable) ...[
                      const SizedBox(height: 16),
                      GpagoStatusBanner(
                        tone: GpagoBannerTone.network,
                        title:
                            ctrl.availabilityError?.titulo ??
                            'Sin conexión con GPago',
                        description:
                            ctrl.availabilityError?.mensaje ??
                            'No se pudo comprobar la conexión con GPago.',
                        action: OutlinedButton.icon(
                          key: const Key('login_availability_retry_button'),
                          onPressed: ctrl.comprobarDisponibilidad,
                          icon: const Icon(Icons.refresh_rounded),
                          label: const Text('Reintentar conexión'),
                        ),
                      ),
                    ],
                    if (_registroExitoso != null) ...[
                      const SizedBox(height: 16),
                      const GpagoStatusBanner(
                        key: Key('login_registro_exitoso_banner'),
                        tone: GpagoBannerTone.success,
                        title: 'Cuenta creada',
                        description: 'Ya puedes iniciar sesión con tu correo y la contraseña que elegiste. Te enviaremos un código de verificación a tu correo.',
                      ),
                    ],
                    const SizedBox(height: 20),
                    TextFormField(
                      key: const Key('login_correo_field'),
                      controller: _correoController,
                      focusNode: _correoFocus,
                      autovalidateMode: AutovalidateMode.onUserInteraction,
                      onFieldSubmitted: (_) => _passwordFocus.requestFocus(),
                      enabled: !ctrl.isBusy,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      inputFormatters: const [GpagoFiltros.correo],
                      autofillHints: const [AutofillHints.email],
                      decoration: const InputDecoration(
                        labelText: 'Correo electrónico',
                        hintText: 'usuario@dominio.com',
                        helperText: 'Máximo 100 caracteres',
                      ),
                      validator: GpagoValidators.correo,
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      key: const Key('login_password_field'),
                      controller: _passwordController,
                      focusNode: _passwordFocus,
                      enabled: !ctrl.isBusy,
                      obscureText: _obscurePassword,
                      textInputAction: TextInputAction.done,
                      inputFormatters: const [GpagoFiltros.password],
                      onFieldSubmitted: (_) => _submit(),
                      decoration: InputDecoration(
                        labelText: 'Contraseña',
                        helperText: 'Protegida con verificación en dos pasos',
                        suffixIcon: IconButton(
                          tooltip: _obscurePassword
                              ? 'Mostrar contraseña'
                              : 'Ocultar contraseña',
                          onPressed: () {
                            setState(
                              () => _obscurePassword = !_obscurePassword,
                            );
                          },
                          icon: Icon(
                            _obscurePassword
                                ? Icons.visibility_rounded
                                : Icons.visibility_off_rounded,
                          ),
                        ),
                      ),
                      validator: GpagoValidators.password,
                    ),
                    const SizedBox(height: 24),
                    ElevatedButton(
                      key: const Key('login_submit_button'),
                      onPressed:
                          (ctrl.isBusy ||
                              ctrl.availability == ApiAvailability.checking)
                          ? null
                          : _submit,
                      child: ctrl.isBusy
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Text('Continuar'),
                    ),
                    const SizedBox(height: 8),
                    TextButton(
                      key: const Key('login_crear_cuenta_button'),
                      onPressed: ctrl.isBusy ? null : _abrirRegistro,
                      child: const Text('¿No tienes cuenta? Crear cuenta'),
                    ),
                    TextButton(
                      onPressed: ctrl.isBusy
                          ? null
                          : () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) =>
                                    RestablecimientoScreen(api: ctrl.apiClient),
                              ),
                            ),
                      child: const Text('¿Olvidaste tu contraseña?'),
                    ),
                    const SizedBox(height: 16),
                    const _WelcomeSummaryCard(),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _WelcomeSummaryCard extends StatelessWidget {
  const _WelcomeSummaryCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('login_welcome_summary'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: GpagoTokens.surfaceSoft,
        borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
        border: Border.all(color: GpagoTokens.hairline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Pagos de servicios y recargas en un solo lugar',
            style: GpagoTokens.bodyStyle.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          const Text(
            '• Catálogo sincronizado y prevalidación antes de confirmar.\n'
            '• Verificación en dos pasos y clave de idempotencia.\n'
            '• Historial por estado y comprobantes con UPC y leyenda.',
            style: GpagoTokens.helpStyle,
          ),
        ],
      ),
    );
  }
}

/// Traducción nativa de la pantalla Stitch "Sesión expirada o revocada" (`45a28c055a6f4b7c909f05f9d6fc3037`).
class _ConnectingBanner extends StatelessWidget {
  const _ConnectingBanner();

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('login_connecting_banner'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: GpagoTokens.networkBg,
        borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
      ),
      child: Semantics(
        liveRegion: true,
        child: const Row(
          children: [
            SizedBox(
              width: 20,
              height: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
            SizedBox(width: 12),
            Expanded(
              child: Text(
                'Conectando con GPago. El primer acceso puede tardar un poco',
                style: TextStyle(
                  color: GpagoTokens.networkInk,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ventana emergente (como en la Web) que explica por qué terminó la sesión.
/// Se puede cerrar tocando fuera o con «Entendido»; no bloquea la navegación del login.
Future<void> mostrarAvisoSesionTerminada(BuildContext context) {
  return showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      key: const Key('session_expired_notice_card'),
      icon: const Icon(
        Icons.verified_user_rounded,
        color: GpagoTokens.pendingInk,
        size: 32,
      ),
      title: const Text(
        'Tu sesión ha dejado de estar activa',
        textAlign: TextAlign.center,
      ),
      content: const SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '• Se cerraron las rutas protegidas de esta sesión.',
              style: GpagoTokens.helpStyle,
            ),
            SizedBox(height: 8),
            Text(
              '• Se eliminó el token JWT del almacenamiento seguro local.',
              style: GpagoTokens.helpStyle,
            ),
            SizedBox(height: 8),
            Text(
              '• Ninguna operación nueva puede enviarse hasta autenticar de nuevo.',
              style: GpagoTokens.helpStyle,
            ),
          ],
        ),
      ),
      actionsAlignment: MainAxisAlignment.center,
      actions: [
        FilledButton(
          key: const Key('session_expired_ack_button'),
          onPressed: () => Navigator.of(ctx).pop(),
          child: const Text('Entendido'),
        ),
      ],
    ),
  );
}

/// Pregunta antes de cerrar la sesión. Devuelve `true` solo si la persona confirma.
Future<bool> confirmarCierreSesion(BuildContext context) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      key: const Key('logout_confirm_dialog'),
      icon: const Icon(Icons.logout_rounded, size: 32),
      title: const Text('¿Cerrar sesión?', textAlign: TextAlign.center),
      content: const Text(
        'Para volver a entrar tendrás que iniciar sesión y confirmar el código que enviamos a tu correo.',
        textAlign: TextAlign.center,
      ),
      actionsPadding: const EdgeInsets.fromLTRB(24, 0, 24, 20),
      actions: [
        // Un solo hijo con dos botones de igual ancho, uno junto al otro.
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                key: const Key('logout_cancel_button'),
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('Cancelar'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: FilledButton(
                key: const Key('logout_confirm_button'),
                onPressed: () => Navigator.of(ctx).pop(true),
                child: const Text('Cerrar sesión', textAlign: TextAlign.center),
              ),
            ),
          ],
        ),
      ],
    ),
  );
  return r == true;
}

/// Traducción nativa de la pantalla Stitch "Verificación en dos pasos" (`8a6c751244c2493b9c5e16ab2b35077d`).
class OtpVerificationScreen extends StatefulWidget {
  const OtpVerificationScreen({super.key, required this.controller});

  final AuthController controller;

  @override
  State<OtpVerificationScreen> createState() => _OtpVerificationScreenState();
}

class _OtpVerificationScreenState extends State<OtpVerificationScreen> {
  final _formKey = GlobalKey<FormState>();
  final _otpController = TextEditingController();
  final _otpFocus = FocusNode();
  Timer? _timer;
  Duration _remaining = Duration.zero;

  @override
  void initState() {
    super.initState();
    _syncRemaining();
    _timer = Timer.periodic(
      const Duration(seconds: 1),
      (_) => _syncRemaining(),
    );
  }

  @override
  void didUpdateWidget(covariant OtpVerificationScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    _syncRemaining();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _otpController.dispose();
    _otpFocus.dispose();
    super.dispose();
  }

  void _syncRemaining() {
    final desafio = widget.controller.desafio;
    if (desafio == null) return;
    final diff = desafio.expiresAt.toUtc().difference(
      widget.controller.nowUtc(),
    );
    final next = diff.isNegative ? Duration.zero : diff;
    if (mounted && next != _remaining) {
      setState(() => _remaining = next);
    }
  }

  Future<void> _pegarCodigo() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    final raw = data?.text ?? '';
    final digits = raw.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.isNotEmpty) {
      final six = digits.length > 6 ? digits.substring(0, 6) : digits;
      _otpController.text = six;
      _otpController.selection = TextSelection.collapsed(offset: six.length);
    }
  }

  Future<void> _submit() async {
    if (widget.controller.isBusy) return;
    if (!(_formKey.currentState?.validate() ?? false)) {
      _otpFocus.requestFocus();
      return;
    }
    await widget.controller.verificarOtp(_otpController.text);
  }

  String _formatCountdown(Duration d) {
    final minutes = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final seconds = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }

  @override
  Widget build(BuildContext context) {
    final ctrl = widget.controller;
    final desafio = ctrl.desafio;
    if (desafio == null) return const SizedBox.shrink();

    final expirado = _remaining == Duration.zero;
    final feedback = ctrl.feedback;

    return Scaffold(
      appBar: AppBar(
        title: const Text('GPago'),
        leading: IconButton(
          tooltip: 'Volver a inicio de sesión',
          onPressed: ctrl.isBusy ? null : ctrl.volverALogin,
          icon: const Icon(Icons.arrow_back_rounded),
        ),
      ),
      body: _CenteredFormShell(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              child: const Text(
                'Verificación en dos pasos',
                style: GpagoTokens.titleStyle,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Ingresa el código de 6 dígitos que enviamos a ${desafio.correoEnmascarado}. Este código de un solo uso caduca al agotarse el tiempo.',
              style: GpagoTokens.helpStyle,
            ),
            if (feedback != null) ...[
              const SizedBox(height: 16),
              GpagoStatusBanner(
                tone: feedback.tone,
                title: feedback.title,
                description: feedback.description,
              ),
            ],
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: FocusTraversalGroup(
                  policy: OrderedTraversalPolicy(),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextFormField(
                          key: const Key('otp_code_field'),
                          controller: _otpController,
                          focusNode: _otpFocus,
                          autofillHints: const [AutofillHints.oneTimeCode],
                          enabled: !ctrl.isBusy,
                          keyboardType: TextInputType.number,
                          textInputAction: TextInputAction.done,
                          onFieldSubmitted: (_) => _submit(),
                          maxLength: 6,
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                          ],
                          style: const TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 24,
                            letterSpacing: 6,
                            fontWeight: FontWeight.w600,
                            color: GpagoTokens.ink,
                          ),
                          decoration: InputDecoration(
                            labelText: 'Código de verificación (6 dígitos)',
                            hintText: '000000',
                            counterText: '',
                            suffixIconConstraints: const BoxConstraints(
                              minWidth: GpagoTokens.minTouchTarget,
                              minHeight: GpagoTokens.minTouchTarget,
                            ),
                            suffixIcon: TextButton.icon(
                              key: const Key('otp_paste_button'),
                              onPressed: ctrl.isBusy ? null : _pegarCodigo,
                              icon: const Icon(
                                Icons.content_paste_rounded,
                                size: 18,
                              ),
                              label: const Text('Pegar código'),
                            ),
                          ),
                          validator: GpagoValidators.otp,
                        ),
                        const SizedBox(height: 12),
                        Wrap(
                          spacing: 12,
                          runSpacing: 8,
                          alignment: WrapAlignment.spaceBetween,
                          children: [
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.schedule_rounded,
                                  size: 18,
                                  color: expirado
                                      ? GpagoTokens.rejectedInk
                                      : GpagoTokens.muted,
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  expirado
                                      ? 'Código expirado'
                                      : 'El código expira en ${_formatCountdown(_remaining)}',
                                  style: GpagoTokens.helpStyle.copyWith(
                                    color: expirado
                                        ? GpagoTokens.rejectedInk
                                        : GpagoTokens.muted,
                                    fontWeight: expirado
                                        ? FontWeight.w600
                                        : FontWeight.w400,
                                  ),
                                ),
                              ],
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.shield_rounded,
                                  size: 18,
                                  color: GpagoTokens.muted,
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  'Intentos restantes: ${desafio.intentosRestantes}',
                                  style: GpagoTokens.helpStyle,
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 20),
                        ElevatedButton(
                          key: const Key('otp_verify_button'),
                          onPressed: ctrl.isBusy ? null : _submit,
                          child: ctrl.isBusy
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Text('Verificar código'),
                        ),
                        const SizedBox(height: 8),
                        TextButton(
                          key: const Key('otp_resend_button'),
                          onPressed:
                              (ctrl.isBusy ||
                                  expirado ||
                                  desafio.reenviosRestantes <= 0)
                              ? null
                              : ctrl.reenviarOtp,
                          child: Text(
                            desafio.reenviosRestantes > 0
                                ? '¿No recibiste el código? Reenviar (${desafio.reenviosRestantes})'
                                : 'Sin reenvíos disponibles',
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class SessionConflictScreen extends StatelessWidget {
  const SessionConflictScreen({super.key, required this.controller});

  final AuthController controller;

  @override
  Widget build(BuildContext context) {
    final conflicto = controller.conflicto;
    if (conflicto == null) return const SizedBox.shrink();

    final feedback = controller.feedback;

    return Scaffold(
      appBar: AppBar(title: const Text('GPago · Sesión única')),
      body: _CenteredFormShell(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            GpagoStatusBanner(
              tone: GpagoBannerTone.pending,
              title: 'Sesión activa en otra plataforma',
              description:
                  'Detectamos una sesión vigente en GPago ${conflicto.plataformaActiva.etiqueta} '
                  '(iniciada ${_formatIsoLocal(conflicto.sesionActivaDesde)}). '
                  'Por seguridad solo puedes mantener una sesión activa a la vez.',
            ),
            if (feedback != null) ...[
              const SizedBox(height: 16),
              GpagoStatusBanner(
                tone: feedback.tone,
                title: feedback.title,
                description: feedback.description,
              ),
            ],
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Confirmación explícita',
                      style: GpagoTokens.subtitleStyle,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Si continúas, se cerrará inmediatamente la sesión en '
                      'GPago ${conflicto.plataformaActiva.etiqueta} y se autorizará '
                      'este acceso en GPago ${conflicto.plataformaNueva.etiqueta}.',
                      style: GpagoTokens.bodyStyle,
                    ),
                    const SizedBox(height: 24),
                    ElevatedButton(
                      key: const Key('conflict_confirm_button'),
                      onPressed: controller.isBusy
                          ? null
                          : controller.confirmarReemplazoSesion,
                      child: controller.isBusy
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Text('Cerrar sesión anterior y continuar'),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      key: const Key('conflict_cancel_button'),
                      onPressed: controller.isBusy
                          ? null
                          : controller.cancelarConflictoSesion,
                      child: const Text('Cancelar'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  static String _formatIsoLocal(DateTime utc) {
    final local = utc.toLocal();
    final y = local.year.toString().padLeft(4, '0');
    final m = local.month.toString().padLeft(2, '0');
    final d = local.day.toString().padLeft(2, '0');
    final hh = local.hour.toString().padLeft(2, '0');
    final mm = local.minute.toString().padLeft(2, '0');
    return '$d/$m/$y $hh:$mm';
  }
}

class ProtectedHomeScreen extends StatefulWidget {
  const ProtectedHomeScreen({super.key, required this.controller});

  final AuthController controller;

  @override
  State<ProtectedHomeScreen> createState() => _ProtectedHomeScreenState();
}

class _ProtectedHomeScreenState extends State<ProtectedHomeScreen> {
  late final CatalogController _catalogController;
  late final HistoryController _historyController;
  late final MisAbonosDemoController _misAbonosController;
  FondeoController? _fondeoController;
  int _selectedIndex = 0;

  bool get _esEjecutivo => widget.controller.perfil?.rol == 'EJECUTIVO';

  @override
  void initState() {
    super.initState();
    _catalogController = CatalogController(
      apiClient: widget.controller.apiClient,
    );
    _historyController = HistoryController(
      apiClient: widget.controller.apiClient,
    );
    _misAbonosController = MisAbonosDemoController(
      apiClient: widget.controller.apiClient,
    );
    if (_esEjecutivo) {
      _fondeoController = FondeoController(
        apiClient: widget.controller.apiClient,
        readAccessToken: () => widget.controller.tokens?.accessToken ?? '',
        onUnauthorized: _expulsarPorSesionInvalida,
      );
    }
  }

  @override
  void dispose() {
    _catalogController.dispose();
    _historyController.dispose();
    _misAbonosController.dispose();
    _fondeoController?.dispose();
    super.dispose();
  }

  Future<void> _expulsarPorSesionInvalida(GpagoApiException ex) async {
    _catalogController.limpiar();
    _historyController.limpiar();
    if (mounted) {
      Navigator.of(context).popUntil((route) => route.isFirst);
    }
    await widget.controller.manejarSesionNoAutorizada(ex);
  }

  Future<bool> _asegurarSesionVigente() async {
    final current = widget.controller.tokens;
    if (current != null && current.estaVigente(widget.controller.nowUtc())) {
      return true;
    }
    _catalogController.limpiar();
    _historyController.limpiar();
    if (mounted) {
      Navigator.of(context).popUntil((route) => route.isFirst);
    }
    await widget.controller.verificarVigenciaLocal();
    return false;
  }

  Future<void> _cargarCatalogo() async {
    if (!await _asegurarSesionVigente()) return;
    final token = widget.controller.tokens?.accessToken;
    if (token == null || token.isEmpty) return;
    await _catalogController.cargarProductos(
      accessToken: token,
      onUnauthorized: _expulsarPorSesionInvalida,
    );
  }

  Future<void> _cargarHistorial({int? page}) async {
    if (!await _asegurarSesionVigente()) return;
    final token = widget.controller.tokens?.accessToken;
    if (token == null || token.isEmpty) return;
    await _historyController.cargarPagina(
      accessToken: token,
      page: page ?? _historyController.currentPage,
      onUnauthorized: _expulsarPorSesionInvalida,
    );
  }

  Future<void> _aplicarFiltrosHistorial(
    FiltroEstadoHistorial estado,
    DateTime? desde,
    DateTime? hasta,
  ) async {
    if (!_historyController.aplicarFiltros(
      estado: estado,
      desde: desde,
      hasta: hasta,
    )) {
      if (!mounted) return;
      GpagoNotifierScope.of(context)
          .warning('La fecha inicial no puede ser posterior a la final.');
      return;
    }
    await _cargarHistorial(page: 0);
  }

  Future<void> _abrirDetalleHistorial(ComprobanteHistorialDto item) async {
    if (!await _asegurarSesionVigente()) return;
    final token = widget.controller.tokens?.accessToken;
    if (token == null || token.isEmpty || !mounted) return;
    unawaited(
      _historyController.cargarDetalle(
        accessToken: token,
        pagoId: item.id,
        onUnauthorized: _expulsarPorSesionInvalida,
      ),
    );
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: GpagoTokens.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => HistoryDetailSheet(
        controller: _historyController,
        initialItem: item,
        onRetryDetail: () async {
          if (!await _asegurarSesionVigente()) return;
          final currentToken = widget.controller.tokens?.accessToken;
          if (currentToken == null || currentToken.isEmpty) return;
          await _historyController.cargarDetalle(
            accessToken: currentToken,
            pagoId: item.id,
            onUnauthorized: _expulsarPorSesionInvalida,
          );
        },
      ),
    );
  }

  void _onDestinationSelected(int index) {
    final current = widget.controller.tokens;
    if (current == null || !current.estaVigente(widget.controller.nowUtc())) {
      unawaited(_asegurarSesionVigente());
      return;
    }
    setState(() => _selectedIndex = index);
    if (index == 1 && !_catalogController.hasLoadedOnce) {
      _cargarCatalogo();
    } else if (index == 2 && !_historyController.hasLoadedOnce) {
      _cargarHistorial(page: 0);
    } else if (index == 3 && !_misAbonosController.hasLoadedOnce) {
      _cargarMisAbonosDemo();
    }
  }

  Future<void> _cargarMisAbonosDemo() async {
    if (!await _asegurarSesionVigente()) return;
    final token = widget.controller.tokens?.accessToken;
    if (token == null || token.isEmpty) return;
    await _misAbonosController.cargar(
      accessToken: token,
      onUnauthorized: _expulsarPorSesionInvalida,
    );
  }

  Future<void> _abrirFlujoCompra(ProductoCatalogoDto producto) async {
    if (!await _asegurarSesionVigente()) return;
    final token = widget.controller.tokens?.accessToken;
    if (token == null || token.isEmpty || !mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => PurchaseFlowScreen(
          apiClient: widget.controller.apiClient,
          producto: producto,
          cuentas: widget.controller.cuentas,
          readAccessToken: () => widget.controller.tokens?.accessToken ?? '',
          onUnauthorized: _expulsarPorSesionInvalida,
          onBalanceUpdated: widget.controller.actualizarSaldoCuenta,
          onGoHome: () {
            if (mounted) setState(() => _selectedIndex = 0);
          },
          onGoHistory: () {
            if (!mounted) return;
            setState(() => _selectedIndex = 2);
            unawaited(_cargarHistorial(page: 0));
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;

    if (controller.perfil == null || controller.tokens == null) {
      return const SizedBox.shrink();
    }

    Future<void> handleLogout() async {
      final confirmar = await confirmarCierreSesion(context);
      if (!confirmar || !mounted) return;
      _catalogController.limpiar();
      _historyController.limpiar();
      _misAbonosController.limpiar();
      _fondeoController?.reiniciar();
      controller.cerrarSesion();
    }

    final Widget vista = switch (_selectedIndex) {
      0 => HomeView(
        controller: controller,
        onPayService: () => _onDestinationSelected(1),
        onOpenHistory: () => _onDestinationSelected(2),
        onOpenProfile: () => _onDestinationSelected(3),
      ),
      1 => CatalogView(
        controller: _catalogController,
        onRefresh: _cargarCatalogo,
        hasPurchaseAccount: controller.cuentas.any(
          (c) => c.cuentaId > 0 && c.estatus.toUpperCase() == 'ACTIVA',
        ),
        onStartPurchase: _abrirFlujoCompra,
        onBackHome: () => _onDestinationSelected(0),
      ),
      2 => HistoryView(
        controller: _historyController,
        onRefresh: () => _cargarHistorial(),
        onLoadPage: (p) => _cargarHistorial(page: p),
        onOpenDetail: _abrirDetalleHistorial,
        onApplyFilters: _aplicarFiltrosHistorial,
        onBackHome: () => _onDestinationSelected(0),
      ),
      3 => ProfileView(
        controller: controller,
        onLogout: handleLogout,
        onBackHome: () => _onDestinationSelected(0),
        misAbonosDemo: MisAbonosDemoSection(controller: _misAbonosController),
      ),
      _ =>
        _fondeoController != null
            ? GestionScreen(
                api: controller.apiClient,
                readToken: () => controller.tokens?.accessToken ?? '',
                onUnauthorized: () {
                  _expulsarPorSesionInvalida(
                    const GpagoApiException(
                      statusCode: 401,
                      codigo: 'SESION_INVALIDA',
                      mensaje: 'Inicia sesión de nuevo.',
                    ),
                  );
                },
                onFondeo: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) =>
                        FondeoHomeScreen(controller: _fondeoController!),
                  ),
                ),
              )
            : ProfileView(
                controller: controller,
                onLogout: handleLogout,
                onBackHome: () => _onDestinationSelected(0),
                misAbonosDemo: MisAbonosDemoSection(
                  controller: _misAbonosController,
                ),
              ),
    };

    // El botón "atrás" del sistema regresa primero a Inicio y solo allí sale.
    return PopScope(
      canPop: _selectedIndex == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onDestinationSelected(0);
      },
      child: Scaffold(
        body: GpagoFadeSlide(
          key: ValueKey(_selectedIndex),
          offset: 12,
          child: vista,
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: _onDestinationSelected,
          destinations: [
            const NavigationDestination(
              key: Key('nav_home_tab'),
              icon: Icon(Icons.home_rounded),
              selectedIcon: Icon(Icons.home_rounded),
              label: 'Inicio',
            ),
            const NavigationDestination(
              key: Key('nav_catalog_tab'),
              icon: Icon(Icons.grid_view_rounded),
              selectedIcon: Icon(Icons.grid_view_rounded),
              label: 'Servicios',
            ),
            const NavigationDestination(
              key: Key('nav_history_tab'),
              icon: Icon(Icons.receipt_long_rounded),
              selectedIcon: Icon(Icons.receipt_long_rounded),
              label: 'Historial',
            ),
            const NavigationDestination(
              key: Key('nav_profile_tab'),
              icon: Icon(Icons.person_outline_rounded),
              selectedIcon: Icon(Icons.person_rounded),
              label: 'Perfil',
            ),
            // Ocultar esta pestaña a quien no es EJECUTIVO no es la autorización
            // real: el backend siempre revalida rol y permiso explícito.
            if (_fondeoController != null)
              const NavigationDestination(
                key: Key('nav_fondeo_tab'),
                icon: Icon(Icons.science_outlined),
                selectedIcon: Icon(Icons.science_rounded),
                label: 'Gestión',
              ),
          ],
        ),
      ),
    );
  }
}
