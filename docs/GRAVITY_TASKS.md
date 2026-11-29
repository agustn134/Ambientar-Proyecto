# Cola de Antigravity · Unidad II

Copia cada bloque como una tarea separada en orden. Los módulos se apoyan en los contratos ya integrados de los pasos anteriores. Integra las ramas locales tras verificar cada etapa. A fecha de preparación, 0/400 créditos consumidos es la referencia indicada por el usuario; confirma el saldo real al ejecutar.

## Prompt 1 · Preparar proyecto y sistema Stitch

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Usa el proyecto gpago_app. Si no existe, ejecuta create_project con ese nombre. Lee el archivo gpago_app/DESIGN.md completo, ejecuta upload_design_md para el proyecto y create_design_system_from_design_md con el documento cargado. Reutiliza artefactos ya existentes con versión equivalente; valida que los tokens y cuatro estados estén presentes. Registra los IDs no sensibles del proyecto, documento y sistema para los pasos siguientes en el registro de ejecución. En caso de fallo, inspecciona el resultado antes de cualquier nueva operación. No generes pantallas en este paso.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 2 · M1 · Autenticación, OTP y sesión única

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Trabaja en feat/auth-2fa-sesion-unica. Incorpora gpago_app asegurando que .env y compilados queden excluidos. Implementa el contrato faltante en Spring primero y documenta métodos, DTO, HTTP y errores. Diseña un desafío OTP de servidor de vida corta y uso único con entrega por correo, límites de intentos y reenvíos, y JWT solo tras completar los factores. Garantiza un único registro activo por usuario de forma transaccional; detecta conflicto Web/Android después de verificar identidad, muestra aviso y exige acción explícita del usuario final para cerrar la anterior. Revoca efectivamente cada JWT anterior y prueba inicios simultáneos. Implementa en gpago_app/lib/ login, OTP, conflicto, cierre y restauración segura; consume perfil y protege rutas. Usa GEMINI_3_FLASH para una pantalla secundaria representativa si hace falta y lee con get_screen. Traduce a widgets nativos. Verifica rechazo de OTP vencido/reutilizado y sesión revocada.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 3 · M2 · Catálogo real

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Trabaja en feat/catalogo-productos. Implementa en gpago_app/lib/ listado, categorías, detalle y disponibilidad con GET /api/gestopago/productos y el DTO real. Usa GEMINI_3_1_PRO para la pantalla principal de Catálogo; usa GEMINI_3_FLASH solo si se requiere una pantalla secundaria. Lee con get_screen y construye widgets nativos. No invoques sincronización ni proveedor directo. Amplía contrato únicamente con metadatos respaldados por fuente autorizada. Presenta icono genérico o vacío si falta contenido. Prueba catálogo vacío, indisponible y error de red.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 4 · M3 · Compra y comprobante

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Trabaja en feat/flujo-compra. Revisa e integra localmente el motor financiero de la referencia indicada en el plan y valida Flyway en DB descartable. Asegura que la selección de cuenta consuma IDs financieros propios entregados por servidor. Implementa en gpago_app/lib/ detalle, prevalidación, revisión de importe y confirmación expresa, creación idempotente y consulta del UUID. Conserva clave y cuerpo en incertidumbre; nunca reenvíes automáticamente una operación financiera. Usa GEMINI_3_1_PRO solo para Compra/Comprobante y GEMINI_3_FLASH para secundarias indispensables. Lee con get_screen y programa widgets nativos para capturada, rechazada, pendiente y comunicación incierta; muestra comprobante de éxito solo con CAPTURED. Revisa folio/fecha contra DTO real. Prueba doble toque, conflicto, timeout, UNKNOWN y estados finales mediante el entorno local autorizado.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 5 · M4 · Historial de compras exitosas

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Trabaja en feat/historial-exitosas. Publica primero el contrato Spring paginado con filtro por propietario y CAPTURED en servidor y detalle trazable con fecha, producto, importe y referencia disponible. Actualiza API_CONTRACTS.md con DTO real y prueba acceso cruzado. En gpago_app/lib/ implementa listado con paginación y detalle, carga, vacío y error. Usa GEMINI_3_FLASH para la pantalla secundaria si necesita diseño nuevo y léela con get_screen. Programa widgets nativos. Comprueba que nunca aparecen FAILED, RESERVED, PROCESSING ni UNKNOWN y que no se fabrican folios.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 6 · M5 · Seguridad y accesibilidad

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Trabaja en feat/ui-stitch-flutter. Revisa gpago_app/lib/ y el backend. Centraliza HTTPS y cabeceras, valida respuestas, maneja 401/403 y expiración/revocación, limpia almacenamiento y navegación protegida al cerrar, protege JWT con almacenamiento seguro del sistema y redacta logs. Verifica CORS con orígenes explícitos para Web y no expongas secretos en configuración cliente. Si necesitas diseño de pantalla secundaria de sesión expirada usa GEMINI_3_FLASH y lee con get_screen. Usa widgets nativos y revisa accesibilidad, teclado, escalado y tamaños táctiles. Ejecuta flutter analyze/test y las pruebas del backend que correspondan.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~

## Prompt 7 · Web responsive y PWA

~~~text
Ejecuta este paso de corrido. NO te detengas a hacer preguntas, NO esperes confirmación ni aceptes sugerencias interactivas. Toma la mejor decisión técnica y visual con la evidencia local. Lee docs/PLAN_GIT_Y_ARQUITECTURA.md, docs/API_CONTRACTS.md y gpago_app/DESIGN.md. Usa solo datos de APIs REST reales del backend de clientes. No simules respuestas en producción, no dupliques reglas de negocio, no registres ni subas secretos. Trabaja con Git local, sin push ni cambios a main. Si falta un prerrequisito, resuelve lo comprobable, deshabilita las acciones dependientes y deja evidencia del bloqueo. No inventes contratos ni declares éxito sin pruebas. No actives cobros reales sin un entorno autorizado sin cargo.

En Stitch, revisa saldo/restante y reserva créditos para los pasos siguientes. Usa la menor cantidad de pantallas nuevas y reutiliza las existentes. Prohibido generate_variants. Ante timeout, jamás reintentes generate_screen_from_text: recupera la pantalla con get_screen usando el identificador obtenido o localízala primero en el proyecto. Si no puedes recuperarla o no hay crédito, implementa con DESIGN.md sin otra generación. No envíes credenciales, datos personales ni respuestas reales a Stitch.

Continúa con feat/ui-stitch-flutter desde las dependencias integradas. Usa proyecto web existente si hay uno o crea frontend_web/. Replica tokens, patrones y jerarquía de DESIGN.md con identidad propia y componentes Web accesibles. Cero créditos extra: no llames a herramientas de generación Stitch; reutiliza DESIGN.md y artefactos disponibles localmente. Implementa M1–M5 contra los mismos DTO/servicios, respetando sesión única cruzada, cuotas, idempotencia, cuatro estados e historial CAPTURED. Mantén credenciales fuera del bundle, evita persistir JWT en localStorage y comprueba la estrategia de sesión con el backend. Añade manifest.json asociado, iconos propios 192/512, start_url, scope y display standalone. Implementa instalación y fallback offline por HTTPS; cachea solo el shell y recursos públicos versionados, nunca auth, datos personales ni pagos. Comprueba navegación por teclado, reflujo y tamaños móvil/tableta/escritorio, instalación, expiración y flujo cruzado con Android.

Verifica los criterios de este paso y registra decisiones, pruebas y pendientes. Haz commits locales pequeños y descriptivos de los cambios verificados; excluye secretos y archivos generados innecesarios.
~~~
