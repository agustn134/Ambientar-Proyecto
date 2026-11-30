-- Referencia enmascarada para constancias del historial. Se calcula al reservar; nunca se guarda la referencia completa en claro.
-- Operaciones previas a esta migración quedan en NULL (la constancia no muestra referencia).
ALTER TABLE pago_operaciones ADD COLUMN referencia_enmascarada VARCHAR(40);
