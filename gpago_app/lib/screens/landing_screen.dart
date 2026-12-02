import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_widgets.dart';

/// Portada de la app (misma que la página de inicio de la web): se muestra
/// antes del login. Los ejemplos son ilustrativos: no hay saldos ni datos de
/// clientes.
class LandingScreen extends StatelessWidget {
  const LandingScreen({
    super.key,
    required this.onLogin,
    required this.onRegister,
    this.conVideo = true,
  });

  final VoidCallback onLogin;
  final VoidCallback onRegister;

  /// Reproduce el video de fondo; si falla o está apagado, queda la imagen.
  final bool conVideo;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: GpagoTokens.canvas,
      body: LayoutBuilder(
        builder: (context, constraints) {
          return ListView(
            padding: EdgeInsets.zero,
            children: [
              SizedBox(
                height: constraints.maxHeight,
                child: _Hero(
                  onLogin: onLogin,
                  onRegister: onRegister,
                  conVideo: conVideo,
                ),
              ),
              const _Funciones(),
              _Pasos(onRegister: onRegister),
              const _Seguridad(),
              const _Preguntas(),
              _Cierre(onLogin: onLogin, onRegister: onRegister),
            ],
          );
        },
      ),
    );
  }
}

const _tituloSeccion = TextStyle(
  fontSize: 28,
  height: 1.15,
  fontWeight: FontWeight.w800,
  color: GpagoTokens.ink,
);

class _Hero extends StatefulWidget {
  const _Hero({
    required this.onLogin,
    required this.onRegister,
    required this.conVideo,
  });

  final VoidCallback onLogin;
  final VoidCallback onRegister;
  final bool conVideo;

  @override
  State<_Hero> createState() => _HeroState();
}

class _HeroState extends State<_Hero> {
  VideoPlayerController? _video;
  bool _listo = false;
  bool _pausado = false;

  VoidCallback get onLogin => widget.onLogin;
  VoidCallback get onRegister => widget.onRegister;

  @override
  void initState() {
    super.initState();
    if (widget.conVideo) _iniciarVideo();
  }

  Future<void> _iniciarVideo() async {
    final c = VideoPlayerController.asset(
      'assets/gpago-landing.mp4',
      videoPlayerOptions: VideoPlayerOptions(mixWithOthers: true),
    );
    _video = c;
    try {
      await c.initialize();
      await c.setLooping(true);
      await c.setVolume(0);
      if (!mounted) return;
      // Con «reducir animaciones» activado no arranca solo.
      final reducido = MediaQuery.disableAnimationsOf(context);
      if (!reducido) await c.play();
      if (!mounted) return;
      setState(() {
        _listo = true;
        _pausado = reducido;
      });
    } catch (_) {
      // Sin video (error o plataforma sin soporte) se queda la imagen.
      if (mounted) setState(() => _listo = false);
    }
  }

  Future<void> _alternar() async {
    final c = _video;
    if (c == null || !_listo) return;
    if (_pausado) {
      await c.play();
    } else {
      await c.pause();
    }
    if (mounted) setState(() => _pausado = !_pausado);
  }

