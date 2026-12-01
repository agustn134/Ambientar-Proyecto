# Portada con video y movimiento

Se adapta la referencia de Tiendanube con identidad y textos GPago. El video se
expande al desplazar la portada en escritorio. En móvil se presenta directamente
como fondo, sin recorrido fijado ni bloqueo del scroll. Conserva CTA y las
secciones que ya existían; no modifica autenticación ni pagos.

## Procedencia

Clip: Woman texting with a generic cell phone, Mixkit, 51122.
https://mixkit.co/free-stock-video/woman-texting-with-a-generic-cell-phone-51122/

La ficha declara Mixkit Stock Video Free License para uso comercial o personal.
Se descargó la versión 720p de la URL publicada en esa ficha:
https://assets.mixkit.co/videos/51122/51122-720.mp4

Se sirve desde assets/gpago-landing.mp4 (4.2 MB), sin solicitudes de usuario a
Mixkit, tokens de API ni dependencia de su CDN en ejecución. La imagen de
respaldo es la fotografía original ya incluida en GPago.

Esto NO consume una API externa en ejecución. Se eligió la alternativa solicitada
de mejorar la portada: Pexels requiere clave y su página pública indica que la
emisión de nuevas claves está pausada. No se añadió ninguna clave al navegador.
No se reutilizó el video, marca ni código de Tiendanube.

## Accesibilidad y carga

Video sin audio (muted), loop, playsinline, decorativo y con botón de pausa.
Movimiento reducido, ahorro de datos o conexión 2G conservan la imagen sin
descargar el MP4; un botón permite activarlo por decisión expresa. El scroll
animado sigue desactivado con movimiento reducido. Se pausa con pestaña oculta
o portada fuera de vista, y se eliminan recursos/listeners al cambiar de ruta.
Si falla el recurso o autoplay, el contenido y acceso siguen disponibles.

El MP4 no forma parte del precache PWA. El nuevo módulo sí se incluye en el
shell; caché 2026.12.01-2. Node incorpora MIME video/mp4; reiniciar server.mjs
si estaba ejecutándose antes de esta actualización. Render Static Site sirve
directamente el MP4.

Cambios locales, sin commit, push ni despliegue. Se conservaron las modificaciones
previas de Antigravity y las carpetas de herramientas sin seguimiento.

## Ajuste solicitado: video activo por defecto

La portada ahora muestra el video desde el primer momento, sin sonido y con
control para pausarlo. Se retiró el recorte de expansión que dejaba visible una
franja azul: el video y su póster cubren todo el contenedor desde el borde superior.
La preferencia de movimiento reducido desactiva el desplazamiento y zoom decorativos,
pero ya no impide reproducir el video por defecto, según la petición del propietario.
Esto reemplaza la política anterior de activación manual descrita arriba. Si el
navegador rechaza autoplay, el botón permite iniciar la reproducción manualmente.
