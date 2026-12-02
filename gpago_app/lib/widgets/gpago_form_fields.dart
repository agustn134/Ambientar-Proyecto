import '../validation/captura_filtros.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme/gpago_theme.dart';

/// Encabezado de campo fuera de la caja de entrada para evitar solapamientos
/// con el hint o el valor seleccionado, y marcar campos obligatorios/opcionales.
class _CampoEtiqueta extends StatelessWidget {
  const _CampoEtiqueta({required this.etiqueta, required this.opcional});

  final String etiqueta;
  final bool opcional;

  @override
  Widget build(BuildContext context) {
    final estiloBase = GpagoTokens.bodyStyle.copyWith(
      fontSize: 14,
      fontWeight: FontWeight.w600,
      color: GpagoTokens.ink,
    );
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 6,
        runSpacing: 2,
        children: [
          Text(etiqueta, style: estiloBase),
          if (opcional)
            Text(
              '(opcional)',
              style: GpagoTokens.helpStyle.copyWith(fontSize: 13),
            )
          else
            Semantics(
              label: 'obligatorio',
              child: Text(
                '*',
                style: estiloBase.copyWith(color: GpagoTokens.primary),
              ),
            ),
        ],
      ),
    );
  }
}

/// Campo de texto controlado por un estado externo (p. ej. un controlador de
/// formulario). El error se muestra junto al campo; la validación la decide
/// quien lo usa y se dispara con [onBlur] al salir del campo.
///
/// Es controlado: si [valor] cambia desde fuera (limpiar, elegir una fecha),
/// el texto se actualiza. El [focusNode] lo aporta el padre para poder
/// llevar el foco al primer error.
class GpagoFormTextField extends StatefulWidget {
  const GpagoFormTextField({
    super.key,
    required this.etiqueta,
    required this.valor,
    required this.focusNode,
    required this.onChanged,
    this.onBlur,
    this.error,
    this.ayuda,
    this.hint,
    this.opcional = false,
    this.enabled = true,
    this.obscureText = false,
    this.keyboardType,
    this.textInputAction = TextInputAction.next,
    this.textCapitalization = TextCapitalization.none,
    this.autofillHints,
    this.inputFormatters,
    this.sufijo,
    this.onSubmitted,
  });

  final String etiqueta;
  final String valor;
  final FocusNode focusNode;
  final ValueChanged<String> onChanged;
  final VoidCallback? onBlur;
  final String? error;
  final String? ayuda;
  final String? hint;
  final bool opcional;
  final bool enabled;
  final bool obscureText;
  final TextInputType? keyboardType;
  final TextInputAction textInputAction;
  final TextCapitalization textCapitalization;
  final Iterable<String>? autofillHints;
  final List<TextInputFormatter>? inputFormatters;
  final Widget? sufijo;
  final ValueChanged<String>? onSubmitted;

  @override
  State<GpagoFormTextField> createState() => _GpagoFormTextFieldState();
}

class _GpagoFormTextFieldState extends State<GpagoFormTextField> {
  late final TextEditingController _texto = TextEditingController(
    text: widget.valor,
  );
  bool _teniaFoco = false;

  @override
  void initState() {
    super.initState();
    widget.focusNode.addListener(_alCambiarFoco);
  }

  @override
  void didUpdateWidget(GpagoFormTextField old) {
    super.didUpdateWidget(old);
    if (old.focusNode != widget.focusNode) {
      old.focusNode.removeListener(_alCambiarFoco);
      widget.focusNode.addListener(_alCambiarFoco);
    }
    if (widget.valor != _texto.text) {
      _texto.value = TextEditingValue(
        text: widget.valor,
        selection: TextSelection.collapsed(offset: widget.valor.length),
      );
    }
  }

  void _alCambiarFoco() {
    final tiene = widget.focusNode.hasFocus;
    if (!_teniaFoco && tiene) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && widget.focusNode.hasFocus) {
          Scrollable.ensureVisible(
            context,
            alignment: 0.2,
            duration: const Duration(milliseconds: 200),
          );
        }
      });
    } else if (_teniaFoco && !tiene) {
      widget.onBlur?.call();
    }
    _teniaFoco = tiene;
  }

  @override
  void dispose() {
    widget.focusNode.removeListener(_alCambiarFoco);
    _texto.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        _CampoEtiqueta(etiqueta: widget.etiqueta, opcional: widget.opcional),
        Semantics(
          label: widget.etiqueta,
          child: TextField(
            controller: _texto,
            focusNode: widget.focusNode,
            enabled: widget.enabled,
            obscureText: widget.obscureText,
            keyboardType: widget.keyboardType,
            textInputAction: widget.textInputAction,
            textCapitalization: widget.textCapitalization,
            autofillHints: widget.autofillHints,
            inputFormatters: [
              GpagoFiltros.sinEmojis,
              ...?widget.inputFormatters,
            ],
            autocorrect: !widget.obscureText,
            enableSuggestions: !widget.obscureText,
            onChanged: widget.onChanged,
            onSubmitted: widget.onSubmitted,
            decoration: InputDecoration(
              constraints: const BoxConstraints(
                minHeight: GpagoTokens.minTouchTarget,
              ),
              hintText: widget.hint,
              hintStyle: const TextStyle(color: GpagoTokens.muted),
              hintMaxLines: 2,
              helperText: widget.ayuda,
              helperMaxLines: 4,
              errorText: widget.error,
              errorMaxLines: 4,
              suffixIcon: widget.sufijo,
            ),
          ),
        ),
      ],
    );
  }
}

