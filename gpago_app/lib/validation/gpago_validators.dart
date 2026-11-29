import 'dart:convert';
import '../models/gpago_money.dart';

/// Validaciones de formulario alineadas con el contrato del backend.
///
/// Reglas tomadas de: `LoginRequest` (correo obligatorio, formato, ≤100),
/// `PasswordLoginValidator` (no vacía ni solo espacios, ≤72 bytes UTF-8),
/// `VerificarOtpRequest` (6 dígitos) y `CrearPagoRequest` (monto ≥0.01 con
/// ≤12 enteros y ≤2 decimales; teléfono ≤20; referencia ≤100).
///
/// Son comprobaciones de forma para dar mensajes inmediatos. El servidor sigue
/// siendo la autoridad y aplica además las reglas por producto.
/// Cada función devuelve `null` si es válido o el mensaje para el usuario.
abstract final class GpagoValidators {
  static const int correoMax = 100;
  static const int passwordMaxBytes = 72;
  static const int otpDigitos = 6;
  static const int telefonoDigitos = 10;
  static const int referenciaMaxDefault = 100;

  static final RegExp _correo = RegExp(r'^[^\s@]+@[^\s@]+$');
  static final RegExp _otp = RegExp(r'^[0-9]{6}$');
  static final RegExp _telefono = RegExp(r'^[0-9]{10}$');
  static final RegExp _referencia = RegExp(r'^[A-Za-z0-9]+$');

  static String? correo(String? valor) {
    final v = valor?.trim() ?? '';
    if (v.isEmpty) return 'El correo electrónico es obligatorio';
    if (v.length > correoMax) {
      return 'El correo no puede superar $correoMax caracteres';
    }
    if (!_correo.hasMatch(v)) return 'Ingresa un correo electrónico válido';
    return null;
  }

  static String? password(String? valor) {
    final v = valor ?? '';
    if (v.trim().isEmpty) return 'La contraseña es obligatoria';
    if (utf8.encode(v).length > passwordMaxBytes) {
      return 'La contraseña es demasiado larga (máximo $passwordMaxBytes bytes)';
    }
    return null;
  }

  static String? otp(String? valor) {
    final v = valor?.trim() ?? '';
    if (v.isEmpty) return 'Ingresa el código de $otpDigitos dígitos';
    if (!_otp.hasMatch(v)) {
      return 'El código debe tener exactamente $otpDigitos dígitos numéricos';
    }
    return null;
  }

  static String? telefono(String? valor) {
    final v = valor?.trim() ?? '';
    if (v.isEmpty) return 'Ingresa el número telefónico de destino';
    if (!_telefono.hasMatch(v)) {
      return 'El teléfono debe tener $telefonoDigitos dígitos numéricos';
    }
    return null;
  }

  static String? referencia(
    String? valor, {
    int min = 1,
    int max = referenciaMaxDefault,
  }) {
    final v = valor?.trim() ?? '';
    if (v.isEmpty) return 'Ingresa la referencia del servicio';
    if (!_referencia.hasMatch(v)) {
      return 'La referencia solo admite letras y números, sin espacios';
    }
    if (v.length < min) return 'La referencia debe tener al menos $min caracteres';
    if (v.length > max) return 'La referencia no puede superar $max caracteres';
    return null;
  }

  /// Valida el texto de un importe MXN y devuelve el error o `null`.
  static String? monto(String? valor) {
    final v = valor?.trim() ?? '';
    if (v.isEmpty) return 'Ingresa el importe a pagar';
    final money = GpagoMoney.tryParse(v);
    if (money == null) {
      return 'Importe inválido: hasta 12 enteros y 2 decimales, sin símbolos';
    }
    if (money.centavos < 1) return 'El importe mínimo es \$0.01 MXN';
    return null;
  }
}
