import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import '../models/catalog_categories.dart';
import '../theme/gpago_theme.dart';

/// Logos de servicios mediante el endpoint de imágenes de Logo.dev.
///
/// El contrato de `GET /api/gestopago/productos` NO incluye imagen ni URL de
/// logo (docs/API_CONTRACTS.md). Reglas de esta integración:
///  * Endpoint: `https://img.logo.dev/{dominio}?token=pk_...`. Solo se acepta
///    una clave PUBLICABLE (`pk_`), pensada para uso en cliente; una clave
///    secreta (`sk_`) se rechaza y nunca se usa.
///  * La clave se configura en `.env` como `LOGO_DEV_PUBLISHABLE_KEY` (el
///    archivo está fuera de Git). Sin clave válida no se hace ninguna petición
///    de imagen y se muestra el respaldo.
///  * El dominio sale únicamente de [dominioPorIdServicio], llave `idServicio`
///    del catálogo. Cada entrada debe estar verificada en el sitio oficial del
///    servicio y registrada en `docs/LOGOS_PROCEDENCIA.md`. NO se generan
///    dominios a partir del nombre ni se asignan por coincidencias dudosas.
///  * `fallback=404` evita el monograma genérico de Logo.dev: ante error se
///    usa el respaldo propio (icono de categoría o iniciales).
///
/// Está vacío a propósito: hoy ningún dominio está verificado (ver docs).
abstract final class GpagoServiceLogos {
  static const Map<int, String> dominioPorIdServicio = {};

  static const String claveEnv = 'LOGO_DEV_PUBLISHABLE_KEY';
  static const String atribucionTexto = 'Logos por Logo.dev';
  static const String atribucionUrl = 'https://logo.dev';

  static final RegExp _clavePublicable = RegExp(r'^pk_[A-Za-z0-9_\-]{8,}$');
  static final RegExp _dominio = RegExp(
    r'^(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$',
  );

  static String? _claveParaPruebas;
  static Map<int, String>? _dominiosParaPruebas;
  static bool _usarSoloPruebas = false;

  /// Solo para pruebas: sustituye clave y mapeo sin tocar `.env`.
  @visibleForTesting
  static void configurarParaPruebas({
    String? clave,
    Map<int, String>? dominios,
  }) {
    _usarSoloPruebas = true;
    _claveParaPruebas = clave;
    _dominiosParaPruebas = dominios;
  }

  @visibleForTesting
  static void restablecerPruebas() {
    _usarSoloPruebas = false;
    _claveParaPruebas = null;
    _dominiosParaPruebas = null;
  }

  static String? _leerClave() {
    if (_usarSoloPruebas) return _claveParaPruebas;
    try {
      if (!dotenv.isInitialized) return null;
      return dotenv.maybeGet(claveEnv);
    } catch (_) {
      return null;
    }
  }

  /// Clave publicable válida o `null` (falta, vacía o con otro formato).
  static String? get clavePublicable {
    final v = _leerClave()?.trim();
    if (v == null || !_clavePublicable.hasMatch(v)) return null;
    return v;
  }

  static bool get integracionActiva => clavePublicable != null;

  static Map<int, String> get _mapeo =>
      _usarSoloPruebas
      ? (_dominiosParaPruebas ?? const {})
      : dominioPorIdServicio;

  /// Dominio verificado para el servicio, o `null` si no hay correspondencia.
  static String? dominioDe(int? idServicio) {
    if (idServicio == null) return null;
    final d = _mapeo[idServicio];
    if (d == null || !_dominio.hasMatch(d)) return null;
    return d;
  }

  /// URL de imagen, o `null` si falta la clave o la correspondencia.
  static Uri? urlDe(int? idServicio, {required int px}) {
    final clave = clavePublicable;
    final dominio = dominioDe(idServicio);
    if (clave == null || dominio == null) return null;
    return Uri.https('img.logo.dev', '/$dominio', {
      'token': clave,
      'size': '${px.clamp(32, 256)}',
      'format': 'png',
      'fallback': '404',
    });
  }
}

