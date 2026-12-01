BEGIN;

ALTER TABLE inscripciones
ADD COLUMN IF NOT EXISTS fecha_vencimiento TIMESTAMPTZ;

ALTER TABLE pagos
DROP CONSTRAINT IF EXISTS pagos_inscripcion_id_key;

CREATE INDEX IF NOT EXISTS idx_pagos_inscripcion
ON pagos (inscripcion_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_membresia_activa
ON inscripciones (usuario_id)
WHERE estado = 'aprobada';

COMMIT;
