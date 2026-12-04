-- Empresa opcional en registro e información laboral: permite NULL y conserva filas históricas.
ALTER TABLE clientes ALTER COLUMN empresa DROP NOT NULL;

ALTER TABLE clientes DROP CONSTRAINT IF EXISTS ck_cliente_datos;
ALTER TABLE clientes ADD CONSTRAINT ck_cliente_datos CHECK (
    length(btrim(nombre)) BETWEEN 3 AND 38
    AND length(btrim(apellido_paterno)) BETWEEN 2 AND 50
    AND length(btrim(apellido_materno)) BETWEEN 2 AND 50
    AND length(btrim(ocupacion)) > 0
    AND (empresa IS NULL OR length(btrim(empresa)) > 0)
    AND ingreso_mensual > 0
    AND estatus IN ('ACTIVO','INACTIVO')
) NOT VALID;