  @override
  void dispose() {
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final video = _video;
    return Stack(
      fit: StackFit.expand,
      children: [
        ExcludeSemantics(
          child: Image.asset(
            'assets/gpago-access.png',
            fit: BoxFit.cover,
            alignment: const Alignment(0.65, -0.2),
            errorBuilder: (_, error, stack) =>
                const ColoredBox(color: GpagoTokens.primaryDeep),
          ),
        ),
        if (video != null && _listo)
          ExcludeSemantics(
            child: ClipRect(
              child: FittedBox(
                fit: BoxFit.cover,
                child: SizedBox(
                  width: video.value.size.width,
                  height: video.value.size.height,
                  child: VideoPlayer(video),
                ),
              ),
            ),
          ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              stops: [0, 0.45, 1],
              colors: [Color(0xE6061E4A), Color(0xB3052E78), Color(0xF2041A44)],
            ),
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _BarraSuperior(onLogin: onLogin, onRegister: onRegister),
                const Spacer(),
                GpagoFadeSlide(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.28),
                      ),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.verified_user_outlined,
                          size: 16,
                          color: Colors.white,
                        ),
                        SizedBox(width: 8),
                        Text(
                          'Pagos de servicios y recargas',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                GpagoFadeSlide(
                  index: 1,
                  child: Semantics(
                    header: true,
                    child: const Text.rich(
                      TextSpan(
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 40,
                          height: 1.05,
                          fontWeight: FontWeight.w800,
                        ),
                        children: [
                          TextSpan(text: 'Tus servicios.\nTus recargas.\n'),
                          TextSpan(
                            text: 'Tu día, más simple.',
                            style: TextStyle(
                              fontFamily: 'serif',
                              fontStyle: FontStyle.italic,
                              fontWeight: FontWeight.w400,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                const GpagoFadeSlide(
                  index: 2,
                  child: Text(
                    'Elige tu servicio, revisa los datos y consulta el '
                    'resultado. Tu historial y tus comprobantes, en un solo '
                    'lugar.',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      height: 1.45,
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                GpagoFadeSlide(
                  index: 3,
                  child: Column(
                    children: [
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          key: const Key('landing_register_button'),
                          onPressed: onRegister,
                          style: FilledButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: GpagoTokens.primary,
                            minimumSize: const Size.fromHeight(54),
                          ),
                          child: const Text('Crear cuenta'),
                        ),
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          key: const Key('landing_login_button'),
                          onPressed: onLogin,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(54),
                            side: BorderSide(
                              color: Colors.white.withValues(alpha: 0.6),
                            ),
                          ),
                          child: const Text('Iniciar sesión'),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 28),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Todo empieza con un paso.',
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    if (_listo)
                      TextButton(
                        key: const Key('landing_video_toggle'),
                        onPressed: _alternar,
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.white,
                          backgroundColor: Colors.white.withValues(alpha: 0.16),
                          minimumSize: const Size(0, 44),
                          padding: const EdgeInsets.symmetric(horizontal: 18),
                        ),
                        child: Text(
                          _pausado ? 'Reproducir video' : 'Pausar video',
                        ),
                      )
                    else
                      const _FlechaAbajo(),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Flecha que sube y baja despacio para invitar a deslizar.
class _FlechaAbajo extends StatefulWidget {
  const _FlechaAbajo();

  @override
  State<_FlechaAbajo> createState() => _FlechaAbajoState();
}

class _FlechaAbajoState extends State<_FlechaAbajo>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  );

  @override
  void initState() {
    super.initState();
    _c.repeat(reverse: true);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const icono = Icon(
      Icons.keyboard_arrow_down_rounded,
      color: Colors.white,
      size: 24,
    );
    if (MediaQuery.disableAnimationsOf(context)) return icono;
    return SlideTransition(
      position: Tween<Offset>(
        begin: Offset.zero,
        end: const Offset(0, 0.25),
      ).animate(CurvedAnimation(parent: _c, curve: Curves.easeInOut)),
      child: icono,
    );
  }
}

class _BarraSuperior extends StatelessWidget {
  const _BarraSuperior({required this.onLogin, required this.onRegister});

  final VoidCallback onLogin;
  final VoidCallback onRegister;

  @override
  Widget build(BuildContext context) {
    const etiqueta = TextStyle(fontSize: 14, fontWeight: FontWeight.w700);
    return Container(
      padding: const EdgeInsets.fromLTRB(10, 6, 6, 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.94),
        borderRadius: BorderRadius.circular(22),
      ),
      child: Row(
        children: [
          const GpagoBrandMark(size: 32),
          const SizedBox(width: 8),
          // La marca cede espacio primero: en pantallas angostas o con texto
          // ampliado se reduce en lugar de desbordar la barra.
          const Expanded(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                'GPago',
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: GpagoTokens.primaryDeep,
                ),
              ),
            ),
          ),
          TextButton(
            key: const Key('landing_top_login'),
            onPressed: onLogin,
            style: TextButton.styleFrom(
              minimumSize: const Size(0, 44),
              padding: const EdgeInsets.symmetric(horizontal: 8),
              textStyle: etiqueta,
            ),
            child: const Text('Iniciar sesión', maxLines: 1),
          ),
          const SizedBox(width: 2),
          FilledButton(
            key: const Key('landing_top_register'),
            onPressed: onRegister,
            style: FilledButton.styleFrom(
              minimumSize: const Size(0, 44),
              padding: const EdgeInsets.symmetric(horizontal: 14),
              textStyle: etiqueta,
            ),
            child: const Text('Crear cuenta', maxLines: 1),
          ),
        ],
      ),
    );
  }
}

class _Seccion extends StatelessWidget {
  const _Seccion({
    required this.kicker,
    required this.titulo,
    this.intro,
    required this.children,
  });

  final String kicker;
  final String titulo;
  final String? intro;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 44, 20, 0),
      child: GpagoFadeSlide(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              kicker.toUpperCase(),
              style: const TextStyle(
                color: GpagoTokens.primary,
                fontSize: 12,
                letterSpacing: 1.2,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 10),
            Semantics(header: true, child: Text(titulo, style: _tituloSeccion)),
            if (intro != null) ...[
              const SizedBox(height: 12),
              Text(intro!, style: GpagoTokens.bodyStyle),
            ],
            const SizedBox(height: 20),
            ...children,
          ],
        ),
      ),
    );
  }
}

