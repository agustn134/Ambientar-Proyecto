# Registro de Ejecución · Unidad II (GestoPago Web y Android)

Registro local de artefactos no sensibles, decisiones técnicas, verificaciones y pendientes por paso.

## Checklist de tareas (Unidad II)

- [x] **Paso 1 — Preparar proyecto y sistema Stitch** (`feat/unidad2-ecosistema-gestopago`)
- [ ] **M1 — Identidad compartida** (`feat/auth-2fa-sesion-unica`)
- [ ] **M2 — Catálogo** (`feat/catalogo-productos`)
- [ ] **M3 — Compra** (`feat/flujo-compra`)
- [ ] **M4 — Historial** (`feat/historial-exitosas`)
- [ ] **M5 — Seguridad, sistema visual y Web/PWA** (`feat/ui-stitch-flutter`)

---

## Paso 1 · Preparar proyecto y sistema Stitch

- **Rama**: `feat/unidad2-ecosistema-gestopago`
- **Estado**: Completado
- **Fecha**: 2026-11-21

### IDs no sensibles en Stitch

| Artefacto | Identificador / Recurso | Detalle verificado |
|---|---|---|
| Proyecto (`create_project`) | `13257116909146166559` (`projects/13257116909146166559`) | `title: "gpago_app"`, `projectType: "PROJECT_DESIGN"`, `visibility: "PRIVATE"`, `origin: "MCP"` |
| Documento `DESIGN.md` (`upload_design_md`) | `6068490995783785941` (`projects/13257116909146166559/screens/6068490995783785941`) | `screenType: "DOCUMENT"`, instancia `390x884` (`MOBILE`), archivo `projects/13257116909146166559/files/6068490995783784784` |
| Sistema de diseño (`create_design_system_from_design_md`) | `eddf451ce6d448f6b71732cacd8cb8c3` (`assets/eddf451ce6d448f6b71732cacd8cb8c3`) | `displayName: "GPago"`, `version: "1"`, `colorMode: "LIGHT"`, `deviceType: "MOBILE"`, `colorVariant: "FIDELITY"` |

### Saldo y control de créditos Stitch

- **Referencia inicial**: `0/400` créditos consumidos (indicado en `docs/GRAVITY_TASKS.md`).
- **Operaciones ejecutadas**: `list_projects`, `create_project`, `upload_design_md`, `create_design_system_from_design_md`, `get_project`, `list_screens`, `list_design_systems`.
- **Pantallas generadas**: `0` (`generate_screen_from_text` y `generate_variants` no fueron invocados; todos los créditos de generación quedan reservados para M1–M5).
- **Observación de herramienta**: el servidor MCP de Stitch no expone un endpoint de consulta numérica de saldo/cuota de créditos; confirmar visualmente en la UI de Stitch antes de generar pantallas en M1/M2.

### Validación de tokens y cuatro estados (`gpago_app/DESIGN.md` → `assets/eddf451ce6d448f6b71732cacd8cb8c3`)

Validado en la respuesta de `stitch:list_design_systems` (`namedColors`, `theme.typography`, `manifestJson`):

| Categoría | Token en Stitch | Valor verificado | Uso |
|---|---|---|---|
| Base | `canvas` | `#F4F7FB` | Fondo |
| Base | `surface` | `#FFFFFF` | Tarjetas y diálogo |
| Base | `primary` | `#17449E` | CTA y enlaces con texto blanco |
| Base | `primary-pressed` | `#103378` | CTA presionado |
| Base | `ink` | `#14233B` | Texto principal |
| Base | `muted` | `#45566E` | Texto secundario |
| Base | `outline` | `#62738C` | Límites funcionales y foco visible |
| Estado 1 (Exitosa / `CAPTURED`) | `success-ink` / `success-bg` | `#166534` / `#DCFCE7` | Capturada; icono check |
| Estado 2 (Rechazada / `FAILED`) | `rejected-ink` / `rejected-bg` | `#991B1B` / `#FEE2E2` | Rechazada; icono prohibición |
| Estado 3 (Pendiente / `RESERVED`, `PROCESSING`, `UNKNOWN`) | `pending-ink` / `pending-bg` | `#854D0E` / `#FEF3C7` | Pendiente; icono reloj |
| Estado 4 (Error de comunicación / Timeout-Red) | `network-ink` / `network-bg` | `#5B21B6` / `#EDE9FE` | Error de comunicación; icono red desconectada |

