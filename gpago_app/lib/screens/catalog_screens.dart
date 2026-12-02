import 'package:flutter/material.dart';
import '../validation/captura_filtros.dart';
import '../controllers/catalog_controller.dart';
import '../models/catalog_categories.dart';
import '../models/catalog_models.dart';
import '../models/gpago_error_info.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_service_visual.dart';
import '../widgets/gpago_widgets.dart';

/// Servicios: buscador, categorías compactas y listado de productos.
///
/// El buscador y los primeros productos quedan visibles sin desplazarse. Las
/// categorías llegan de la API solo como `idCatTipoServicio`; el nombre sale
/// del mapeo documentado en [GpagoCategorias] y un id desconocido se muestra
/// con una etiqueta neutra.
class CatalogView extends StatefulWidget {
  const CatalogView({
    super.key,
    required this.controller,
    required this.onRefresh,
    this.onStartPurchase,
    this.hasPurchaseAccount = true,
    this.onBackHome,
  });

  final CatalogController controller;
  final Future<void> Function() onRefresh;
  final void Function(ProductoCatalogoDto producto)? onStartPurchase;
  final bool hasPurchaseAccount;

  /// Vuelve a Inicio; si es nulo no se muestra el botón.
  final VoidCallback? onBackHome;

  @override
  State<CatalogView> createState() => _CatalogViewState();
}

class _CatalogViewState extends State<CatalogView> {
  static const int _porPagina = 8;
  final _searchController = TextEditingController();
  final _scroll = ScrollController();
  int _pagina = 0;
  String _firmaFiltro = '';

