# Cierre local de administración de GPago — 30 de noviembre de 2026

Rama: `feat/unidad2-ecosistema-gestopago`. Base conservada: `5c5026f`.
Se continuó el trabajo sin terminar de Claude y se conservaron los cambios previos.
No se crearon commits ni se ejecutaron push, PR, merge, despliegues o cambios en Neon/Render.

## Implementación

- Gestión en web y Flutter: alta con el registro existente, clientes/cuentas/usuarios
  paginados, edición del expediente, activación, historial ajeno, roles y seis permisos,
  recuperación de contraseña y reversión de abonos ficticios.
- Permisos independientes de consulta, edición, historial ajeno, fondeo, recuperación
  y gestión de roles. Se comprueban en el servidor, no solo en los botones.
- Se serializan cambios de autorización e inactivaciones; dos gestores no pueden
  degradarse simultáneamente y dejar el sistema sin un gestor activo. No se permite
  modificar los propios roles o permisos. CLIENTE no puede tener permisos administrativos.
- Las ediciones requieren la versión leída. También se invalida al cambiar solo el
  domicilio. Se rechazan los campos financieros y de autorización prohibidos, incluidos
  saldo y marca ficticia. El servicio actualiza una lista explícita de propiedades;
  las propiedades desconocidas no se aplican a las entidades.
- Correo de acceso, CURP y RFC permanecen de solo lectura. Un cambio de correo requiere
  una futura transición verificada; la edición normal lo rechaza con 422.
- Recuperación con secreto aleatorio, hash en BD, caducidad, límites y uso único
  transaccional. Se envía al correo del titular; no se devuelve al ejecutivo ni en URLs.
  El envío de correo ocurre fuera de la transacción que persiste el secreto.
- Cambiar contraseña, rol, permisos o estado invalida JWT y sesiones persistidas.
- Reversión con bloqueo de cuenta, idempotencia y débito compensatorio único. Conserva
  abono original, reservas y marca ficticia. Registra auditoría en la misma transacción.
- Persisten las pruebas y controles de doble abono y de bloqueo de dinero ficticio
  antes del HTTP real. `saldoDemostracion` es una salida de solo lectura y se explica
  en Inicio en ambos clientes.
- Las respuestas administrativas tardías de la web no repueblan expedientes después
  de cerrar sesión. Los errores y vistas no exponen hashes, contraseñas ni tokens.

## Comprobaciones

| Comprobación | Resultado |
|---|---|
| Gradle con Java 21 | 248 pruebas descubiertas: 179 aprobadas y 69 omitidas por condiciones de entorno |
| `flutter analyze` | Sin incidencias |
| Suite completa Flutter | 104 pruebas aprobadas |
| Flutter: registro y gestión tras los últimos ajustes | 53 pruebas aprobadas |
| Node: `frontend_web/tests/*.test.mjs` | 36 pruebas aprobadas |
| `git diff --check` | Sin errores de espacios |

Los reportes locales están en `outputs/gestion-cierre-backend.log`,
`outputs/gestion-flutter-analyze.log`, `outputs/gestion-flutter-tests.log`,
`outputs/gestion-flutter-dirigidas.log` y `outputs/gestion-node.log`. `outputs/` está
ignorado por Git; no deben publicarse logs sin revisarlos. El estado final se guarda
en `outputs/gestion-git-status.txt`.

Entre los casos ejecutados están la autorización HTTP, revocación de tokens emitidos,
autopromoción rechazada, degradaciones concurrentes, uso único concurrente del secreto,
caducidad, hash sin secreto en BD, reversión concurrente, saldo reservado intacto,
rechazo de asignación masiva, versión obsoleta, rollback, XSS como texto e importes
sin exponentes, cadenas o redondeo silencioso.

## Alcance y pasos de publicación

Las integraciones ejecutadas aquí usan H2 en modo PostgreSQL y proveedores controlados.
Las 69 omitidas incluyen pruebas PostgreSQL y verificaciones externas opcionales;
no se presentan como aprobadas. Docker está instalado pero su motor local no estaba
disponible. No se ejecutó ninguna transacción de GestoPago ni se acreditó una comunicación
financiera real. Tampoco se hizo una prueba manual de los nuevos paneles en el teléfono
ni se generó un APK nuevo. Esto no es una certificación de seguridad o un pentest.

Antes de publicar, revisar el diff y las migraciones V16/V17; si alguna ya fue aplicada
en otro entorno, preparar una migración nueva en lugar de modificar su checksum.
Después podrán hacerse los commits, PR a develop/main y despliegues de backend/web.
El backend aplicará Flyway en la base configurada. La aplicación móvil requiere una
compilación e instalación actualizadas para incorporar sus pantallas nuevas.

La asignación controlada del primer gestor y el procedimiento de demostración están
en `GESTION_CLIENTES_USUARIOS.md` y `FONDEO_DEMOSTRACION.md`; no se ejecutaron en la base
desplegada. No es necesario habilitar pagos externos para revisar estas pantallas.
