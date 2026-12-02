import test from 'node:test';
import assert from 'node:assert/strict';
import { GpagoWebController } from '../controller.mjs';
import { FILTROS_INICIALES, RANGOS_PRECIO, contarOpciones, filtrarProductos, filtrosActivos, ordenarProductos } from '../catalog-filtros.mjs';

const productos = [
  { idProducto: 1, producto: 'Telcel Recarga', servicio: 'Telcel', precio: 50, activo: true, idCatTipoServicio: 1, reglasCompra: { destino: 'TELEFONO' } },
  { idProducto: 2, producto: 'CFE Luz', servicio: 'CFE', precio: 0, activo: true, idCatTipoServicio: 2, reglasCompra: { destino: 'REFERENCIA' } },
  { idProducto: 3, producto: 'Netflix', servicio: 'Netflix', precio: 199, activo: false, idCatTipoServicio: 3 },
  { idProducto: 4, producto: 'AT&T Recarga', servicio: 'AT&T', precio: 150, activo: true, idCatTipoServicio: 1, reglasCompra: { destino: 'TELEFONO' } },
  { idProducto: 5, producto: 'Sin dato', servicio: 'X', precio: 700, activo: true },
];
const f = (extra) => ({ ...FILTROS_INICIALES, ...extra });

test('Filtros de catálogo: precio por rangos, importe variable y combinación con categoría', () => {
  assert.deepEqual(filtrarProductos(productos, f({ precio: 'HASTA_50' })).map((p) => p.idProducto), [1]);
  assert.deepEqual(filtrarProductos(productos, f({ precio: 'DE_50_A_150' })).map((p) => p.idProducto), [4]);
  assert.deepEqual(filtrarProductos(productos, f({ precio: 'MAS_500' })).map((p) => p.idProducto), [5]);
  assert.deepEqual(filtrarProductos(productos, f({ precio: 'VARIABLE' })).map((p) => p.idProducto), [2]);
  assert.deepEqual(filtrarProductos(productos, f({ filterAll: false, selectedCategoryId: 1, precio: 'DE_50_A_150' })).map((p) => p.idProducto), [4]);
  assert.deepEqual(filtrarProductos(productos, f({ filterAll: false, selectedCategoryId: null })).map((p) => p.idProducto), [5]);
});

test('Filtros de catálogo: destino, disponibilidad y búsqueda', () => {
  assert.deepEqual(filtrarProductos(productos, f({ destino: 'TELEFONO' })).map((p) => p.idProducto), [1, 4]);
  assert.deepEqual(filtrarProductos(productos, f({ destino: 'REFERENCIA' })).map((p) => p.idProducto), [2]);
  assert.equal(filtrarProductos(productos, f({ soloDisponibles: true })).length, 4);
  assert.deepEqual(filtrarProductos(productos, f({ searchQuery: ' netflix ' })).map((p) => p.idProducto), [3]);
});

test('Filtros de catálogo: orden con importe variable al final y conteos por opción', () => {
  assert.deepEqual(ordenarProductos(productos, 'PRECIO_ASC').map((p) => p.idProducto), [1, 4, 3, 5, 2]);
  assert.deepEqual(ordenarProductos(productos, 'PRECIO_DESC').map((p) => p.idProducto), [5, 3, 4, 1, 2]);
  assert.equal(ordenarProductos(productos, 'NOMBRE')[0].producto, 'AT&T Recarga');
  assert.equal(ordenarProductos(productos, 'RELEVANCIA'), productos);
  const c = contarOpciones(productos, f({ soloDisponibles: true }), 'precio', RANGOS_PRECIO.map((r) => r.id));
  assert.equal(c.TODOS, 4);
  assert.equal(c.HASTA_50, 1);
  assert.equal(c.VARIABLE, 1);
  assert.equal(filtrosActivos(f({ precio: 'HASTA_50', soloDisponibles: true, searchQuery: 'a' })), 3);
  assert.equal(filtrosActivos(FILTROS_INICIALES), 0);
});

test('Controlador: filtros reinician la página, ignoran campos desconocidos y se pueden limpiar', () => {
  const c = new GpagoWebController();
  c.catalog.productos = productos;
  c.catalog.page = 2;
  c.actualizarFiltroCatalogo('precio', 'HASTA_50');
  assert.equal(c.catalog.page, 0);
  assert.equal(c.catalogFiltrados.length, 1);
  c.actualizarFiltroCatalogo('campoInventado', 'x');
  assert.equal(c.catalog.campoInventado, undefined);
  c.actualizarFiltroCatalogo('orden', 'PRECIO_DESC');
  c.alternarAcordeonCatalogo('tipo', true);
  assert.equal(c.catalog.acordeones.tipo, true);
  assert.ok(c.catalogFiltrosActivos >= 1);
  c.limpiarFiltrosCatalogo();
  assert.equal(c.catalogFiltrosActivos, 0);
  assert.equal(c.catalogFiltrados.length, productos.length);
});