class _TarjetaTexto extends StatelessWidget {
  const _TarjetaTexto({
    this.etiqueta,
    required this.titulo,
    required this.texto,
    this.extra,
  });

  final String? etiqueta;
  final String titulo;
  final String texto;
  final Widget? extra;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: GpagoTokens.surface,
          borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
          border: Border.all(color: GpagoTokens.hairline),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (etiqueta != null)
              Text(
                etiqueta!,
                style: const TextStyle(
                  color: GpagoTokens.primary,
                  fontSize: 12,
                  letterSpacing: 1,
                  fontWeight: FontWeight.w800,
                ),
              ),
            if (etiqueta != null) const SizedBox(height: 6),
            Text(
              titulo,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: GpagoTokens.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(texto, style: GpagoTokens.bodyStyle),
            ?extra,
          ],
        ),
      ),
    );
  }
}

class _Funciones extends StatelessWidget {
  const _Funciones();

  @override
  Widget build(BuildContext context) {
    return const _Seccion(
      kicker: 'Funcionalidades principales',
      titulo: 'Menos vueltas. Más claridad en cada paso.',
      intro:
          'De encontrar tu servicio a consultar el resultado: lo importante, siempre a la mano.',
      children: [
        _TarjetaTexto(
          etiqueta: '01',
          titulo: 'Encuentra lo que necesitas',
          texto:
              'Busca por servicio o categoría y conoce el producto antes de elegirlo.',
        ),
        _TarjetaTexto(
          etiqueta: '02',
          titulo: 'Revisa antes de confirmar',
          texto:
              'Comprueba el servicio, la referencia y el importe. Tú decides cuándo continuar.',
        ),
        _TarjetaTexto(
          etiqueta: '03',
          titulo: 'Sigue cada operación',
          texto:
              'Consulta el estado en tu historial y abre su comprobante o constancia.',
        ),
      ],
    );
  }
}

class _Pasos extends StatelessWidget {
  const _Pasos({required this.onRegister});

  final VoidCallback onRegister;

  @override
  Widget build(BuildContext context) {
    return _Seccion(
      kicker: 'Cómo funciona',
      titulo: 'Empieza a tu ritmo. Continúa con confianza.',
      intro:
          'Un recorrido guiado, con la información necesaria en cada momento.',
      children: [
        _TarjetaTexto(
          etiqueta: '01',
          titulo: 'Crea tu cuenta',
          texto:
              'Ten a la mano tus datos personales, CURP, RFC, domicilio y un correo al que tengas acceso. El registro te guía paso a paso.',
          extra: Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: onRegister,
              child: const Text('Comenzar registro'),
            ),
          ),
        ),
        const _TarjetaTexto(
          etiqueta: '02',
          titulo: 'Elige y revisa',
          texto:
              'Encuentra tu servicio, captura el teléfono o la referencia y comprueba el resumen antes de confirmar.',
        ),
        const _TarjetaTexto(
          etiqueta: '03',
          titulo: 'Consulta el resultado',
          texto:
              'Revisa el estado de la operación y conserva su detalle. Si sigue pendiente, consulta su evolución antes de intentar otro pago.',
        ),
      ],
    );
  }
}

class _Seguridad extends StatelessWidget {
  const _Seguridad();

