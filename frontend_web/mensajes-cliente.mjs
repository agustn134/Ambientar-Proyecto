// Mensajes para el cliente final: sin códigos internos, rutas, estados HTTP ni referencias a Swagger.

const POR_CODIGO = Object.freeze({
  SALDO_SIMULADO_INSUFICIENTE: ['Saldo insuficiente', 'Tu saldo disponible no alcanza para este pago. Agrega fondos a tu cuenta o elige un importe menor. No se realizó ningún cargo.'],
  SALDO_INSUFICIENTE: ['Saldo insuficiente', 'Tu saldo disponible no alcanza para este pago. Agrega fondos a tu cuenta o elige un importe menor. No se realizó ningún cargo.'],
  MONTO_NO_PERMITIDO: ['Importe no permitido', 'El importe no es válido para este servicio. Revísalo e intenta de nuevo.'],
  TELEFONO_INVALIDO: ['Revisa el número de teléfono', 'Escribe los 10 dígitos del número que recibirá la recarga.'],
  REFERENCIA_INVALIDA: ['Revisa la referencia', 'La referencia no es válida. Cópiala tal como aparece en tu recibo.'],
  REFERENCIA_NO_PERMITIDA: ['Dato no necesario', 'Este servicio se paga con el número de teléfono; no necesita referencia.'],
  TELEFONO_NO_PERMITIDO: ['Dato no necesario', 'Este servicio se paga con la referencia de tu recibo; no necesita teléfono.'],
  CUENTA_INACTIVA: ['Cuenta no disponible', 'Tu cuenta no está activa para realizar pagos. Comunícate con soporte.'],
  IDEMPOTENCIA_CONFLICTO: ['Operación ya enviada', 'Esta operación ya se había enviado con otros datos. Inicia un pago nuevo desde Servicios.'],
});

const GENERICO_SERVIDOR = 'El servicio no está disponible por ahora. No se realizó ningún cargo. Intenta de nuevo en unos minutos.';
const TECNICO = /swagger|ruta|http|endpoint|contrato|sql|exception|null|undefined/i;

/** Devuelve { title, description } amigable, o null si el error no requiere traducción. */
export function mensajeCliente(err) {
  const codigo = err?.codigo;
  if (codigo && POR_CODIGO[codigo]) {
    const [title, description] = POR_CODIGO[codigo];
    return { title, description };
  }
  const status = Number(err?.statusCode);
  if (status === 404 || status === 405 || status >= 500) {
    return { title: null, description: GENERICO_SERVIDOR };
  }
  const texto = err?.errores?.length ? err.errores.map((e) => e.mensaje).join(' ') : err?.mensaje;
  if (texto && TECNICO.test(texto)) {
    return { title: null, description: 'No pudimos completar la operación. Revisa los datos e intenta de nuevo.' };
  }
  return null;
}
