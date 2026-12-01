-- Igual que pago_correos_ticket (V18), pero para el flujo simulado y ligado a simulacion_pagos.
-- Nunca reenvía ni modifica el pago simulado; solo encola el envío del ticket por correo.
CREATE TABLE simulacion_correos_ticket (
    pago_id UUID PRIMARY KEY REFERENCES simulacion_pagos(id),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    siguiente_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    bloqueado_hasta TIMESTAMP,
    entregado_en TIMESTAMP,
    intentos INTEGER NOT NULL DEFAULT 0
);