  @override
  Widget build(BuildContext context) {
    return const _Seccion(
      kicker: 'Seguridad y control operativo',
      titulo: 'Más control para ti. Más cuidado en lo importante.',
      children: [
        _TarjetaTexto(
          etiqueta: 'ACCESO',
          titulo: 'Un paso más para entrar',
          texto:
              'Después de tu contraseña, te pedimos un código temporal enviado a tu correo. No lo compartas con nadie.',
        ),
        _TarjetaTexto(
          etiqueta: 'SESIÓN',
          titulo: 'Tu cuenta, bajo tu control',
          texto:
              'Si hay una sesión activa en otra plataforma, tú decides si quieres cerrarla para continuar.',
        ),
        _TarjetaTexto(
          etiqueta: 'OPERACIONES',
          titulo: 'Sin reintentos a ciegas',
          texto:
              'Si se pierde la conexión, la solicitud no se vuelve a enviar automáticamente. Consulta el resultado antes de volver a pagar.',
        ),
      ],
    );
  }
}

class _Preguntas extends StatelessWidget {
  const _Preguntas();

  static const _items = [
    (
      '¿Qué necesito para crear mi cuenta?',
      'Tus datos personales, fecha y entidad de nacimiento, CURP, RFC, domicilio con código postal, teléfono, ocupación y un correo al que puedas acceder. El formulario indica qué datos son obligatorios y te permite revisar antes de enviar.',
    ),
    (
      '¿Qué hago si se corta la conexión durante un pago?',
      'No repitas el pago de inmediato. Vuelve a consultar la operación o búscala en Historial. Si aparece pendiente, todavía no hay una confirmación definitiva y debe aclararse antes de intentar otro pago.',
    ),
    (
      '¿Un estado pendiente significa que mi pago falló?',
      'No. Significa que aún no se puede confirmar el resultado. Consulta el estado; no asumas que es seguro volver a pagar.',
    ),
    (
      '¿Dónde encuentro mis comprobantes?',
      'En Historial, dentro de tu cuenta. Abre la operación para ver su detalle y el comprobante o constancia correspondiente. Cuando se confirma un pago, también se programa el envío por correo.',
    ),
    (
      '¿Qué hago si no llega mi código de acceso?',
      'Revisa la dirección con la que ingresaste y la carpeta de correo no deseado. Puedes solicitar un nuevo código desde la pantalla de verificación cuando la opción esté disponible. Usa siempre el más reciente.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return _Seccion(
      kicker: 'Preguntas frecuentes',
      titulo: 'Antes de empezar, resolvamos tus dudas.',
      children: [
        for (final (pregunta, respuesta) in _items)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Container(
              decoration: BoxDecoration(
                color: GpagoTokens.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: GpagoTokens.hairline),
              ),
              clipBehavior: Clip.antiAlias,
              child: Theme(
                data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                child: ExpansionTile(
                  tilePadding: const EdgeInsets.symmetric(horizontal: 16),
                  childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  expandedCrossAxisAlignment: CrossAxisAlignment.start,
                  title: Text(
                    pregunta,
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      color: GpagoTokens.ink,
                    ),
                  ),
                  children: [Text(respuesta, style: GpagoTokens.bodyStyle)],
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _Cierre extends StatelessWidget {
  const _Cierre({required this.onLogin, required this.onRegister});

  final VoidCallback onLogin;
  final VoidCallback onRegister;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 44, 20, 32),
      child: GpagoFadeSlide(
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(GpagoTokens.radiusCard),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [GpagoTokens.primary, GpagoTokens.primaryDeep],
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Tus pendientes. Un lugar para resolverlos.',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 26,
                  height: 1.15,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Crea tu cuenta y conoce los servicios disponibles. Si ya tienes una, continúa donde lo dejaste.',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.92),
                  fontSize: 15,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  key: const Key('landing_footer_register'),
                  onPressed: onRegister,
                  style: FilledButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: GpagoTokens.primary,
                    minimumSize: const Size.fromHeight(52),
                  ),
                  child: const Text('Crear cuenta'),
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  key: const Key('landing_footer_login'),
                  onPressed: onLogin,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(color: Colors.white.withValues(alpha: 0.7)),
                    minimumSize: const Size.fromHeight(52),
                  ),
                  child: const Text('Iniciar sesión'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
