-- Conservar lo mostrado al comprar, incluso si el catálogo cambia después.
ALTER TABLE pago_operaciones ADD COLUMN legend_producto TEXT;
UPDATE pago_operaciones SET legend_producto=(SELECT gp.legend FROM gestopago_productos gp WHERE gp.id_producto=pago_operaciones.id_producto);

-- Una tarea por pago confirmado. Nunca reenvía ni modifica el pago financiero.
CREATE TABLE pago_correos_ticket (
    pago_id UUID PRIMARY KEY REFERENCES pago_operaciones(id),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    siguiente_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    bloqueado_hasta TIMESTAMP,
    entregado_en TIMESTAMP,
    intentos INTEGER NOT NULL DEFAULT 0
);