  void _irAPagina(int p) {
    setState(() => _pagina = p);
    if (_scroll.hasClients) {
      _scroll.animateTo(
        0,
        duration: const Duration(milliseconds: 380),
        curve: Curves.easeOutCubic,
      );
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _clearFilters() {
    _searchController.clear();
    widget.controller.limpiarFiltros();
  }

  Future<void> _openDetail(
    BuildContext context,
    ProductoCatalogoDto producto,
  ) async {
    widget.controller.seleccionarProducto(producto);
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: GpagoTokens.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetContext) => _ProductDetailSheet(
        producto: producto,
        onStartPurchase: widget.onStartPurchase,
        hasPurchaseAccount: widget.hasPurchaseAccount,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.controller,
      builder: (context, _) {
        final ctrl = widget.controller;
        final categorias = ctrl.categorias;
        final filtrados = ctrl.productosFiltrados;
        final firma =
            '${ctrl.searchQuery}|${ctrl.selectedCategoryId}|'
            '${ctrl.filterAllCategories}|${filtrados.length}';
        if (firma != _firmaFiltro) {
          _firmaFiltro = firma;
          _pagina = 0;
        }
        final totalPaginas = (filtrados.length / _porPagina).ceil();
        if (totalPaginas > 0 && _pagina >= totalPaginas) {
          _pagina = totalPaginas - 1;
        }
        final visibles = filtrados
            .skip(_pagina * _porPagina)
            .take(_porPagina)
            .toList();
        final cargandoInicial = ctrl.isLoading && !ctrl.hasLoadedOnce;
        final hayLista =
            !cargandoInicial &&
            ctrl.error == null &&
            ctrl.productos.isNotEmpty &&
            filtrados.isNotEmpty;

        return SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                maxWidth: GpagoTokens.maxContentWidth,
              ),
              child: RefreshIndicator(
                onRefresh: widget.onRefresh,
                child: CustomScrollView(
                  controller: _scroll,
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                      sliver: SliverList(
                        delegate: SliverChildListDelegate([
                          _Header(
                            onBackHome: widget.onBackHome,
                            onRefresh: widget.onRefresh,
                            cargando: ctrl.isLoading,
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            key: const Key('catalog_search_field'),
                            controller: _searchController,
                            onChanged: ctrl.actualizarBusqueda,
                            inputFormatters: const [GpagoFiltros.busqueda],
                            textInputAction: TextInputAction.search,
                            decoration: InputDecoration(
                              labelText: 'Buscar servicio o producto',
                              hintText: 'Nombre del servicio o producto',
                              prefixIcon: const Icon(Icons.search_rounded),
                              suffixIcon: ctrl.searchQuery.isNotEmpty
                                  ? IconButton(
                                      key: const Key('catalog_search_clear'),
                                      tooltip: 'Limpiar búsqueda',
                                      onPressed: _clearFilters,
                                      icon: const Icon(Icons.close_rounded),
                                    )
                                  : null,
                            ),
                          ),
                          if (categorias.isNotEmpty) ...[
                            const SizedBox(height: 12),
                            _CategoryChips(
                              total: ctrl.productos.length,
                              todasSeleccionada: ctrl.filterAllCategories,
                              onTodas: ctrl.seleccionarTodasLasCategorias,
                              categorias: categorias,
                              seleccionada: ctrl.selectedCategoryId,
                              onSelect: ctrl.seleccionarCategoria,
                            ),
                          ],
                          const SizedBox(height: 12),
                          if (cargandoInicial)
                            const GpagoLoadingState(
                              message: 'Cargando catálogo de servicios...',
                            )
                          else if (ctrl.error != null)
                            GpagoStatusBanner(
                              tone: ctrl.error!.isNetworkError
                                  ? GpagoBannerTone.network
                                  : GpagoBannerTone.rejected,
                              title: ctrl.error!.isNetworkError
                                  ? ctrl.error!.info.titulo
                                  : 'Catálogo no disponible',
                              description: ctrl.error!.info.mensaje,
                              action: ElevatedButton.icon(
                                key: const Key('catalog_retry_button'),
                                onPressed: ctrl.isLoading
                                    ? null
                                    : widget.onRefresh,
                                icon: const Icon(Icons.refresh_rounded),
                                label: const Text('Reintentar'),
                              ),
                            )
                          else if (ctrl.productos.isEmpty)
                            GpagoEmptyState(
                              icon: Icons.inventory_2_rounded,
                              title: 'Catálogo sin productos disponibles',
                              description:
                                  'No hay servicios activos sincronizados en este momento.',
                              action: ElevatedButton.icon(
                                key: const Key('catalog_empty_retry_button'),
                                onPressed: ctrl.isLoading
                                    ? null
                                    : widget.onRefresh,
                                icon: const Icon(Icons.refresh_rounded),
                                label: const Text('Consultar nuevamente'),
                              ),
                            )
                          else if (filtrados.isEmpty)
                            GpagoEmptyState(
                              icon: Icons.search_off_rounded,
                              title: 'Sin resultados para tu filtro',
                              description:
                                  'Prueba otro término de búsqueda o selecciona todas las categorías.',
                              action: OutlinedButton(
                                key: const Key('catalog_clear_filters_button'),
                                onPressed: _clearFilters,
                                child: const Text('Limpiar filtros'),
                              ),
                            )
                          else
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Text(
                                filtrados.length == 1
                                    ? '1 producto'
                                    : '${filtrados.length} productos',
                                style: GpagoTokens.helpStyle,
                              ),
                            ),
                        ]),
                      ),
                    ),
                    if (hayLista)
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                        sliver: SliverList.separated(
                          itemCount: visibles.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (context, i) => GpagoFadeSlide(
                            key: ValueKey('catalogo_${_pagina}_$i'),
                            index: i < 8 ? i : 0,
                            child: GpagoPressable(
                              child: _ProductRow(
                                producto: visibles[i],
                                onInspect: () =>
                                    _openDetail(context, visibles[i]),
                              ),
                            ),
                          ),
                        ),
                      ),
                    if (hayLista && totalPaginas > 1)
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                        sliver: SliverToBoxAdapter(
                          child: GpagoPaginationBar(
                            key: const Key('catalog_pagination_bar'),
                            currentPage: _pagina,
                            totalPages: totalPaginas,
                            semanticsLabel: 'Paginación del catálogo',
                            prevButtonKey: const Key('catalog_prev_page_button'),
                            nextButtonKey: const Key('catalog_next_page_button'),
                            onPageSelected: _irAPagina,
                          ),
                        ),
                      ),
                    const SliverToBoxAdapter(child: GpagoLogoAttribution()),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.onBackHome,
    required this.onRefresh,
    required this.cargando,
  });

  final VoidCallback? onBackHome;
  final Future<void> Function() onRefresh;
  final bool cargando;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        if (onBackHome != null)
          IconButton(
            key: const Key('catalog_back_home_button'),
            tooltip: 'Volver a Inicio',
            onPressed: onBackHome,
            icon: const Icon(Icons.arrow_back_rounded),
          ),
        Expanded(
          child: Semantics(
            header: true,
            child: const Text(
              'Catálogo de servicios',
              style: GpagoTokens.titleStyle,
            ),
          ),
        ),
        IconButton(
          key: const Key('catalog_refresh_button'),
          tooltip: 'Actualizar catálogo',
          onPressed: cargando ? null : onRefresh,
          icon: const Icon(Icons.refresh_rounded),
        ),
      ],
    );
  }
}

