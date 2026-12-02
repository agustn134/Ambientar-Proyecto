// Filtros del catálogo de servicios: funciones puras, sin DOM, usadas por el controlador y las pruebas.

export const RANGOS_PRECIO = Object.freeze([
  { id: 'TODOS', etiqueta: 'Cualquier precio', prueba: () => true, conPrecioFijo: false },
  { id: 'HASTA_50', etiqueta: 'Hasta $50', prueba: (p) => p <= 50 },
  { id: 'DE_50_A_150', etiqueta: '$50 a $150', prueba: (p) => p > 50 && p <= 150 },
  { id: 'DE_150_A_500', etiqueta: '$150 a $500', prueba: (p) => p > 150 && p <= 500 },
  { id: 'MAS_500', etiqueta: 'Más de $500', prueba: (p) => p > 500 },
  { id: 'VARIABLE', etiqueta: 'Importe variable', prueba: () => true },
]);

export const DESTINOS = Object.freeze([
  { id: 'TODOS', etiqueta: 'Cualquiera' },
  { id: 'TELEFONO', etiqueta: 'Con número de teléfono' },
  { id: 'REFERENCIA', etiqueta: 'Con referencia del recibo' },
]);

export const ORDENES = Object.freeze([
  { id: 'RELEVANCIA', etiqueta: 'Orden del catálogo' },
  { id: 'NOMBRE', etiqueta: 'Nombre (A–Z)' },
  { id: 'PRECIO_ASC', etiqueta: 'Precio: menor a mayor' },
  { id: 'PRECIO_DESC', etiqueta: 'Precio: mayor a menor' },
]);

export const FILTROS_INICIALES = Object.freeze({
  searchQuery: '', filterAll: true, selectedCategoryId: null,
  precio: 'TODOS', destino: 'TODOS', soloDisponibles: false, orden: 'RELEVANCIA',
});

/** Precio fijo del producto o null si el importe es variable. */
export function precioFijo(item) {
  const n = Number(item?.precio);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** 'TELEFONO' | 'REFERENCIA' según las reglas del servidor, o null si no se conoce. */
export function destinoDe(item) {
  const d = item?.reglasCompra?.destino;
  return d === 'TELEFONO' || d === 'REFERENCIA' ? d : null;
}

function coincideBusqueda(item, q) {
  if (!q) return true;
  return String(item.producto || '').toLowerCase().includes(q)
    || String(item.servicio || '').toLowerCase().includes(q)
    || String(item.idProducto || '').includes(q);
}

function coincidePrecio(item, id) {
  if (!id || id === 'TODOS') return true;
  const p = precioFijo(item);
  if (id === 'VARIABLE') return p === null;
  const rango = RANGOS_PRECIO.find((r) => r.id === id);
  return p !== null && Boolean(rango?.prueba(p));
}

export function filtrarProductos(productos, f) {
  const q = String(f.searchQuery || '').trim().toLowerCase();
  return (productos || []).filter((item) => {
    if (!f.filterAll && (item.idCatTipoServicio ?? null) !== (f.selectedCategoryId ?? null)) return false;
    if (!coincideBusqueda(item, q)) return false;
    if (!coincidePrecio(item, f.precio)) return false;
    if (f.destino && f.destino !== 'TODOS' && destinoDe(item) !== f.destino) return false;
    if (f.soloDisponibles && !item.activo) return false;
    return true;
  });
}

export function ordenarProductos(lista, orden) {
  if (!orden || orden === 'RELEVANCIA') return lista;
  const copia = [...lista];
  const nombre = (x) => `${x.producto || ''} ${x.servicio || ''}`;
  if (orden === 'NOMBRE') return copia.sort((a, b) => nombre(a).localeCompare(nombre(b), 'es'));
  const signo = orden === 'PRECIO_DESC' ? -1 : 1;
  return copia.sort((a, b) => {
    const pa = precioFijo(a); const pb = precioFijo(b);
    if (pa === null && pb === null) return 0;
    if (pa === null) return 1;      // el importe variable siempre al final
    if (pb === null) return -1;
    return (pa - pb) * signo;
  });
}

/** Cuántos productos hay por opción de un filtro, respetando los demás filtros activos. */
export function contarOpciones(productos, f, campo, opciones) {
  const neutro = { precio: 'TODOS', destino: 'TODOS' }[campo];
  const base = filtrarProductos(productos, { ...f, [campo]: neutro });
  const conteo = {};
  for (const op of opciones) conteo[op] = filtrarProductos(base, { ...FILTROS_INICIALES, [campo]: op }).length;
  return conteo;
}

export function filtrosActivos(f) {
  let n = 0;
  if (String(f.searchQuery || '').trim()) n += 1;
  if (!f.filterAll) n += 1;
  if (f.precio && f.precio !== 'TODOS') n += 1;
  if (f.destino && f.destino !== 'TODOS') n += 1;
  if (f.soloDisponibles) n += 1;
  return n;
}
