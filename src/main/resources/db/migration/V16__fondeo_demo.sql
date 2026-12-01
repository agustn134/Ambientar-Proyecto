-- Permiso explícito para registrar abonos de demostración, administrado por el servidor
-- (nunca por el cliente ni por el valor del token por sí solo: el servicio revalida en cada
-- peticion). Deshabilitado por defecto; se concede con un UPDATE controlado (ver
-- docs/FONDEO_DEMOSTRACION.md), nunca desde un endpoint publico.
ALTER TABLE usuarios ADD COLUMN permiso_fondeo_demo BOOLEAN NOT NULL DEFAULT FALSE;

-- Marca persistente: deshabilitar el fondeo o cambiar perfiles no convierte el saldo ficticio
-- en fondos reales. El motor real rechaza cuentas marcadas antes de reservar y de enviar.
ALTER TABLE cuentas ADD COLUMN saldo_demostracion BOOLEAN NOT NULL DEFAULT FALSE;

-- Abonos administrativos de demostracion. Acreditan cuentas.saldo (el mismo saldo que
-- consulta y reserva el flujo de compra real/demo) y nunca simulacion_saldos. Son dinero
-- ficticio de aula: no representan depositos bancarios verificados ni fondean GestoPago.
CREATE TABLE pago_abonos_demo (
    folio UUID PRIMARY KEY,
    cuenta_id BIGINT NOT NULL REFERENCES cuentas(id),
    cliente_id BIGINT NOT NULL REFERENCES clientes(id),
    ejecutivo_usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
    monto NUMERIC(12,2) NOT NULL,
    motivo VARCHAR(140) NOT NULL,
    referencia VARCHAR(60),
    origen VARCHAR(20) NOT NULL DEFAULT 'DEMOSTRACION',
    idempotencia VARCHAR(100) NOT NULL,
    huella VARCHAR(64) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_abono_demo_monto_positivo CHECK (monto > 0),
    CONSTRAINT ck_abono_demo_origen CHECK (origen = 'DEMOSTRACION')
);

-- Idempotencia por ejecutivo: misma clave y mismo contenido devuelven el mismo abono;
-- misma clave con huella distinta es conflicto (regla aplicada en el servicio).
CREATE UNIQUE INDEX ux_abono_demo_ejecutivo_idempotencia ON pago_abonos_demo (ejecutivo_usuario_id, idempotencia);

-- Una referencia de deposito (cuando se captura) solo puede acreditarse una vez en todo
-- el sistema: evita que el mismo comprobante se registre dos veces por error o abuso.
-- PostgreSQL permite varios NULL en un índice UNIQUE; no se necesita índice parcial.
CREATE UNIQUE INDEX ux_abono_demo_referencia ON pago_abonos_demo (referencia);

CREATE INDEX ix_abono_demo_cliente ON pago_abonos_demo (cliente_id, creado_en DESC);