/// Categorías en una sola fila con desplazamiento horizontal.
class _CategoryChips extends StatelessWidget {
  const _CategoryChips({
    required this.total,
    required this.todasSeleccionada,
    required this.onTodas,
    required this.categorias,
    required this.seleccionada,
    required this.onSelect,
  });

  final int total;
  final bool todasSeleccionada;
  final VoidCallback onTodas;
  final List<CategoriaProductosGroup> categorias;
  final int? seleccionada;
  final void Function(int? categoryId) onSelect;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          _CategoryChip(
            key: const Key('catalog_chip_all'),
            icon: Icons.apps_rounded,
            label: 'Todas',
            count: total,
            selected: todasSeleccionada,
            onTap: onTodas,
          ),
          for (final cat in categorias) ...[
            const SizedBox(width: 8),
            _CategoryChip(
              key: Key('catalog_chip_${cat.idCatTipoServicio ?? 'none'}'),
              icon:
                  GpagoCategorias.icono(cat.idCatTipoServicio) ??
                  Icons.category_rounded,
              label: cat.etiqueta,
              count: cat.productos.length,
              selected:
                  !todasSeleccionada && seleccionada == cat.idCatTipoServicio,
              onTap: () => onSelect(cat.idCatTipoServicio),
            ),
          ],
        ],
      ),
    );
  }
}

