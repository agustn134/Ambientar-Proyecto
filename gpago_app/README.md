# GPago

La app carga la URL del backend desde `.env` al iniciar. Render está activo y las opciones locales están comentadas.

Si descargaste el proyecto por primera vez, copia `.env.example` como `.env`. Desde esta carpeta ejecuta `flutter pub get` y `flutter run`.

Para cambiar de servidor, edita `API_BASE_URL` y detén e inicia de nuevo la app. No basta con hacer hot reload.

El archivo solo contiene configuración pública. Las credenciales de PostgreSQL, JWT y GestoPago se administran en Render.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Learn Flutter](https://docs.flutter.dev/get-started/learn-flutter)
- [Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Flutter learning resources](https://docs.flutter.dev/reference/learning-resources)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
