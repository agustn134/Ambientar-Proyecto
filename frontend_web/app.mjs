// Punto de entrada de GPago Web PWA.
// - `GpagoWebController`: estado y reglas (sin DOM), reutilizado por las pruebas.
// - `mountGpagoWebApp`: vistas, rutas y registro del Service Worker.
export { GpagoWebController } from './controller.mjs';
export { mountGpagoWebApp } from './views.mjs';

import { mountGpagoWebApp } from './views.mjs';

if (typeof document !== 'undefined' && document.getElementById('gpago-app')) {
  mountGpagoWebApp(document, window);
}
