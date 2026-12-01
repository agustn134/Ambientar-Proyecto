import test from 'node:test';
import assert from 'node:assert/strict';
import { GpagoWebController } from '../controller.mjs';
import { buildPaginationItems, renderPagination } from '../ui.mjs';

test('Servicios: pagina resultados sin perder filtros y reinicia al buscar o cambiar categoría', () => {
  const c = new GpagoWebController();
  c.catalog.productos = Array.from({length: 30}, (_, i) => ({idProducto: i + 1, producto: `Recarga ${i}`, servicio: 'Servicio', idCatTipoServicio: i < 18 ? 1 : 2}));
  assert.equal(c.catalogTotalPaginas, 3);
  assert.equal(c.catalogPaginaProductos.length, 12);
  c.cambiarPaginaCatalogo(2);
  assert.equal(c.catalogPaginaProductos[0].idProducto, 25);
  c.seleccionarCategoriaCatalogo(1);
  assert.equal(c.catalog.page, 0);
  assert.equal(c.catalogTotalPaginas, 2);
  c.cambiarPaginaCatalogo(1);
  assert.equal(c.catalogPaginaProductos.length, 6);
  c.actualizarBusquedaCatalogo('Recarga 17');
  assert.equal(c.catalog.page, 0);
  assert.equal(c.catalogTotalPaginas, 1);
  assert.equal(c.catalogPaginaProductos[0].idProducto, 18);
  c.actualizarBusquedaCatalogo('inexistente');
  assert.equal(c.catalogTotalPaginas, 0);
  c.cambiarPaginaCatalogo(-1);
  c.cambiarPaginaCatalogo(500);
  assert.equal(c.catalog.page, 0);
});

test('Paginación compartida: límites deshabilitados, página activa y cantidad acotada', () => {
  const first = renderPagination({page:0,totalPages:1000,idPrefix:'catalog'});
  assert.match(first, /catalog-prev" disabled/);
  assert.match(first, /aria-current="page"/);
  assert.match(first, /Página 1 de 1000/);
  assert.ok(buildPaginationItems(500,1000).length <= 7);
  const last = renderPagination({page:999,totalPages:1000,idPrefix:'catalog'});
  assert.match(last, /catalog-next" disabled/);
  assert.equal(renderPagination({page:0,totalPages:0,idPrefix:'catalog'}), '');
});
