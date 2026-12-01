-- Permisos administrativos ampliados: el rol EJECUTIVO por si solo ya no basta para
-- editar clientes, consultar el historial de un cliente ajeno, iniciar restablecimientos
-- de contrasena ajenos ni administrar roles/permisos. Cada capacidad se concede por
-- separado y se revalida en cada peticion (igual que permiso_fondeo_demo, V16), nunca
-- por un endpoint publico ni por el solo valor del token.
ALTER TABLE usuarios ADD COLUMN permiso_edicion_clientes BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN permiso_historial_ajeno BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN permiso_consulta_clientes BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN permiso_restablecimiento BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN permiso_gestion_roles BOOLEAN NOT NULL DEFAULT FALSE;

-- Concurrencia optimista para ediciones de cliente: evita que dos ejecutivos
-- sobrescriban en silencio los cambios del otro. El cliente debe enviar la version
-- que leyo; si no coincide, la actualizacion se rechaza con 409.
ALTER TABLE clientes ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- Serializa cambios de autorización e inactivaciones que podrían retirar al último gestor.
CREATE TABLE gestion_control (id INTEGER PRIMARY KEY CHECK (id = 1));
INSERT INTO gestion_control(id) VALUES (1);

-- Restablecimiento de contrasena iniciado por un ejecutivo autorizado y completado por
-- el propio titular en un canal verificado (correo). Solo se almacena el hash del
-- token, nunca el valor en claro; un solo uso, con expiracion, con limite de intentos.
-- El ejecutivo nunca llega a conocer la contrasena nueva.
CREATE TABLE restablecimientos_password (
    id BIGSERIAL PRIMARY KEY,
    usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
    token_hash VARCHAR(64) NOT NULL,
    solicitado_por_usuario_id BIGINT REFERENCES usuarios(id),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_en TIMESTAMP NOT NULL,
    usado_en TIMESTAMP,
    intentos INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX ux_restablecimiento_token_hash ON restablecimientos_password (token_hash);
CREATE INDEX ix_restablecimiento_usuario ON restablecimientos_password (usuario_id, creado_en DESC);

-- Auditoria de operaciones administrativas sensibles (edicion de clientes, consulta de
-- historial ajeno, restablecimiento de contrasena, asignacion de roles/permisos).
-- Nunca almacena secretos, tokens ni datos personales adicionales: solo identificadores
-- y el resultado de la accion, para poder explicar quien hizo que y cuando.
CREATE TABLE auditoria_eventos (
    id BIGSERIAL PRIMARY KEY,
    actor_usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
    accion VARCHAR(60) NOT NULL,
    objetivo_tipo VARCHAR(30) NOT NULL,
    objetivo_id BIGINT,
    resultado VARCHAR(20) NOT NULL,
    folio UUID,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_auditoria_actor ON auditoria_eventos (actor_usuario_id, creado_en DESC);
CREATE INDEX ix_auditoria_objetivo ON auditoria_eventos (objetivo_tipo, objetivo_id, creado_en DESC);

-- Reversion (cargo compensatorio) de un abono de demostracion: nunca se sobreescribe
-- cuentas.saldo con un valor fijo ni se borra el abono original; se registra un
-- movimiento compensatorio ligado al folio del abono. Un abono solo puede revertirse
-- una vez (abono_folio es UNIQUE). saldo_demostracion en cuentas nunca se limpia aqui:
-- la cuenta sigue marcada como fondeada con dinero ficticio aunque se revierta el abono.
CREATE TABLE pago_abonos_demo_reversiones (
    folio UUID PRIMARY KEY,
    abono_folio UUID NOT NULL UNIQUE REFERENCES pago_abonos_demo(folio),
    cuenta_id BIGINT NOT NULL REFERENCES cuentas(id),
    ejecutivo_usuario_id BIGINT NOT NULL REFERENCES usuarios(id),
    monto NUMERIC(12,2) NOT NULL,
    motivo VARCHAR(140) NOT NULL,
    idempotencia VARCHAR(100) NOT NULL,
    huella VARCHAR(64) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_reversion_demo_monto_positivo CHECK (monto > 0)
);
CREATE UNIQUE INDEX ux_reversion_demo_ejecutivo_idempotencia ON pago_abonos_demo_reversiones (ejecutivo_usuario_id, idempotencia);
