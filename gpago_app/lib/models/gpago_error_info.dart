import 'auth_models.dart';

/// Categorías de error que la interfaz sabe explicar y recuperar.
enum GpagoErrorKind {
  sinConexion,
  tiempoAgotado,
  certificado,
  sesionInvalida, // 401: token ausente, vencido, revocado o inválido.
  permisoDenegado, // 403: sesión válida sin permiso para la operación.
  credencialesInvalidas,
  otpInvalido,
  otpExpirado,
  otpBloqueado,
  validacion, // 400/422 con errores de campo.
  saldoInsuficiente,
  conflictoIdempotencia,
  conflictoSesion,
  limiteSolicitudes,
  proveedorNoDisponible, // 502/503/504.
  servidor, // otros 5xx.
  respuestaInvalida,
  limiteLocal,
  desconocido,
}

/// Acción de recuperación que la pantalla ofrece al usuario.
enum GpagoRecoveryAction {
  reintentar,
  corregirDatos,
  volverAIniciarSesion,
  consultarEstado,
  esperar,
  ninguna,
}

class GpagoErrorInfo {
  const GpagoErrorInfo({
    required this.kind,
    required this.titulo,
    required this.mensaje,
    required this.accion,
    this.cierraSesion = false,
    this.resultadoIncierto = false,
  });

  final GpagoErrorKind kind;
  final String titulo;

  /// Texto para la persona usuaria. Nunca contiene excepciones ni trazas.
  final String mensaje;
  final GpagoRecoveryAction accion;

  /// Solo `true` para 401: es la única señal que expulsa la sesión local.
  final bool cierraSesion;

  /// `true` cuando no se sabe si el servidor llegó a procesar la solicitud
  /// (timeout, corte de red, 5xx). En un pago NUNCA equivale a rechazo.
  final bool resultadoIncierto;
}

