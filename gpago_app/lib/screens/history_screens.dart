import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../validation/captura_filtros.dart';
import '../controllers/history_controller.dart';
import '../models/history_models.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../widgets/gpago_notifier.dart';
import '../models/gpago_error_info.dart';
import '../widgets/gpago_service_visual.dart';
import '../widgets/gpago_widgets.dart';

/// Historial de operaciones propias (pagadas, rechazadas y pendientes), agrupadas por fecha.
class HistoryView extends StatelessWidget {
  const HistoryView({
    super.key,
    required this.controller,
    required this.onRefresh,
    required this.onLoadPage,
    required this.onOpenDetail,
    required this.onApplyFilters,
    this.onBackHome,
  });

  /// Vuelve a Inicio; si es nulo no se muestra el botón.
  final VoidCallback? onBackHome;

  final HistoryController controller;
  final Future<void> Function() onRefresh;
  final Future<void> Function(int page) onLoadPage;
  final Future<void> Function(ComprobanteHistorialDto item) onOpenDetail;

  /// Aplica filtros de estado y fechas y recarga desde la primera página.
  final Future<void> Function(
    FiltroEstadoHistorial estado,
    DateTime? desde,
    DateTime? hasta,
  )
  onApplyFilters;

  /// Agrupa conservando el orden del servidor; sin fecha va al final.
  static List<_DateGroup> _agrupar(List<ComprobanteHistorialDto> items) {
    final groups = <String, _DateGroup>{};
    final sinFecha = <ComprobanteHistorialDto>[];
    for (final item in items) {
      final fecha = item.fechaVisible;
      if (fecha == null) {
        sinFecha.add(item);
        continue;
      }
      final local = fecha.toLocal();
      final key = '${local.year}-${local.month}-${local.day}';
      groups
          .putIfAbsent(
            key,
            () => _DateGroup(GpagoTokens.formatFechaLarga(fecha), []),
          )
          .items
          .add(item);
    }
    final result = groups.values.toList();
    if (sinFecha.isNotEmpty) {
      result.add(_DateGroup('Fecha no disponible', sinFecha));
    }
    return result;
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final ctrl = controller;
        final todos = ctrl.items;
        final items = ctrl.itemsFiltrados;

        return SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                maxWidth: GpagoTokens.maxContentWidth,
              ),
              child: RefreshIndicator(
                onRefresh: onRefresh,
                child: ListView(
                  physics: const BouncingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  padding: const EdgeInsets.all(16),
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (onBackHome != null)
                          IconButton(
                            key: const Key('history_back_home_button'),
                            tooltip: 'Volver a Inicio',
                            onPressed: onBackHome,
                            icon: const Icon(Icons.arrow_back_rounded),
                          ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Semantics(
                                header: true,
                                child: const Text(
                                  'Historial',
                                  style: GpagoTokens.titleStyle,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                ctrl.hasLoadedOnce
                                    ? 'Pagos, rechazos y operaciones pendientes · Total: ${ctrl.totalElementos}'
                                    : 'Pagos, rechazos y operaciones pendientes',
                                style: GpagoTokens.helpStyle,
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          key: const Key('history_refresh_button'),
                          tooltip: 'Actualizar historial',
                          onPressed: ctrl.isLoading ? null : onRefresh,
                          icon: const Icon(Icons.refresh_rounded),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    _HistoryFilters(
                      controller: ctrl,
                      onApply: onApplyFilters,
                    ),
                    const SizedBox(height: 12),
                    if (ctrl.isLoading && !ctrl.hasLoadedOnce)
                      const GpagoLoadingState(
                        message: 'Cargando historial...',
                      )
                    else if (ctrl.error != null)
                      GpagoStatusBanner(
                        tone: ctrl.error!.isNetworkError
                            ? GpagoBannerTone.network
                            : GpagoBannerTone.rejected,
                        title: ctrl.error!.isNetworkError
                            ? ctrl.error!.info.titulo
                            : 'No se pudo consultar el historial',
                        description: ctrl.error!.info.mensaje,
                        action: ElevatedButton.icon(
                          key: const Key('history_retry_button'),
                          onPressed: ctrl.isLoading ? null : onRefresh,
                          icon: const Icon(Icons.refresh_rounded),
                          label: const Text('Reintentar'),
                        ),
                      )
                    else if (todos.isEmpty)
                      GpagoEmptyState(
                        key: const Key('history_empty_state'),
                        icon: Icons.receipt_long_rounded,
                        title: switch (ctrl.filtroEstado) {
                          FiltroEstadoHistorial.todas => 'Sin operaciones',
                          FiltroEstadoHistorial.pagadas => 'Sin pagos confirmados',
                          FiltroEstadoHistorial.rechazadas =>
                            'Sin operaciones rechazadas',
                          FiltroEstadoHistorial.pendientes =>
                            'Sin operaciones pendientes',
                        },
                        description:
                            'Aquí aparecerán tus pagos, rechazos y operaciones pendientes de confirmación.',
                        action: ElevatedButton.icon(
                          key: const Key('history_empty_refresh_button'),
                          onPressed: ctrl.isLoading ? null : onRefresh,
                          icon: const Icon(Icons.refresh_rounded),
                          label: const Text('Consultar nuevamente'),
                        ),
                      )
                    else ...[
                      _HistorySearchField(
                        initialQuery: ctrl.searchQuery,
                        onChanged: ctrl.actualizarBusqueda,
                      ),
                      const SizedBox(height: 8),
                      if (items.isEmpty)
                        GpagoEmptyState(
                          key: const Key('history_no_match_state'),
                          icon: Icons.search_off_rounded,
                          title: 'Sin coincidencias en esta página',
                          description:
                              'La búsqueda revisa solo las operaciones de la página actual. Prueba otro término o cambia de página.',
                          action: OutlinedButton(
                            key: const Key('history_clear_search_button'),
                            onPressed: () => ctrl.actualizarBusqueda(''),
                            child: const Text('Limpiar búsqueda'),
                          ),
                        ),
                      for (final group in _agrupar(items)) ...[
                        GpagoFadeSlide(
                          index: items.indexOf(group.items.first) ~/ 2,
                          child: Padding(
                          padding: const EdgeInsets.fromLTRB(4, 8, 4, 8),
                          child: Semantics(
                            header: true,
                            child: Text(
                              group.label,
                              style: GpagoTokens.helpStyle.copyWith(
                                fontWeight: FontWeight.w700,
                                color: GpagoTokens.ink,
                              ),
                            ),
                          ),
                          ),
                        ),
                        GpagoFadeSlide(
                          index: items.indexOf(group.items.first) ~/ 2 + 1,
                          child: Card(
                            clipBehavior: Clip.antiAlias,
                            child: Column(
                              children: [
                                for (var i = 0; i < group.items.length; i++) ...[
                                  if (i > 0) const Divider(indent: 16),
                                  _HistoryItemCard(
                                    item: group.items[i],
                                    onInspect: () =>
                                        onOpenDetail(group.items[i]),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 20),
                      GpagoPaginationBar(
                        key: const Key('history_pagination_bar'),
                        currentPage: ctrl.currentPage,
                        totalPages: ctrl.totalPaginas,
                        isLoading: ctrl.isLoading,
                        semanticsLabel: 'Paginación del historial',
                        prevButtonKey: const Key('history_prev_page_button'),
                        nextButtonKey: const Key('history_next_page_button'),
                        onPageSelected: onLoadPage,
                      ),
                    ],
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

/// Estado con texto + icono + color (nunca solo color).
GpagoStatusPill _pillDe(ComprobanteHistorialDto item) {
  if (item.esCapturada) return GpagoStatusPill.success(label: item.etiquetaEstado);
  if (item.esRechazada) {
    return GpagoStatusPill(
      label: item.etiquetaEstado,
      icon: Icons.cancel_rounded,
      ink: GpagoTokens.rejectedInk,
      background: GpagoTokens.rejectedBg,
    );
  }
  return GpagoStatusPill.pending(label: item.etiquetaEstado);
}

({IconData icon, Color color}) _iconoDocumento(ComprobanteHistorialDto d) {
  if (d.esCapturada) {
    return (icon: Icons.check_circle_rounded, color: GpagoTokens.successInk);
  }
  if (d.esRechazada) {
    return (icon: Icons.cancel_rounded, color: GpagoTokens.rejectedInk);
  }
  return (icon: Icons.schedule_rounded, color: GpagoTokens.pendingInk);
}

class _HistoryFilters extends StatelessWidget {
  const _HistoryFilters({required this.controller, required this.onApply});

  final HistoryController controller;
  final Future<void> Function(
    FiltroEstadoHistorial estado,
    DateTime? desde,
    DateTime? hasta,
  )
  onApply;

  Future<DateTime?> _elegir(BuildContext context, DateTime? inicial) {
    final ahora = DateTime.now();
    return showDatePicker(
      context: context,
      initialDate: inicial ?? ahora,
      firstDate: DateTime(2020),
      lastDate: DateTime(ahora.year + 1),
      helpText: 'Selecciona una fecha',
    );
  }

  String _texto(DateTime? d) => d == null
      ? 'Sin definir'
      : '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';

  @override
  Widget build(BuildContext context) {
    final c = controller;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GpagoTileGrid(
          gridKey: const Key('history_filter_chips'),
          tiles: [
            for (final f in FiltroEstadoHistorial.values)
              GpagoTileData(
                tileKey: Key('history_filter_${f.name}'),
                label: f.etiqueta,
                icon: switch (f) {
                  FiltroEstadoHistorial.todas => Icons.receipt_long_rounded,
                  FiltroEstadoHistorial.pagadas => Icons.check_circle_rounded,
                  FiltroEstadoHistorial.rechazadas => Icons.cancel_rounded,
                  FiltroEstadoHistorial.pendientes =>
                    Icons.hourglass_top_rounded,
                },
                selected: c.filtroEstado == f,
                onTap: c.isLoading ? null : () => onApply(f, c.desde, c.hasta),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _BotonFecha(
                key: const Key('history_filter_desde'),
                titulo: 'Desde',
                valor: _texto(c.desde),
                onPressed: c.isLoading
                    ? null
                    : () async {
                        final d = await _elegir(context, c.desde);
                        if (d != null) {
                          await onApply(c.filtroEstado, d, c.hasta);
                        }
                      },
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _BotonFecha(
                key: const Key('history_filter_hasta'),
                titulo: 'Hasta',
                valor: _texto(c.hasta),
                onPressed: c.isLoading
                    ? null
                    : () async {
                        final d = await _elegir(context, c.hasta);
                        if (d != null) {
                          await onApply(c.filtroEstado, c.desde, d);
                        }
                      },
              ),
            ),
          ],
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: Wrap(
            children: [
            if (c.desde != null || c.hasta != null)
              TextButton(
                key: const Key('history_filter_clear_dates'),
                onPressed: c.isLoading
                    ? null
                    : () => onApply(c.filtroEstado, null, null),
                child: const Text('Quitar fechas'),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _HistorySearchField extends StatefulWidget {
  const _HistorySearchField({
    required this.initialQuery,
    required this.onChanged,
  });

  final String initialQuery;
  final ValueChanged<String> onChanged;

  @override
  State<_HistorySearchField> createState() => _HistorySearchFieldState();
}

class _HistorySearchFieldState extends State<_HistorySearchField> {
  late final TextEditingController _controller = TextEditingController(
    text: widget.initialQuery,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return TextField(
      key: const Key('history_search_field'),
      controller: _controller,
      onChanged: (v) {
        widget.onChanged(v);
        setState(() {});
      },
      textInputAction: TextInputAction.search,
      inputFormatters: const [GpagoFiltros.busqueda],
      decoration: InputDecoration(
        labelText: 'Buscar en esta página',
        hintText: 'Producto, servicio, folio o monto',
        prefixIcon: const Icon(Icons.search_rounded),
        suffixIcon: _controller.text.isNotEmpty
            ? IconButton(
                key: const Key('history_search_clear'),
                tooltip: 'Limpiar búsqueda',
                onPressed: () {
                  _controller.clear();
                  widget.onChanged('');
                  setState(() {});
                },
                icon: const Icon(Icons.close_rounded),
              )
            : null,
      ),
    );
  }
}

class _DateGroup {
  _DateGroup(this.label, this.items);

  final String label;
  final List<ComprobanteHistorialDto> items;
}

class _HistoryItemCard extends StatelessWidget {
  const _HistoryItemCard({required this.item, required this.onInspect});

  final ComprobanteHistorialDto item;
  final VoidCallback onInspect;

  @override
  Widget build(BuildContext context) {
    final folioExterno = item.folioExternoDisponible;
    final fecha = item.fechaVisible;
    final hora = fecha != null ? GpagoTokens.formatHora(fecha) : null;
    final scale = MediaQuery.textScalerOf(context).scale(16) / 16;

    final amount = Text(
      GpagoTokens.formatMxn(item.monto),
      key: Key('history_amount_${item.id}'),
      style: GpagoTokens.bodyStyle.copyWith(
        fontWeight: FontWeight.w700,
        fontSize: 17,
        fontFeatures: const [FontFeature.tabularFigures()],
      ),
    );
    final pill = _pillDe(item);

    final title = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          item.nombreProductoVisible,
          style: GpagoTokens.bodyStyle.copyWith(fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 2),
        Text(
          hora != null
              ? '${item.nombreServicioVisible} · $hora'
              : item.nombreServicioVisible,
          style: GpagoTokens.helpStyle,
        ),
      ],
    );

    return Semantics(
      container: true,
      child: InkWell(
        key: Key('history_detail_button_${item.id}'),
        onTap: onInspect,
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            minHeight: GpagoTokens.minTouchTarget,
          ),
          child: Padding(
            key: Key('history_card_${item.id}'),
            padding: const EdgeInsets.all(16),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final stacked = constraints.maxWidth < 340 || scale > 1.3;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        GpagoServiceVisual(
                          idServicio: item.idServicio,
                          idCatTipoServicio: null,
                          nombre: item.nombreServicioVisible,
                          size: 40,
                        ),
                        const SizedBox(width: 12),
                        Expanded(child: title),
                        if (!stacked) ...[
                          const SizedBox(width: 12),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [amount, const SizedBox(height: 6), pill],
                          ),
                        ],
                      ],
                    ),
                    if (stacked) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 12,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [amount, pill],
                      ),
                    ],
                    const SizedBox(height: 10),
                    if (item.esCapturada)
                      _TraceRow(
                        label: 'Folio externo',
                        value: folioExterno ?? 'Sin folio externo reportado',
                      )
                    else
                      Text(item.leyendaVisible, style: GpagoTokens.helpStyle),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

class HistoryDetailSheet extends StatelessWidget {
  const HistoryDetailSheet({
    super.key,
    required this.controller,
    required this.initialItem,
    required this.onRetryDetail,
  });

  final HistoryController controller;
  final ComprobanteHistorialDto initialItem;
  final Future<void> Function() onRetryDetail;

  Future<void> _copiar(
    BuildContext context,
    String valor,
    String etiqueta,
  ) async {
    await Clipboard.setData(ClipboardData(text: valor));
    if (!context.mounted) return;
    GpagoNotifierScope.of(context).success('$etiqueta copiado');
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final detail = controller.selectedDetail ?? initialItem;
        final folioExterno = detail.folioExternoDisponible;
        final visual = _iconoDocumento(detail);
        final fecha = detail.fechaVisible;
        final upc = detail.referenciaInternaUpc.trim();

        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Icon(visual.icon, color: visual.color, size: 26),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Semantics(
                        header: true,
                        child: Text(
                          detail.leyendaVisible,
                          key: const Key('history_detail_title'),
                          style: GpagoTokens.subtitleStyle,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Cerrar detalle',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Align(alignment: Alignment.centerLeft, child: _pillDe(detail)),
                const SizedBox(height: 8),
                Text(
                  detail.nombreProductoVisible,
                  style: GpagoTokens.bodyStyle.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  '${detail.nombreServicioVisible} · Cuenta ID #${detail.cuentaId}',
                  style: GpagoTokens.helpStyle,
                ),
                const SizedBox(height: 12),
                Text(
                  GpagoTokens.formatMxn(detail.monto),
                  style: GpagoTokens.amountStyle,
                ),
                if (detail.requiereRevisionManual) ...[
                  const SizedBox(height: 12),
                  const GpagoStatusBanner(
                    tone: GpagoBannerTone.pending,
                    title: 'Requiere conciliación',
                    description:
                        'Esta operación necesita revisión manual en el servidor. Mientras tanto no acredita un pago.',
                  ),
                ],
                if (controller.isLoadingDetail) ...[
                  const SizedBox(height: 12),
                  const LinearProgressIndicator(),
                ] else if (controller.detailError != null) ...[
                  const SizedBox(height: 12),
                  GpagoStatusBanner(
                    tone: controller.detailError!.isNetworkError
                        ? GpagoBannerTone.network
                        : GpagoBannerTone.rejected,
                    title: 'No se pudo refrescar el detalle',
                    description: controller.detailError!.mensaje,
                    action: OutlinedButton.icon(
                      key: const Key('history_detail_retry_button'),
                      onPressed: onRetryDetail,
                      icon: const Icon(Icons.refresh_rounded),
                      label: const Text('Reintentar'),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: GpagoTokens.canvas,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: GpagoTokens.hairline),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _TraceDetailBlock(
                        label: 'Folio interno',
                        value: detail.id,
                        copyButtonKey: Key('history_copy_uuid_${detail.id}'),
                        onCopy: () =>
                            _copiar(context, detail.id, 'Folio interno'),
                      ),
                      const SizedBox(height: 12),
                      _TraceRow(
                        label: detail.esCapturada
                            ? 'Fecha de captura (servidor)'
                            : 'Fecha del intento (servidor)',
                        value: fecha != null
                            ? GpagoTokens.formatServerTimestamp(fecha)
                            : 'No disponible',
                      ),
                      const SizedBox(height: 12),
                      _TraceRow(label: 'Estado', value: detail.etiquetaEstado),
                      if (detail.referenciaEnmascarada != null &&
                          detail.referenciaEnmascarada!.trim().isNotEmpty) ...[
                        const SizedBox(height: 12),
                        _TraceRow(
                          label: 'Referencia',
                          value: detail.referenciaEnmascarada!.trim(),
                        ),
                      ],
                      if (upc.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        _TraceDetailBlock(
                          label: 'Referencia interna (UPC)',
                          value: upc,
                          copyButtonKey: Key('history_copy_upc_${detail.id}'),
                          onCopy: () =>
                              _copiar(context, upc, 'Referencia interna'),
                        ),
                      ],
                      if (folioExterno != null) ...[
                        const SizedBox(height: 12),
                        _TraceDetailBlock(
                          label: 'Folio del proveedor',
                          value: folioExterno,
                          copyButtonKey: Key('history_copy_tx_${detail.id}'),
                          onCopy: () =>
                              _copiar(context, folioExterno, 'Folio del proveedor'),
                        ),
                      ],
                    ],
                  ),
                ),
                if (!detail.esCapturada) ...[
                  if (detail.codigoProveedor == '-1') ...[
                    const SizedBox(height: 12),
                    const GpagoStatusBanner(
                      key: Key('history_provider_minus_one_banner'),
                      tone: GpagoBannerTone.network,
                      title: 'Servicio temporalmente no disponible (código -1)',
                      description:
                          'GestoPago respondió con el código -1. El pago no está confirmado; consulta su estado antes de volver a pagar.',
                    ),
                  ],
                  const SizedBox(height: 12),
                  Text(
                    '${detail.leyendaVisible}.',
                    key: const Key('history_detail_legend'),
                    style: GpagoTokens.helpStyle,
                  ),
                ],
                const SizedBox(height: 20),
                if (detail.leyendaProducto?.trim().isNotEmpty == true)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Información del producto',
                          style: GpagoTokens.helpStyle,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          detail.leyendaProducto!.trim(),
                          key: const Key('history_detail_product_legend'),
                          style: GpagoTokens.bodyStyle,
                        ),
                      ],
                    ),
                  ),
                if (detail.esPendiente) ...[
                  OutlinedButton.icon(
                    key: const Key('history_detail_refresh_button'),
                    onPressed: controller.isLoadingDetail ? null : onRetryDetail,
                    icon: const Icon(Icons.refresh_rounded),
                    label: const Text('Consultar estado'),
                  ),
                  const SizedBox(height: 10),
                ],
                ElevatedButton(
                  key: const Key('history_detail_close_button'),
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Text('Cerrar'),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TraceRow extends StatelessWidget {
  const _TraceRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Flexible(child: Text(label, style: GpagoTokens.helpStyle)),
        const SizedBox(width: 8),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: GpagoTokens.folioStyle.copyWith(fontSize: 12),
          ),
        ),
      ],
    );
  }
}

class _TraceDetailBlock extends StatelessWidget {
  const _TraceDetailBlock({
    required this.label,
    required this.value,
    this.copyButtonKey,
    this.onCopy,
  });

  final String label;
  final String value;
  final Key? copyButtonKey;
  final VoidCallback? onCopy;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(child: Text(label, style: GpagoTokens.helpStyle)),
            if (onCopy != null)
              TextButton.icon(
                key: copyButtonKey,
                onPressed: onCopy,
                icon: const Icon(Icons.copy_rounded, size: 16),
                label: const Text('Copiar'),
              ),
          ],
        ),
        SelectableText(
          value,
          style: GpagoTokens.folioStyle.copyWith(fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}


/// Botón de fecha compacto: título pequeño arriba y valor debajo.
class _BotonFecha extends StatelessWidget {
  const _BotonFecha({
    super.key,
    required this.titulo,
    required this.valor,
    required this.onPressed,
  });

  final String titulo;
  final String valor;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: '$titulo: $valor',
      excludeSemantics: true,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          alignment: Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        ),
        child: Row(
          children: [
            const Icon(Icons.event_rounded, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    titulo,
                    style: GpagoTokens.helpStyle.copyWith(fontSize: 12),
                  ),
                  Text(
                    valor,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