/// Contraseña con control para mostrar u ocultar. No altera el texto.
class GpagoPasswordField extends StatefulWidget {
  const GpagoPasswordField({
    super.key,
    required this.etiqueta,
    required this.valor,
    required this.focusNode,
    required this.onChanged,
    this.onBlur,
    this.error,
    this.ayuda,
    this.hint,
    this.enabled = true,
    this.textInputAction = TextInputAction.next,
    this.onSubmitted,
  });

  final String etiqueta;
  final String valor;
  final FocusNode focusNode;
  final ValueChanged<String> onChanged;
  final VoidCallback? onBlur;
  final String? error;
  final String? ayuda;
  final String? hint;
  final bool enabled;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onSubmitted;

  @override
  State<GpagoPasswordField> createState() => _GpagoPasswordFieldState();
}

class _GpagoPasswordFieldState extends State<GpagoPasswordField> {
  bool _oculta = true;

  @override
  Widget build(BuildContext context) {
    return GpagoFormTextField(
      etiqueta: widget.etiqueta,
      valor: widget.valor,
      focusNode: widget.focusNode,
      onChanged: widget.onChanged,
      onBlur: widget.onBlur,
      error: widget.error,
      ayuda: widget.ayuda,
      hint: widget.hint,
      enabled: widget.enabled,
      obscureText: _oculta,
      textInputAction: widget.textInputAction,
      onSubmitted: widget.onSubmitted,
      autofillHints: const [AutofillHints.newPassword],
      keyboardType: TextInputType.visiblePassword,
      inputFormatters: const [GpagoFiltros.password],
      sufijo: IconButton(
        constraints: const BoxConstraints(
          minWidth: GpagoTokens.minTouchTarget,
          minHeight: GpagoTokens.minTouchTarget,
        ),
        tooltip: _oculta
            ? 'Mostrar ${widget.etiqueta.toLowerCase()}'
            : 'Ocultar ${widget.etiqueta.toLowerCase()}',
        onPressed: () => setState(() => _oculta = !_oculta),
        icon: Icon(
          _oculta ? Icons.visibility_rounded : Icons.visibility_off_rounded,
        ),
      ),
    );
  }
}

/// Lista desplegable para elegir un valor de un catálogo. Admite estados de
/// carga y de error con reintento. La etiqueta vive fuera de la caja de
/// entrada para evitar superposiciones con el hint o la opción seleccionada.
class GpagoDropdownField<T> extends StatelessWidget {
  const GpagoDropdownField({
    super.key,
    required this.etiqueta,
    required this.valor,
    required this.opciones,
    required this.etiquetaDe,
    required this.focusNode,
    required this.onChanged,
    this.error,
    this.ayuda,
    this.hint,
    this.opcional = false,
    this.cargando = false,
    this.errorDeCarga,
    this.onReintentar,
    this.enabled = true,
  });

  final String etiqueta;
  final T? valor;
  final List<T> opciones;
  final String Function(T) etiquetaDe;
  final FocusNode focusNode;
  final ValueChanged<T?> onChanged;
  final String? error;
  final String? ayuda;
  final String? hint;
  final bool opcional;
  final bool cargando;

  /// Mensaje si el catálogo no se pudo cargar (muestra "Reintentar").
  final String? errorDeCarga;
  final VoidCallback? onReintentar;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final habilitado = enabled && !cargando && opciones.isNotEmpty;
    final seleccionValida = valor != null && opciones.contains(valor);
    final valorActual = seleccionValida ? valor : null;

    final String hintTexto;
    if (cargando) {
      hintTexto = 'Cargando opciones…';
    } else if (errorDeCarga != null) {
      hintTexto = 'No se pudieron cargar las opciones';
    } else if (opciones.isEmpty) {
      hintTexto = hint ?? 'Sin opciones disponibles';
    } else {
      hintTexto = hint ?? 'Selecciona una opción';
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        _CampoEtiqueta(etiqueta: etiqueta, opcional: opcional),
        Semantics(
          label: etiqueta,
          child: DropdownButtonFormField<T>(
            key: ValueKey<T?>(valorActual),
            initialValue: valorActual,
            focusNode: focusNode,
            isExpanded: true,
            itemHeight: null,
            hint: Text(
              hintTexto,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: GpagoTokens.muted),
            ),
            selectedItemBuilder: (context) => [
              for (final o in opciones)
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Text(
                    etiquetaDe(o),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: GpagoTokens.bodyStyle,
                  ),
                ),
            ],
            items: [
              for (final o in opciones)
                DropdownMenuItem<T>(
                  value: o,
                  child: Text(
                    etiquetaDe(o),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: habilitado ? onChanged : null,
            decoration: InputDecoration(
              constraints: const BoxConstraints(
                minHeight: GpagoTokens.minTouchTarget,
              ),
              helperText: cargando ? 'Cargando opciones…' : ayuda,
              helperMaxLines: 4,
              errorText: error ?? errorDeCarga,
              errorMaxLines: 4,
              enabled: habilitado,
            ),
          ),
        ),
        if (errorDeCarga != null && onReintentar != null)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              onPressed: onReintentar,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('Reintentar carga'),
            ),
          ),
      ],
    );
  }
}
