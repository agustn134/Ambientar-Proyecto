// Only the server's product policy decides which payment data is needed.
export function reglasCompra(producto) {
  const r = producto?.reglasCompra;
  const habilitado = r?.habilitado === true && ['TELEFONO', 'REFERENCIA', 'FIJO', 'FIJO_ESPECIAL'].includes(r.destino);
  return { ...r, habilitado, telefono: habilitado && r.destino === 'TELEFONO',
    referencia: habilitado && (r.requiereReferencia === true || r.destino === 'REFERENCIA') };
}