Tipografía y métricas verificadas en el sistema:
- `headline-lg` (28px/36px, 600, Roboto), `headline-md` (20px/28px, 600, Roboto), `body-md` (16px/24px, 400, Roboto), `help` (14px/20px, 400, Roboto), `amount` (32px/40px, 700, Roboto), `folio` (14px/20px, 400, JetBrains Mono).
- Espaciado base 4 (`space-xs` 0.25rem a `space-2xl` 2rem, `gutter`/`margin` 1rem) y radios (`DEFAULT` 0.5rem, `md` 0.75rem, `lg` 1rem).

### Decisiones técnicas

1. **Creación e inspección previa**: `list_projects` mostró únicamente 2 proyectos existentes (`Aura Café App` y `Aroma del Bajío App`); al no existir `gpago_app`, se creó con `create_project` y se vinculó con `gpago_app/DESIGN.md` codificado en UTF-8 Base64 sin datos sensibles.
2. **Reserva estricta de créditos**: no se generaron pantallas ni variantes en este paso, dejando solo el artefacto documental `DESIGN.md` (`screenType: DOCUMENT`) y el sistema de diseño `GPago`.
3. **Protección de secretos e higiene Git**: se incorpora el cambio en `.gitignore` raíz (`.env`, `.env.*`, `!.env.example`). Se verificó con `git status --ignored -s` que `gpago_app/.env`, `.dart_tool/`, `build/`, `.gradle/` y artefactos de IDE quedan ignorados.
4. **Incorporación de `gpago_app`**: el prototipo base de Flutter (`gpago_app/`) permanece sin seguimiento en esta rama para ser incorporado explícitamente en el inicio de M1 (`feat/auth-2fa-sesion-unica`) conforme a `docs/GRAVITY_TASKS.md`.

### Pruebas y comprobaciones realizadas

- Lectura íntegra y conversión Base64 UTF-8 de `gpago_app/DESIGN.md`.
- Ejecución exitosa en Stitch de `create_project`, `upload_design_md` y `create_design_system_from_design_md` (`deviceType: MOBILE`).
- Verificación post-creación mediante `get_project`, `list_screens` y `list_design_systems`, confirmando tokens de color, tipografía, espaciado y los 4 estados de operación.
- Verificación mediante `git status --ignored -s` y `git diff .gitignore` de ausencia de secretos rastreados y exclusión de `.env` / compilados.
- Sin cambios ni envíos a `main` ni a `origin`.

### Pendientes para los siguientes pasos

- **M1 (`feat/auth-2fa-sesion-unica`)**: incorporar base Flutter `gpago_app/` excluyendo `.env` y compilados; diseñar e implementar en Spring OTP por correo, bloqueo transaccional y sesión única Web/Android con revocación efectiva de JWT e inventario de cuentas propias; integrar login/OTP/conflicto/cierre en `gpago_app/lib/`.
- **M2 (`feat/catalogo-productos`)**: listado, agrupación por `idCatTipoServicio`, detalle y disponibilidad con `GET /api/gestopago/productos` sin invocar endpoints de sincronización con cuota.
- **M3 (`feat/flujo-compra`)**: revisar e integrar motor financiero desde `revision/revision-respuestas-gestopago` (`ffafd58`), validar Flyway en base descartable e implementar compra idempotente con los 4 estados.
- **M4 (`feat/historial-exitosas`)**: endpoint paginado filtrado en servidor por propietario y estado `CAPTURED`, actualización de `docs/API_CONTRACTS.md` y vistas en `gpago_app/lib/`.
- **M5 y Web/PWA (`feat/ui-stitch-flutter`)**: endurecimiento transversal, CORS explícito, almacenamiento seguro de JWT, accesibilidad y creación de `frontend_web/` responsive/PWA sin gastar créditos extra de Stitch.
