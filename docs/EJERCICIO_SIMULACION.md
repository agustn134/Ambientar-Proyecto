# Ejercicio en la simulación aislada: fondear $200 ficticios y pagar $150

Entorno: <https://gpago-simulacion.onrender.com/swagger-ui.html> (servicio y base
Neon independientes; perfil `simulacion`, sección **Pagos ficticios**). No se
usa el backend principal, no se llama a `sendTx.do` y no se toca ningún saldo
de producción. Una captura de este Swagger **no** acredita una transacción externa.

Estado al preparar (2026-11-28): sin ejecutar. Requiere tu contraseña y tu OTP
vigente; el asistente no ingresa contraseñas. Al abrir el Swagger el servicio
respondió una página "Application loading" con HTTP 503 mientras arrancaba
(evidencia observada de arranque en frío); espera a que cargue Swagger.

## Pasos exactos

1. `POST /auth/login` → `{"correo":"<tu correo>","password":"<tu contraseña>","plataforma":"WEB"}`.
   Guarda el `desafioId` de la respuesta.
2. **Aquí se necesita tu OTP**: llega al correo y caduca. `POST /auth/otp/verificar`
   → `{"desafioId":"<desafioId>","codigoOtp":"<6 dígitos vigentes>","plataforma":"WEB"}`.
   Si responde 409 `CONFLICTO_SESION_ACTIVA`, decide tú si cerrar la sesión anterior.
3. En **Authorize** pega el `accessToken` (esquema Bearer). No lo compartas.
4. `GET /cuentas/me` → anota `cuentaId` (usa una cuenta propia ACTIVA).
5. `GET /api/simulacion/cuentas/{cuentaId}/saldo` → anota el saldo inicial.
6. `POST /api/simulacion/cuentas/{cuentaId}/fondear` → `{"monto":200.00}`.
7. `POST /api/simulacion/pagos` con cabecera `Idempotency-Key: prueba-0001` (cámbiala si ya la usaste) y el ejemplo **Con referencia**:
   `{"cuentaId":<cuentaId>,"pago":{"idServicio":9900,"idProducto":990001,"montoPago":150.00,"telefono":"5512345678","referencia":"SIM0000001"},"escenario":"EXITO"}`
   → esperado 202; anota el `id` (UUID).
8. `POST /api/simulacion/pagos/{id}/procesar` → esperado `estado: CAPTURED`.
9. `GET /api/simulacion/pagos/{id}` y `GET /api/simulacion/cuentas/{cuentaId}/saldo`.

## Criterio de acreditación (todo debe observarse)

- `estado = CAPTURED`
- `enviadoAProveedorReal = false`
- saldo: `disponible = 50.00` y `reservado = 0.00`

Si algo difiere (p. ej. el saldo inicial ya no era 0), se reporta tal cual; no se
acredita.