/// Clasifica una excepción de la API en un mensaje comprensible y una acción.
///
/// Los textos son propios del cliente; solo se reutiliza el `mensaje` del
/// servidor para errores 4xx de negocio, que el backend redacta de forma
/// controlada y sin datos internos.
GpagoErrorInfo clasificarErrorGpago(GpagoApiException ex) {
  if (ex.isNetworkError || ex.statusCode == 0) {
    if (ex.codigo == 'TIEMPO_AGOTADO') {
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.tiempoAgotado,
        titulo: 'El servidor tardó en responder',
        mensaje:
            'El servidor está tardando en responder. No sabemos si la solicitud llegó a procesarse; revisa el estado antes de repetirla.',
        accion: GpagoRecoveryAction.reintentar,
        resultadoIncierto: true,
      );
    }
    if (ex.codigo == 'ERROR_CERTIFICADO') {
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.certificado,
        titulo: 'Conexión segura no válida',
        mensaje:
            'No se pudo validar la conexión HTTPS con GPago. Cambia de red e inténtalo de nuevo.',
        accion: GpagoRecoveryAction.reintentar,
      );
    }
    return const GpagoErrorInfo(
      kind: GpagoErrorKind.sinConexion,
      titulo: 'Sin conexión con GPago',
      mensaje:
          'No se pudo conectar con el servidor. Verifica tu conexión a internet. Tus datos se conservan.',
      accion: GpagoRecoveryAction.reintentar,
      resultadoIncierto: true,
    );
  }

  // Los códigos de negocio van antes que el status: un 401 con
  // CREDENCIALES_INVALIDAS es contraseña incorrecta, no sesión expirada.
  switch (ex.codigo) {
    case 'CREDENCIALES_INVALIDAS':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.credencialesInvalidas,
        titulo: 'Correo o contraseña incorrectos',
        mensaje: 'Revisa tus datos e inténtalo de nuevo.',
        accion: GpagoRecoveryAction.corregirDatos,
      );
    case 'OTP_INVALIDO':
      return GpagoErrorInfo(
        kind: GpagoErrorKind.otpInvalido,
        titulo: 'Código incorrecto',
        mensaje: ex.mensaje.isNotEmpty
            ? ex.mensaje
            : 'El código no coincide. Revísalo e inténtalo de nuevo.',
        accion: GpagoRecoveryAction.corregirDatos,
      );
    case 'OTP_EXPIRADO':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.otpExpirado,
        titulo: 'Código expirado',
        mensaje: 'Pide un código nuevo o vuelve a iniciar sesión.',
        accion: GpagoRecoveryAction.volverAIniciarSesion,
      );
    case 'OTP_BLOQUEADO':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.otpBloqueado,
        titulo: 'Verificación bloqueada',
        mensaje:
            'Se agotaron los intentos. Vuelve a iniciar sesión para recibir un código nuevo.',
        accion: GpagoRecoveryAction.volverAIniciarSesion,
      );
    case 'CONFLICTO_SESION_ACTIVA':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.conflictoSesion,
        titulo: 'Ya tienes una sesión activa',
        mensaje: 'Decide si quieres cerrar la sesión anterior y continuar.',
        accion: GpagoRecoveryAction.ninguna,
      );
    case 'SALDO_INSUFICIENTE':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.saldoInsuficiente,
        titulo: 'Saldo insuficiente',
        mensaje: 'Tu cuenta no tiene saldo suficiente para este pago.',
        accion: GpagoRecoveryAction.corregirDatos,
      );
    case 'IDEMPOTENCIA_CONFLICTO':
    case 'CONFLICTO_PENDIENTE':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.conflictoIdempotencia,
        titulo: 'Esta operación ya existe',
        mensaje:
            'Ya hay una operación con estos datos. Consulta su estado en lugar de crear otra.',
        accion: GpagoRecoveryAction.consultarEstado,
        resultadoIncierto: true,
      );
    case 'RESPUESTA_INVALIDA':
      return GpagoErrorInfo(
        kind: GpagoErrorKind.respuestaInvalida,
        titulo: 'Respuesta inesperada del servidor',
        mensaje:
            'El servidor respondió de forma incompleta. Inténtalo de nuevo en un momento.',
        accion: GpagoRecoveryAction.reintentar,
        resultadoIncierto: ex.statusCode >= 500,
      );
    case 'LIMITE_CONSULTAS_LOCAL':
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.limiteLocal,
        titulo: 'Límite de consultas alcanzado',
        mensaje:
            'Se alcanzó el máximo de consultas en esta pantalla. Tu operación sigue protegida en el servidor; revísala más tarde desde Historial.',
        accion: GpagoRecoveryAction.esperar,
        resultadoIncierto: true,
      );
  }

  switch (ex.statusCode) {
    case 401:
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.sesionInvalida,
        titulo: 'Tu sesión terminó',
        mensaje:
            'Tu sesión expiró o se cerró desde otro dispositivo. Inicia sesión de nuevo.',
        accion: GpagoRecoveryAction.volverAIniciarSesion,
        cierraSesion: true,
      );
    case 403:
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.permisoDenegado,
        titulo: 'Sin permiso para esta operación',
        mensaje:
            'Tu sesión sigue activa, pero tu cuenta no tiene permiso para esta acción.',
        accion: GpagoRecoveryAction.ninguna,
      );
    case 429:
      return const GpagoErrorInfo(
        kind: GpagoErrorKind.limiteSolicitudes,
        titulo: 'Demasiados intentos',
        mensaje: 'Espera unos minutos antes de volver a intentarlo.',
        accion: GpagoRecoveryAction.esperar,
      );
  }

  if (ex.statusCode == 502 || ex.statusCode == 503 || ex.statusCode == 504) {
    return const GpagoErrorInfo(
      kind: GpagoErrorKind.proveedorNoDisponible,
      titulo: 'Servicio no disponible',
      mensaje:
          'El servicio no está disponible por ahora. Inténtalo de nuevo en unos minutos.',
      accion: GpagoRecoveryAction.reintentar,
      resultadoIncierto: true,
    );
  }
  if (ex.statusCode >= 500) {
    return const GpagoErrorInfo(
      kind: GpagoErrorKind.servidor,
      titulo: 'Error del servidor',
      mensaje: 'Ocurrió un problema en GPago. Inténtalo de nuevo más tarde.',
      accion: GpagoRecoveryAction.reintentar,
      resultadoIncierto: true,
    );
  }
  if (ex.statusCode == 400 || ex.statusCode == 422 || ex.errores.isNotEmpty) {
    final detalle = ex.errores.isNotEmpty
        ? ex.errores.map((e) => e.mensaje).where((m) => m.isNotEmpty).join(' ')
        : ex.mensaje;
    return GpagoErrorInfo(
      kind: GpagoErrorKind.validacion,
      titulo: 'Revisa los datos',
      mensaje: detalle.isNotEmpty
          ? detalle
          : 'Alguno de los datos no es válido.',
      accion: GpagoRecoveryAction.corregirDatos,
    );
  }
  return GpagoErrorInfo(
    kind: GpagoErrorKind.desconocido,
    titulo: 'No se pudo completar la acción',
    mensaje: ex.mensaje.isNotEmpty
        ? ex.mensaje
        : 'Ocurrió un problema inesperado. Inténtalo de nuevo.',
    accion: GpagoRecoveryAction.reintentar,
  );
}

extension GpagoApiExceptionInfo on GpagoApiException {
  GpagoErrorInfo get info => clasificarErrorGpago(this);
}