/// Iniciales (máx. 2) de un nombre para el respaldo cuando no hay logo ni
/// icono de categoría documentado.
String gpagoIniciales(String nombre) {
  final palabras = nombre
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty && RegExp(r'[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]').hasMatch(p))
      .toList();
  if (palabras.isEmpty) return '?';
  String primera(String p) {
    final m = RegExp(r'[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]').firstMatch(p);
    return m == null ? '' : m.group(0)!.toUpperCase();
  }

  final a = primera(palabras.first);
  final b = palabras.length > 1 ? primera(palabras[1]) : '';
  final r = '$a$b';
  return r.isEmpty ? '?' : r;
}

/// Resolutor visual único: logo local → icono de categoría → iniciales.
class GpagoServiceVisual extends StatelessWidget {
  const GpagoServiceVisual({
    super.key,
    required this.idServicio,
    required this.idCatTipoServicio,
    required this.nombre,
    this.size = 44,
  });

  final int? idServicio;
  final int? idCatTipoServicio;
  final String nombre;
  final double size;

  static const double minSize = 24;
  static const double maxSize = 72;

  @override
  Widget build(BuildContext context) {
    final lado = size.clamp(minSize, maxSize).toDouble();
    final url = GpagoServiceLogos.urlDe(
      idServicio,
      px: (lado * MediaQuery.devicePixelRatioOf(context)).round(),
    );
    final respaldo = _Respaldo(
      lado: lado,
      icono: GpagoCategorias.icono(idCatTipoServicio),
      nombre: nombre,
    );

    // Decorativo: el nombre del servicio siempre aparece como texto al lado.
    return ExcludeSemantics(
      child: SizedBox(
        width: lado,
        height: lado,
        child: url == null
            ? respaldo
            : DecoratedBox(
                decoration: BoxDecoration(
                  color: GpagoTokens.surface,
                  borderRadius: BorderRadius.circular(lado * 0.3),
                  border: Border.all(color: GpagoTokens.hairline),
                ),
                child: Padding(
                  padding: EdgeInsets.all(lado * 0.12),
                  child: Image.network(
                    url.toString(),
                    fit: BoxFit.contain,
                    cacheWidth:
                        (lado * MediaQuery.devicePixelRatioOf(context)).round(),
                    filterQuality: FilterQuality.medium,
                    // 404 (sin logo), sin red o formato inválido: respaldo propio.
                    errorBuilder: (_, _, _) => respaldo,
                    // Mientras carga se muestra el respaldo, sin saltos de tamaño.
                    loadingBuilder: (context, child, progreso) =>
                        progreso == null ? child : respaldo,
                  ),
                ),
              ),
      ),
    );
  }
}

class _Respaldo extends StatelessWidget {
  const _Respaldo({
    required this.lado,
    required this.icono,
    required this.nombre,
  });

  final double lado;
  final IconData? icono;
  final String nombre;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: lado,
      height: lado,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: GpagoTokens.primarySoft,
        borderRadius: BorderRadius.circular(lado * 0.3),
      ),
      child: icono != null
          ? Icon(icono, size: lado * 0.52, color: GpagoTokens.primary)
          : Text(
              gpagoIniciales(nombre),
              maxLines: 1,
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                color: GpagoTokens.primary,
                fontWeight: FontWeight.w800,
                fontSize: lado * 0.38,
              ),
            ),
    );
  }
}

/// Atribución del proveedor de logos; solo aparece si la integración está
/// activa (hay clave publicable válida).
class GpagoLogoAttribution extends StatelessWidget {
  const GpagoLogoAttribution({super.key});

  @override
  Widget build(BuildContext context) {
    if (!GpagoServiceLogos.integracionActiva) return const SizedBox.shrink();
    return const Padding(
      key: Key('logo_attribution'),
      padding: EdgeInsets.symmetric(vertical: 12),
      child: SelectableText(
        '${GpagoServiceLogos.atribucionTexto} · logo.dev',
        textAlign: TextAlign.center,
        style: GpagoTokens.helpStyle,
      ),
    );
  }
}
