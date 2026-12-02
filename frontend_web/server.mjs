import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 5173);
// En contenedores/hosting HOST=0.0.0.0; en desarrollo solo loopback.
const host = process.env.HOST || '127.0.0.1';
// Entorno de este despliegue: 'simulacion' (predeterminado para demostraciones, p. ej. al
// profesor) o 'principal' solo si se fija GPAGO_ENTORNO=principal explícitamente. Es
// configuración del servidor; el navegador solo recibe el valor ya resuelto dentro de index.html.
// Los avisos visibles de "entorno de simulación" están ocultos en la interfaz (views.mjs /
// views-auth.mjs), pero el backend que se usa sigue siendo el de simulación: no se envían
// pagos reales a GestoPago ni se toca el saldo real.
const entornoDespliegue = process.env.GPAGO_ENTORNO === 'principal' ? 'principal' : 'simulacion';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Método no permitido');
    return;
  }
  let relPath;
  try {
    relPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Solicitud inválida');
    return;
  }
  // Fallback SPA: rutas de la app sin extensión (/servicios, /historial/abc) sirven index.html
  // para que el refresco de página y los enlaces directos funcionen. Archivos inexistentes → 404.
  if (relPath === '/' || (!path.extname(relPath) && !relPath.startsWith('/tests'))) relPath = '/index.html';

  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(__dirname, normalized);
  if (!fullPath.startsWith(__dirname) || fullPath.includes(`${path.sep}tests${path.sep}`)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    const ext = path.extname(fullPath);
    const isSw = fullPath.endsWith('sw.js');
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      // Siempre revalidar: evita servir versiones antiguas del shell tras un despliegue.
      'Cache-Control': ext === '.png' ? 'public, max-age=86400' : 'no-cache',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://gestopago.portalventas.net; connect-src 'self' https://ambientar-proyecto.onrender.com https://gpago-simulacion.onrender.com http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    };
    if (isSw) {
      headers['Service-Worker-Allowed'] = '/';
    }
    let body = content;
    if (path.basename(fullPath) === 'index.html') {
      body = Buffer.from(content.toString('utf-8').replace(
        /<meta name="gpago-entorno" content="[^"]*"\s*\/>/,
        `<meta name="gpago-entorno" content="${entornoDespliegue}" />`,
      ));
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(port, host, () => {
    console.log(`GPago Web PWA disponible en http://${host}:${port}`);
  });
}

export { server };
