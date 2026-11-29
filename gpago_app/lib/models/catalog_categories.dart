import 'package:flutter/material.dart';

/// Nombres de las categorías del catálogo (`idCatTipoServicio`).
///
/// FUENTE: documentación del proveedor, tabla "idCatTipoServicio
/// (getProductList)", colección Postman PuntoRed
/// https://documenter.getpostman.com/view/19876210/Uz5MFtdn
/// (consultada el 2026-11-28). La API de GPago devuelve solo el id numérico;
/// el nombre sale de este mapeo documentado. El prefijo de letra que usa la
/// fuente ("B) Movistar") se omite porque es un código de orden interno del
/// proveedor, no parte del nombre.
///
/// Un id que no esté en la tabla se muestra con una etiqueta neutra; nunca se
/// inventa un nombre.
abstract final class GpagoCategorias {
  static const String sinCategoria = 'Sin categoría';
  static const String otrosServicios = 'Otros servicios';

  static const Map<int, String> _nombres = {
    1: 'Movistar',
    2: 'Telcel',
    3: 'AT&T',
    4: 'Unefon',
    5: 'Pago de servicios',
    6: 'Nextel',
    7: 'Impuestos y gobierno',
    8: 'Productos financieros',
    9: 'Productos por catálogo',
    10: 'Servicios de prepago',
    11: 'Entretenimiento',
    12: 'Virgin',
    13: 'Otras recargas',
    14: 'Seguros',
    15: 'Derechos de agua',
    16: 'Juegos y sorteos',
    17: 'MazTiempo',
    18: 'Autopistas y transportes',
    19: 'Internet de prepago',
  };

  /// Iconos por id verificado (no por coincidencia de texto).
  static const Map<int, IconData> _iconos = {
    1: Icons.smartphone_rounded,
    2: Icons.smartphone_rounded,
    3: Icons.smartphone_rounded,
    4: Icons.smartphone_rounded,
    5: Icons.receipt_long_rounded,
    6: Icons.smartphone_rounded,
    7: Icons.account_balance_rounded,
    8: Icons.account_balance_wallet_rounded,
    9: Icons.inventory_2_rounded,
    10: Icons.sim_card_rounded,
    11: Icons.movie_rounded,
    12: Icons.smartphone_rounded,
    13: Icons.add_card_rounded,
    14: Icons.verified_user_rounded,
    15: Icons.water_drop_rounded,
    16: Icons.casino_rounded,
    17: Icons.schedule_rounded,
    18: Icons.toll_rounded,
    19: Icons.wifi_rounded,
  };

  static bool esConocida(int? id) => id != null && _nombres.containsKey(id);

  static String nombre(int? id) {
    if (id == null) return sinCategoria;
    return _nombres[id] ?? otrosServicios;
  }

  /// Icono de la categoría; `null` si el id no está documentado.
  static IconData? icono(int? id) => id == null ? null : _iconos[id];
}
