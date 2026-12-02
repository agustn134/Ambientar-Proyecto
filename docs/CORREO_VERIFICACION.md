# Correo de verificación

El envío predeterminado genera el HTML del código en el backend y usa Mailjet
como transporte SMTP. GPAGO_MAIL_RENDER_LOCAL=true (predeterminado) evita
entregar expresiones como {{var:codigoOtp}} al proveedor. El código se conserva
como texto para no perder ceros iniciales y no se registra en logs.

El correo incluye HTML y texto alternativo con el mismo código. En modo local
no se manda X-MJ-TemplateID: así Mailjet no sustituye el HTML ya resuelto por una
plantilla externa. X-GPago-Message-Version: otp-inline-v1 permite reconocer el
envío actualizado en el mensaje original sin incluir datos sensibles.

La plantilla transaccional Mailjet 8583682 se conserva publicada como alternativa.
Para delegar otra vez el renderizado a Mailjet, configurar GPAGO_MAIL_RENDER_LOCAL=false
y GPAGO_MAIL_TEMPLATE_ID=8583682. Ese modo manda X-MJ-TemplateLanguage=true y las
variables codigoOtp, minutos, ttlSeconds y plataforma. No usar un código fijo ni
un valor predeterminado en la plantilla para ocultar errores de sustitución.

El diseño usado por el modo predeterminado está en OtpCorreoService.htmlOtp;
los cambios del editor externo no modifican ese HTML automáticamente.
