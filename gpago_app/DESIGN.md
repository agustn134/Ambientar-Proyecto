# GPago Design System

## Brand and intent

GPago es una experiencia fintech mexicana de pagos de servicios. La referencia visual de Tiendanube inspira los paneles blancos, botones de píldora y azul intenso. Usar identidad, composición e iconografía propias. Idioma es-MX. Modo claro. Todas las pantallas deben usar el mismo sistema.

## Color tokens

| Token | Value | Usage |
|---|---|---|
| Canvas | #F6F8FC | Fondo |
| Surface | #FFFFFF | Tarjetas y diálogo |
| Primary | #005BE2 | CTA y enlaces con texto blanco (azul GPago) |
| Primary pressed | #0047B3 | CTA presionado |
| Primary deep | #003582 | Final del degradado del panel de saldo y banner de perfil |
| Primary soft | #EAF2FF | Fondos de iconos y categoría seleccionada |
| Accent | #9CC4FF | Solo decorativo sobre azul profundo (punto de la marca) |
| Ink | #14213D | Texto principal |
| Muted | #526078 | Texto secundario |
| Outline | #77849A | Límites funcionales y foco visible |
| Hairline | #DEE5F0 | Bordes finos de tarjetas |
| Success ink / bg | #166534 / #DCFCE7 | Capturada; icono check |
| Rejected ink / bg | #991B1B / #FEE2E2 | Rechazada; icono prohibición |
| Pending ink / bg | #854D0E / #FEF3C7 | Pendiente; icono reloj |
| Network ink / bg | #5B21B6 / #EDE9FE | Error de comunicación; icono red desconectada |

Acompañar siempre icono y color con título legible. Validar contraste WCAG AA y foco visible en controles y estados. Mostrar distintivo, descripción y acción contextual.

## Typography and layout

Roboto en Android y pila system-ui en Web. Título 28/36 semibold; subtítulo 20/28 semibold; cuerpo 16/24; ayuda 14/20. Montos 32/40, negrita, cifras tabulares y formato MXN es-MX. Folio 14/20 monospace, seleccionable, con acción Copiar. No truncar montos ni folios.

Cuadrícula de 4 columnas en móvil, 8 en tableta y 12 en escritorio; gutters de 16dp/px mínimo. Espacio base 4; usar 8, 12, 16, 24 y 32. Padding exterior y de tarjetas ≥16dp/px. Ancho web de contenido hasta 1200px, centrado; formularios hasta 480px. CTA y superficies táctiles ≥48dp/px. Radios 12 en controles, 24 en tarjetas. Alinear bordes y alturas de controles de un mismo grupo.

Android usa SafeArea, scroll y navegación adaptativa; Web cambia columnas a 600 y 1024px y admite teclado. Mantener CTA accesible sin tapar contenido con teclado o áreas seguras. Evitar tamaños verticales fijos para textos; permitir salto de línea, aumento de fuente y reflujo a 320px. Sin desbordamientos horizontales ni elementos superpuestos.

## Components and patterns

- Base: AppBar, botones primary/secondary/text, campos con etiqueta, texto de ayuda, error a nivel campo y foco, tarjetas, estados vacíos, carga y mensajes accesibles.
- Identidad: correo, contraseña, OTP, conflicto de sesión, expiración. Permitir pegar OTP, explicar caducidad y solicitar acción explícita antes de cerrar una sesión.
- Catálogo: categorías, tarjetas con nombre/importe/estado, detalle y CTA. Icono genérico si falta imagen; no generar imágenes de productos inexistentes.
- Compra: resumen de datos, confirmación explícita, acción única durante envío, estados de operación y comprobante. Pendiente y comunicación incierta muestran consulta/recuperación; solo capturada presenta comprobante de éxito.
- Historial: lista paginada de capturadas, fecha, producto, monto y folio disponible. Estados de carga, vacío y error.
- PWA: navegación adaptable con landmarks, navegación por teclado y notificaciones accesibles; offline explica conectividad y bloquea acciones financieras.

## Do and don't

Usar tokens en Material ThemeData y variables CSS. Usar componentes nativos y semántica accesible. Las plantillas visuales pueden etiquetar campos por su función; los clientes deben poblarlos con el backend y mostrar vacío si faltan. No fijar datos comerciales, precios, saldos ni resultados como contenido de producción.

## Movimiento y navegación (app móvil)

- Rutas: entrada con fundido y desplazamiento corto (`GpagoPageTransitionsBuilder`). Entradas escalonadas con `GpagoFadeSlide`. Todo se omite si el sistema pide reducir animaciones.
- Barra inferior: Inicio, Servicios, Historial, Perfil. El botón atrás del sistema regresa a Inicio antes de salir.
- Toda pantalla tiene salida visible: flecha de volver a Inicio en las pestañas; cerrar y volver/cancelar, además de "Ir a Inicio", en el flujo de pago (bloqueados mientras se envía el pago); volver a inicio de sesión en OTP; cancelar en conflicto de sesión; cerrar en las hojas de detalle.

## Catálogo compacto y visuales de servicio

- Servicios muestra primero el buscador, una fila horizontal de categorías (chips con conteo) y la lista de productos; no hay cuadrícula de categorías.
- Los nombres de categoría salen del mapeo documentado en `lib/models/catalog_categories.dart` (fuente: colección Postman PuntoRed, tabla `idCatTipoServicio`). Un id fuera de la tabla se muestra como "Otros servicios"; nunca "Categoría #N".
- "Activo en catálogo" indica solo `activo` del catálogo. Que el producto se pueda comprar lo confirma el servidor en `/pagos/validar`.
- El listado de productos no entrega imágenes. `GpagoServiceVisual` consulta el GET oficial de logos de GestoPago por `idServicio` (procedencia en `docs/LOGOS_PROCEDENCIA.md`); ante un error conserva el icono de categoría o iniciales.
