# Registro de cliente (Crear cuenta) — app Flutter

Estado: **implementado en local; sin verificar con `flutter analyze` ni `flutter test`** (el SDK no estaba disponible en el entorno donde se escribió). Ver "Verificación".

## Contrato usado (leído del código del backend)

- `POST /clientes` (público, `SecurityConfig`), `consumes/produces: application/json`. Éxito: **HTTP 201** con la envoltura `{timestamp,status,codigo,mensaje,path,datos,errores}` (`RespuestaExitosaAdvice`); `datos` = `RegistroClienteResponse` (`clienteId`, `estatus`, `cuenta`, `usuario`).
- Catálogos públicos: `GET /catalogos/sexos|nacionalidades|paises|estados-civiles` → `[{id, descripcion}]`; `POST /catalogos/codigos-postales/consultar` con `{"codigoPostal":"NNNNN"}` → asentamientos `{id, codigoPostal, colonia, tipo, municipioId, municipio, estadoId, estado}`. El cliente acepta tanto lista directa como envoltura con `datos`.
- Errores: `{codigo, mensaje, errores:[{campo, mensaje}]}`. `400 VALIDACION`, `400 JSON_INVALIDO`, `409 DATO_DUPLICADO` (curp, rfc, correoElectronico), 5xx.

### Campos (de `RegistroClienteRequest`)

| Campo JSON | Regla del servidor | Obligatorio |
|---|---|---|
| `nombre` | 3–38, solo letras (`\p{L}`) y espacios | sí |
| `segundoNombre` | 3–38, letras y espacios | no (se omite si vacío) |
| `apellidoPaterno` / `apellidoMaterno` | 2–50, letras y espacios | sí |
| `fechaNacimiento` | `YYYY-MM-DD` real, pasada, **≥ 18 años** (`ValidacionDatosCliente`) | sí |
| `curp` | regex oficial del backend + fecha AAMMDD real; el servidor la pasa a mayúsculas | sí |
| `rfc` | `[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}` + fecha real; mayúsculas | sí |
| `sexoId`, `nacionalidadId`, `estadoCivilId` | entero JSON habilitado en catálogo | sí |
| `correoElectronico` | `@Email`, ≤ 100; el servidor lo pasa a minúsculas | sí |
| `telefonoMovil` | exactamente 10 dígitos | sí |
| `telefonoAlternativo` | 10 dígitos | no (se omite si vacío) |
| `domicilio.calle` ≤100, `numeroExterior` ≤20 | texto | sí |
| `domicilio.numeroInterior` ≤20 | texto | no (se omite si vacío) |
| `domicilio.asentamientoId`, `codigoPostal` (5 dígitos), `paisId` | el asentamiento debe corresponder al CP | sí |
| `informacionLaboral.ocupacion`, `empresa` ≤100 | texto | sí |
| `informacionLaboral.ingresoMensual` | número JSON > 0, ≤13 enteros y 2 decimales | sí |
| `password` | `PasswordValidator`: ≥8 caracteres, ≤72 bytes UTF-8, sin espacios/control, mayúscula, minúscula, dígito 0-9 y un carácter especial; **no se recorta** | sí |

La confirmación de contraseña existe solo en el cliente y no se serializa.

## Implementación

- `lib/models/registro_models.dart`: `RegistroCampo` (ruta API y paso de cada campo), DTO tipados con serialización explícita, `OpcionCatalogoDto`, `AsentamientoDto`, `CatalogoRegistro`.
- `lib/validation/registro_validators.dart`: `RegistroValidators` y `RegistroNormalizador` (misma normalización que `TextoEstricto`: recorta y reduce espacios; CURP/RFC en mayúsculas; correo en minúsculas; la contraseña nunca se normaliza). Reutiliza `GpagoValidators.correo` y el límite de bytes.
- `lib/controllers/registro_controller.dart`: pasos, errores por campo, catálogos, código postal con secuencia (descarta respuestas atrasadas y limpia el asentamiento al cambiar el CP), envío de una sola solicitud en vuelo.
- `lib/services/gpago_api_client.dart`: `registrarCliente`, `consultarOpcionesCatalogo`, `consultarAsentamientos`; acepta listas sin envoltura en respuestas 2xx.
- `lib/models/gpago_error_info.dart`: `clasificarErrorRegistro` y `clasificarErrorConsultaPublica`; ninguna marca `cierraSesion` (un 401/403 en el registro público no expulsa ninguna sesión).
- `lib/widgets/gpago_form_fields.dart`: `GpagoFormTextField`, `GpagoPasswordField`, `GpagoDropdownField` (compartidos).
- `lib/screens/registro_screens.dart` y botón "¿No tienes cuenta? Crear cuenta" en `LoginScreen`. Al registrar con éxito se vuelve al login con un aviso, el correo prellenado y el flujo OTP existente (no se inicia sesión sola).

## Comportamiento relevante

- **Timeout / corte de red / 502-504**: "No pudimos confirmar el resultado". No se reenvía automáticamente; los datos siguen en pantalla y se ofrece ir a iniciar sesión.
- **Doble envío**: una sola solicitud en vuelo (bandera en el controlador + botón deshabilitado).
- **Sin consultas de existencia**: no hay verificación previa de correo/CURP/RFC; el servidor decide en el `POST`.
- **Privacidad**: el formulario vive solo en memoria y se descarta al salir; las contraseñas se vacían tras el éxito; el registro de llamadas guarda solo método, plantilla de ruta, estado y duración.

## Límites y dependencias

- La validación `@Email` del servidor (Hibernate) es más estricta que la expresión del cliente; el servidor manda.
- Las clases de caracteres de la contraseña usan propiedades Unicode (`\p{Lu}`, `\p{Ll}`, `\p{L}\p{Nd}`), equivalentes a las de Java para los casos comunes; no se probaron todos los alfabetos.
- El registro **no es idempotente** en el backend. Si una solicitud con timeout sí llegó a crear la cuenta y la persona la reenvía, recibirá `409 DATO_DUPLICADO`. Una llave de idempotencia o una consulta de estado serían extensión del contrato (no existen hoy).
- No se encontró en el código un límite de solicitudes específico de `POST /clientes`; si el servidor responde 429 se muestra el mensaje general de espera.
- Las respuestas reales de catálogos (con o sin envoltura) no se observaron en un servidor en ejecución: se leyó el controlador y el advice; el cliente tolera ambas formas.

## Verificación

No ejecutado en este entorno: `flutter analyze` y `flutter test`. Comandos:

```
cd "Z:\DOCUMENTOS\PROYECTO HASANI\prueba\gpago_app"
flutter pub get
flutter analyze
flutter test test/registro_test.dart
flutter test
```

`test/registro_test.dart` usa un transporte controlado (no crea usuarios en producción) y cubre: validadores (acentos, edad, 29 de febrero, CURP/RFC, teléfonos, 72 bytes UTF-8, coincidencia de contraseñas), serialización (omisión de opcionales, sin confirmación, importe decimal), éxito 201, errores de campo del servidor, 409/401/403/429/503, respuesta ilegible, timeout sin repetición, doble envío, conservación de datos entre pasos, cambio de código postal con respuestas fuera de orden, y las pantallas (errores y foco, salir con cambios, reflujo a 320 px con texto 160 %, mostrar/ocultar contraseñas, regreso al login tras el alta).
