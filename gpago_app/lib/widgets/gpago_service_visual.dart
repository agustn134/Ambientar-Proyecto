import 'package:flutter/material.dart';

import '../models/catalog_categories.dart';
import '../theme/gpago_theme.dart';

/// Logos públicos según getServiceLogo de GestoPago; sin claves en el cliente.
abstract final class GpagoServiceLogos {
  static bool get integracionActiva => true;
  static Uri? urlDe(int? idServicio, {required int px}) {
    if (idServicio == null || idServicio <= 0) return null;
    return Uri.https(
      'gestopago.portalventas.net',
      '/sistema/images/gestopago/servicios/$idServicio.png',
    );
  }
}

/// Iniciales (máx. 2) de un nombre para el respaldo cuando no hay logo ni
/// icono de categoría documentado.
String gpagoIniciales(String nombre) {
  final palabras = nombre
      .split(RegExp(r'\s+'))
      .where(
        (p) => p.isNotEmpty && RegExp(r'[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]').hasMatch(p),
      )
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
                    cacheWidth: (lado * MediaQuery.devicePixelRatioOf(context))
                        .round(),
                    filterQuality: FilterQuality.medium,
                    frameBuilder: (context, child, frame, synchronous) =>
                        frame == null ? respaldo : child,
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
        'Logos de servicios proporcionados por GestoPago',
        textAlign: TextAlign.center,
        style: GpagoTokens.helpStyle,
      ),
    );
  }
}
