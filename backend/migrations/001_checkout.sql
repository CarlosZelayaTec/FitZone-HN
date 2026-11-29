BEGIN;
ALTER TABLE inscripciones ADD COLUMN orden_pago uuid UNIQUE, ADD COLUMN checkout_url text;
ALTER TABLE pagos ADD COLUMN inscripcion_id bigint UNIQUE REFERENCES inscripciones(id),
  ADD COLUMN transaccion_pasarela text UNIQUE;
ALTER TABLE pagos DROP CONSTRAINT pagos_codigo_autorizacion_key;
CREATE UNIQUE INDEX uq_pagos_autorizacion_legada ON pagos (codigo_autorizacion)
  WHERE transaccion_pasarela IS NULL;
COMMIT;
