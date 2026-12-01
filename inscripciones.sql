
BEGIN;

-- Identificadores para relacionar las sedes
-- y los planes del frontend con PostgreSQL.
ALTER TABLE sedes
ADD COLUMN IF NOT EXISTS codigo VARCHAR(40);

ALTER TABLE planes
ADD COLUMN IF NOT EXISTS codigo VARCHAR(40);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sedes_codigo
ON sedes (codigo);

CREATE UNIQUE INDEX IF NOT EXISTS uq_planes_codigo
ON planes (codigo);

-- Registrar las sedes disponibles
INSERT INTO sedes (codigo, nombre, ubicacion)
VALUES
('choluteca', 'FITZONE-HN Choluteca', 'Choluteca'),
('tegucigalpa', 'FITZONE-HN Tegucigalpa', 'Tegucigalpa'),
('san-pedro-sula', 'FITZONE-HN San Pedro Sula', 'San Pedro Sula')
ON CONFLICT (codigo) DO NOTHING;

-- Registrar los planes disponibles
INSERT INTO planes (codigo, nombre, precio)
VALUES
('fit', 'PLAN FIT', 599.00),
('negro', 'PLAN NEGRO', 799.00)
ON CONFLICT (codigo) DO NOTHING;

-- Tabla de solicitudes de inscripción
CREATE TABLE IF NOT EXISTS inscripciones (
    id BIGSERIAL PRIMARY KEY,

    usuario_id INTEGER NOT NULL
        REFERENCES usuarios(id),

    sede_id INTEGER NOT NULL
        REFERENCES sedes(id),

    plan_id INTEGER NOT NULL
        REFERENCES planes(id),

    precio_mensual NUMERIC(10,2) NOT NULL,

    estado VARCHAR(20) NOT NULL
        DEFAULT 'pendiente'
        CHECK (estado IN (
            'pendiente',
            'aprobada',
            'rechazada',
            'cancelada'
        )),

    fecha_solicitud TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

-- Evitar dos solicitudes pendientes idénticas
CREATE UNIQUE INDEX IF NOT EXISTS
uq_inscripcion_pendiente
ON inscripciones (usuario_id, sede_id, plan_id)
WHERE estado = 'pendiente';

COMMIT;