class _CategoryChip extends StatelessWidget {
  const _CategoryChip({
    super.key,
    required this.icon,
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: '$label, $count ${count == 1 ? 'producto' : 'productos'}',
      excludeSemantics: true,
      onTap: onTap,
      child: ChoiceChip(
        selected: selected,
        onSelected: (_) => onTap(),
        avatar: Icon(
          icon,
          size: 18,
          color: selected ? GpagoTokens.primary : GpagoTokens.muted,
        ),
        label: Text('$label · $count'),
        selectedColor: GpagoTokens.primarySoft,
        showCheckmark: false,
        side: BorderSide(
          color: selected ? GpagoTokens.primary : GpagoTokens.hairline,
          width: selected ? 2 : 1,
        ),
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.producto, required this.onInspect});

  final ProductoCatalogoDto producto;
  final VoidCallback onInspect;

  @override
  Widget build(BuildContext context) {
    final activo = producto.estaDisponible;
    final importe = _formatPrecio(producto.precio);

    return Card(
      key: Key('product_card_${producto.idProducto}'),
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label:
            '${producto.nombreProducto}, ${producto.nombreServicio}, $importe, '
            '${activo ? 'activo en catálogo' : 'no activo'}. Ver detalle',
        excludeSemantics: true,
        onTap: onInspect,
        child: InkWell(
          key: Key('product_detail_button_${producto.idProducto}'),
          onTap: onInspect,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 64),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Row(
                children: [
                  GpagoServiceVisual(
                    idServicio: producto.idServicio,
                    idCatTipoServicio: producto.idCatTipoServicio,
                    nombre: producto.nombreServicio,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          producto.nombreServicio,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: GpagoTokens.helpStyle,
                        ),
                        Text(
                          producto.nombreProducto,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: GpagoTokens.bodyStyle.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              importe,
                              style: GpagoTokens.bodyStyle.copyWith(
                                color: GpagoTokens.primary,
                                fontWeight: FontWeight.w700,
                                fontFeatures: const [
                                  FontFeature.tabularFigures(),
                                ],
                              ),
                            ),
                            _AvailabilityBadge(disponible: activo),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: GpagoTokens.primary,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _AvailabilityBadge extends StatelessWidget {
  const _AvailabilityBadge({required this.disponible});

  final bool disponible;

  @override
  Widget build(BuildContext context) {
    return disponible
        ? const GpagoStatusPill.success(label: 'Activo en catálogo')
        : const GpagoStatusPill.pending(label: 'No activo');
  }
}

class _ProductDetailSheet extends StatelessWidget {
  const _ProductDetailSheet({
    required this.producto,
    this.onStartPurchase,
    this.hasPurchaseAccount = true,
  });

  final ProductoCatalogoDto producto;
  final void Function(ProductoCatalogoDto producto)? onStartPurchase;
  final bool hasPurchaseAccount;

  @override
  Widget build(BuildContext context) {
    final ayuda = producto.textoAyuda;

    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                GpagoServiceVisual(
                  idServicio: producto.idServicio,
                  idCatTipoServicio: producto.idCatTipoServicio,
                  nombre: producto.nombreServicio,
                  size: 52,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        producto.nombreProducto,
                        style: GpagoTokens.subtitleStyle,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        producto.nombreServicio,
                        style: GpagoTokens.helpStyle,
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Cerrar detalle',
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _AvailabilityBadge(disponible: producto.estaDisponible),
                Chip(label: Text(producto.etiquetaCategoria)),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              _formatPrecio(producto.precio),
              style: GpagoTokens.amountStyle,
            ),
            const SizedBox(height: 4),
            const Text(
              'Importe de catálogo. El monto a pagar lo confirma el servidor al validar la compra.',
              style: GpagoTokens.helpStyle,
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: GpagoTokens.canvas,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _MetadataRow(
                    label: 'ID de producto',
                    value: '${producto.idProducto}',
                  ),
                  const SizedBox(height: 8),
                  _MetadataRow(
                    label: 'ID de servicio',
                    value: producto.idServicio?.toString() ?? 'No especificado',
                  ),
                  const SizedBox(height: 8),
                  _MetadataRow(
                    label: 'Tipo de referencia',
                    value:
                        (producto.tipoReferencia != null &&
                            producto.tipoReferencia!.trim().isNotEmpty)
                        ? producto.tipoReferencia!.trim()
                        : 'No especificada',
                  ),
                  const SizedBox(height: 8),
                  _MetadataRow(
                    label: 'Dígito verificador',
                    value: producto.hasDigitoVerificador
                        ? 'Sí requiere'
                        : 'No requiere',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: GpagoTokens.surface,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: GpagoTokens.hairline),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.info_outline_rounded,
                    size: 20,
                    color: GpagoTokens.primary,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      ayuda ??
                          'Sin indicaciones adicionales registradas para este producto.',
                      style: GpagoTokens.helpStyle,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            if (producto.estaDisponible && !hasPurchaseAccount) ...[
              const GpagoStatusBanner(
                tone: GpagoBannerTone.pending,
                title: 'Cuenta financiera requerida',
                description:
                    'No tienes una cuenta propia activa con identificador en el servidor para iniciar compras.',
              ),
              const SizedBox(height: 12),
            ],
            if (producto.estaDisponible && hasPurchaseAccount) ...[
              const Text(
                'Estar activo en el catálogo no garantiza que se pueda comprar: la habilitación se comprueba al validar el pago.',
                style: GpagoTokens.helpStyle,
              ),
              const SizedBox(height: 12),
            ],
            ElevatedButton(
              key: const Key('product_detail_action_button'),
              onPressed: producto.estaDisponible && hasPurchaseAccount
                  ? () {
                      Navigator.of(context).pop();
                      onStartPurchase?.call(producto);
                    }
                  : null,
              child: Text(
                !producto.estaDisponible
                    ? 'Producto no activo en catálogo'
                    : (!hasPurchaseAccount
                          ? 'Sin cuenta activa para comprar'
                          : 'Continuar a compra'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetadataRow extends StatelessWidget {
  const _MetadataRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Flexible(child: Text(label, style: GpagoTokens.helpStyle)),
        const SizedBox(width: 12),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: GpagoTokens.folioStyle.copyWith(fontWeight: FontWeight.w600),
          ),
        ),
      ],
    );
  }
}

String _formatPrecio(double? precio) {
  if (precio == null || precio <= 0) {
    return 'Importe variable';
  }
  return GpagoTokens.formatMxn(precio);
}
