import 'package:flutter/material.dart';

import '../validation/captura_filtros.dart';
import '../services/gpago_api_client.dart';
import '../validation/registro_validators.dart';

/// El secreto de recuperación vive en memoria, nunca en enlaces o registros.
class RestablecimientoScreen extends StatefulWidget {
  const RestablecimientoScreen({super.key, required this.api});
  final GpagoApiClient api;
  @override
  State<RestablecimientoScreen> createState() => _RestablecimientoScreenState();
}

class _RestablecimientoScreenState extends State<RestablecimientoScreen> {
  final solicitud = GlobalKey<FormState>(), completar = GlobalKey<FormState>();
  final correo = TextEditingController(), token = TextEditingController();
  final password = TextEditingController(),
      confirmacion = TextEditingController();
  bool busy = false;
  String? mensaje;
  @override
  void dispose() {
    for (final c in [correo, token, password, confirmacion]) {
      c.clear();
      c.dispose();
    }
    super.dispose();
  }

  Future<void> enviar(bool finaliza) async {
    if (busy || !(finaliza ? completar : solicitud).currentState!.validate()) {
      return;
    }
    setState(() {
      busy = true;
      mensaje = null;
    });
    try {
      if (finaliza) {
        await widget.api.completarRestablecimiento(
          token.text.trim(),
          password.text,
        );
        token.clear();
        password.clear();
        confirmacion.clear();
        mensaje = 'Contraseña actualizada. Vuelve a iniciar sesión.';
      } else {
        await widget.api.solicitarRestablecimiento(
          correo.text.trim().toLowerCase(),
        );
        mensaje = 'Si el correo corresponde a una cuenta activa, recibirá las instrucciones.';
      }
    } catch (_) {
      mensaje = 'No se pudo completar. Verifica el código, su vigencia y tu conexión.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Recuperar contraseña')),
    body: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (busy) const LinearProgressIndicator(),
          if (mensaje != null)
            Semantics(liveRegion: true, child: Text(mensaje!)),
          Form(
            key: solicitud,
            child: Column(
              children: [
                TextFormField(
                  controller: correo,
                  enabled: !busy,
                  inputFormatters: const [GpagoFiltros.correo],
                  maxLength: 100,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(
                    labelText: 'Correo registrado',
                  ),
                  validator: RegistroValidators.correo,
                ),
                OutlinedButton(
                  onPressed: busy ? null : () => enviar(false),
                  child: const Text('Enviar instrucciones'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          const Text(
            '¿Ya recibiste el correo? Pega el código de recuperación y elige una nueva contraseña.',
          ),
          Form(
            key: completar,
            child: Column(
              children: [
                TextFormField(
                  controller: token,
                  enabled: !busy,
                  inputFormatters: const [GpagoFiltros.codigoRecuperacion],
                  maxLength: 128,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(
                    labelText: 'Código de recuperación',
                  ),
                  validator: (v) =>
                      RegExp(r'^[A-Za-z0-9_-]{43,128}$')
                          .hasMatch(v?.trim() ?? '')
                      ? null
                      : 'Pega el código completo del correo.',
                ),
                TextFormField(
                  controller: password,
                  enabled: !busy,
                  inputFormatters: const [GpagoFiltros.password],
                  obscureText: true,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(
                    labelText: 'Nueva contraseña',
                  ),
                  validator: RegistroValidators.password,
                ),
                TextFormField(
                  controller: confirmacion,
                  enabled: !busy,
                  inputFormatters: const [GpagoFiltros.password],
                  obscureText: true,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(
                    labelText: 'Confirmar contraseña',
                  ),
                  validator: (v) => RegistroValidators.confirmacionPassword(
                    password.text,
                    v ?? '',
                  ),
                ),
                FilledButton(
                  onPressed: busy ? null : () => enviar(true),
                  child: const Text('Guardar contraseña'),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
