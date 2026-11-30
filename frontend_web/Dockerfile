# GPago Web (PWA). Sirve solo el shell estático; no contiene secretos.
# Construir desde frontend_web/:  docker build -t gpago-web .
FROM node:22-alpine
WORKDIR /app
# Copia explícita: sin tests/ ni archivos de desarrollo.
COPY index.html offline.html manifest.json sw.js server.mjs styles.css ./
COPY *.mjs ./
COPY icons/icon-192.png icons/icon-512.png ./icons/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
