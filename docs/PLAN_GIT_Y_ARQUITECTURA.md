# Unidad II · Integración de APIs en Front y APP

Milestone local: **Unidad II — GestoPago Web y Android**. Registrar las tareas de la tabla como checklist local. Cada rama sale de la integradora `feat/unidad2-ecosistema-gestopago` una vez integradas sus dependencias. Revisar cambios y pruebas antes de fusionar localmente. Usar commits Conventional Commits y mantener el trabajo fuera de main y del remoto.

| Tarea | Rama | Alcance y aceptación |
|---|---|---|
| M1 — Identidad compartida | `feat/auth-2fa-sesion-unica` | JWT, OTP por correo verificado por servidor, arbitraje atómico Web/Android, cierre explícito de sesión anterior y pruebas paralelas |
| M2 — Catálogo | `feat/catalogo-productos` | Listado real, agrupación, detalle y disponibilidad; ampliar DTO para descripción/imagen y etiquetas de categoría si hay fuente autorizada |
| M3 — Compra | `feat/flujo-compra` | Integrar motor financiero revisado, confirmación, idempotencia, conciliación y comprobante; verificar cuatro estados |
| M4 — Historial | `feat/historial-exitosas` | Contrato paginado de capturadas, detalle propio y pruebas de aislamiento |
| M5 — Seguridad y sistema visual | `feat/ui-stitch-flutter` | Tokens, expiración, rutas protegidas, CORS, accesibilidad y Web/PWA; endurecimiento transversal desde M1 |

## Inventario y dependencias

- Base local `develop` en `a21f958`: Spring Boot/Gradle, PostgreSQL/Flyway V1–V9, catálogo persistido y caché, usuarios/roles, clientes, cuentas, versión de JWT y control de acceso. Auth y catálogo existen; el motor financiero no está en esa base.
- Referencia local `revision/revision-respuestas-gestopago` en `ffafd58`: validación contractual, cuota de catálogo, caché cifrada del token, simulación y motor real con reservas, worker, estados y conciliación (V10–V13). Antes de implementar M3, comparar la historia local, revisar e integrar los cambios financieros y sus pruebas desde la referencia. Comprobar compatibilidad Flyway con una base descartable; no editar migraciones aplicadas ni alterar bases compartidas.
- Flutter en el árbol de trabajo: `gpago_app` tiene prototipo ejecutable, `lib/main.dart`, configuración de URL mediante dotenv y prueba inicial. Su código aún estaba sin seguimiento al preparar estos documentos. Antes de comenzar los módulos, incorporar la base de Flutter en un commit explícito excluyendo secretos y compilados. Si falta en otro checkout, recuperar la copia local o inicializar el cliente. El .env del cliente solo contiene URL pública.
- Web: no se encontró un frontend de producto versionado en la base; Swagger, recursos de informes y documentación son herramientas de soporte. Crear `frontend_web/` si no existe una app web en el checkout de implementación.
- Faltan OTP, sesión única con cierre efectivo, inventario de cuentas propias con ID financiero si el perfil actual no lo entrega, metadatos catálogo verificables, historial paginado y detalle de comprobante con evidencia del backend. No asumir que el perfil desplegado expone pagos.
- La app y la web llaman al mismo backend y comparten datos e identidad. Spring valida propiedad, importes, estados y concurrencia; PostgreSQL es autoridad. El backend llama al proveedor y conserva sus credenciales. Redis puede servir caché; nunca decide por sí solo el resultado financiero.
- Orden: base Flutter y diseño → M1 → M2 → M3 → M4 → M5 → Web. Las revisiones de seguridad son transversales. Para sesión única, bloquear por usuario durante verificación, revocación y emisión; vincular JWT a una sesión activa y verificarla por petición. El aviso de conflicto se muestra tras verificar factores; cerrar la sesión anterior exige confirmación del usuario final y prueba fresca de identidad.
- Criterio de entrega: pruebas locales de contratos, autorización cruzada, concurrencia e idempotencia en PostgreSQL, Flutter analyze/test, comprobación responsive/PWA, y trazabilidad de disponibilidad del proveedor. Las pruebas locales no acreditan envío externo. Ante ausencia de acceso autorizado sin cargo, conservar desactivados los pagos externos y reportar la verificación pendiente.
