BEGIN;

CREATE TABLE IF NOT EXISTS sesiones_revocadas (
    token_hash CHAR(64) PRIMARY KEY,
    fecha_expiracion TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sesiones_expiracion
ON sesiones_revocadas (fecha_expiracion);

COMMIT;
