import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../controllers/history_controller.dart';
import '../models/history_models.dart';
import '../theme/gpago_theme.dart';
import '../widgets/gpago_motion.dart';
import '../models/gpago_error_info.dart';
import '../widgets/gpago_service_visual.dart';
import '../widgets/gpago_widgets.dart';

/// Historial de compras `CAPTURED`, agrupadas por fecha cuando la API la entrega.
class HistoryView extends StatelessWidget {
  const HistoryView({
    super.key,
    required this.controller,
    required this.onRefresh,
    required this.onLoadPage,
    required this.onOpenDetail,
    this.onBackHome,
  });

  /// Vuelve a Inicio; si es nulo no se muestra el botón.
  final VoidCallback? onBackHome;

  final HistoryController controller;
  final Future<void> Function() onRefresh;
  final Future<void> Function(int page) onLoadPage;
  final Future<void> Function(ComprobanteHistorialDto item) onOpenDetail;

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
                  physics: const AlwaysScrollableScrollPhysics(),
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
                                  'Historial de pagos aplicados',
                                  style: GpagoTokens.titleStyle,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                ctrl.hasLoadedOnce
                                    ? 'Solo operaciones confirmadas (CAPTURED) · Total: ${ctrl.totalElementos}'
                                    : 'Solo operaciones confirmadas (CAPTURED)',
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
                    if (ctrl.isLoading && !ctrl.hasLoadedOnce)
                      const GpagoLoadingState(
                        message: 'Cargando compras exitosas...',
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
                          icon: const Icon(Icons.refresh),
                          label: const Text('Reintentar'),
                        ),
                      )
                    else if (todos.isEmpty)
                      GpagoEmptyState(
                        key: const Key('history_empty_state'),
                        icon: Icons.receipt_long_rounded,
                        title: 'Sin compras capturadas registradas',
                        description:
                            'Aquí aparecerán únicamente tus pagos confirmados en estado CAPTURED.',
                        action: ElevatedButton.icon(
                          key: const Key('history_empty_refresh_button'),
                          onPressed: ctrl.isLoading ? null : onRefresh,
                          icon: const Icon(Icons.refresh),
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
                              'La búsqueda revisa solo las compras de la página actual. Prueba otro término o cambia de página.',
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
                      _PaginationBar(controller: ctrl, onLoadPage: onLoadPage),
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
                icon: const Icon(Icons.close),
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
    const pill = GpagoStatusPill.success(label: 'Capturada');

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
                    _TraceRow(
                      label: 'Folio externo',
                      value: folioExterno ?? 'Sin folio externo reportado',
                    ),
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

class _PaginationBar extends StatelessWidget {
  const _PaginationBar({
    required this.controller,
    required this.onLoadPage,
  });

  final HistoryController controller;
  final Future<void> Function(int page) onLoadPage;

  @override
  Widget build(BuildContext context) {
    final totalPagesSafe = controller.totalPaginas > 0
        ? controller.totalPaginas
        : 1;

    return Card(
      key: const Key('history_pagination_bar'),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Wrap(
          spacing: 12,
          runSpacing: 12,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            OutlinedButton.icon(
              key: const Key('history_prev_page_button'),
              onPressed: (!controller.isLoading && controller.hasPreviousPage)
                  ? () => onLoadPage(controller.currentPage - 1)
                  : null,
              icon: const Icon(Icons.chevron_left),
              label: const Text('Anterior'),
            ),
            Text(
              'Página ${controller.currentPage + 1} de $totalPagesSafe',
              style: GpagoTokens.bodyStyle.copyWith(fontWeight: FontWeight.w600),
            ),
            OutlinedButton.icon(
              key: const Key('history_next_page_button'),
              onPressed: (!controller.isLoading && controller.hasNextPage)
                  ? () => onLoadPage(controller.currentPage + 1)
                  : null,
              icon: const Icon(Icons.chevron_right),
              label: const Text('Siguiente'),
            ),
          ],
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
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('$etiqueta copiado al portapapeles')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final detail = controller.selectedDetail ?? initialItem;
        final folioExterno = detail.folioExternoDisponible;

        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(
                      Icons.check_circle,
                      color: GpagoTokens.successInk,
                      size: 26,
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Text(
                        'Detalle del comprobante',
                        style: GpagoTokens.subtitleStyle,
                      ),
                    ),
                    IconButton(
                      tooltip: 'Cerrar detalle',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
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
                      icon: const Icon(Icons.refresh),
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
                        label: 'UUID de operación (servidor)',
                        value: detail.id,
                        copyButtonKey: Key('history_copy_uuid_${detail.id}'),
                        onCopy: () => _copiar(
                          context,
                          detail.id,
                          'UUID de operación',
                        ),
                      ),
                      const SizedBox(height: 12),
                      _TraceDetailBlock(
                        label: 'Referencia UPC interna',
                        value: detail.referenciaInternaUpc,
                        copyButtonKey: Key('history_copy_upc_${detail.id}'),
                        onCopy: () => _copiar(
                          context,
                          detail.referenciaInternaUpc,
                          'Referencia UPC',
                        ),
                      ),
                      const SizedBox(height: 12),
                      _TraceDetailBlock(
                        label: 'Folio proveedor externo (id_tx)',
                        value: folioExterno ?? 'Sin folio externo reportado',
                        copyButtonKey: folioExterno != null
                            ? Key('history_copy_tx_${detail.id}')
                            : null,
                        onCopy: folioExterno != null
                            ? () => _copiar(
                                context,
                                folioExterno,
                                'Folio externo',
                              )
                            : null,
                      ),
                      const SizedBox(height: 12),
                      _TraceRow(
                        label: 'Fecha de captura (servidor)',
                        value: detail.fechaVisible != null
                            ? GpagoTokens.formatServerTimestamp(
                                detail.fechaVisible!,
                              )
                            : 'No disponible',
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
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
                icon: const Icon(Icons.copy, size: 16),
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
