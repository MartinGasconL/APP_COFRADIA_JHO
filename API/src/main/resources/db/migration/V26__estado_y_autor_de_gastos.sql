-- Gastos: quién lo hizo (un socio o un nombre escrito) y en qué estado está.
--   ADELANTADO      alguien lo pagó de su bolsillo y hay que devolvérselo
--   PAGADO          saldado
--   PENDIENTE_PAGO  hay que ir a pagarlo
--   PENDIENTE_CARGO el comercio lo cobrará de la cuenta cuando le convenga
-- Los apuntes que ya existen quedan como pagados. Los abonos siempre están pagados.
ALTER TABLE apuntes
  ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'PAGADO',
  ADD COLUMN hecho_por_socio_id BIGINT NULL,
  ADD COLUMN hecho_por VARCHAR(150) NULL,
  ADD CONSTRAINT fk_apunte_hecho_por FOREIGN KEY(hecho_por_socio_id) REFERENCES socios(numero_socio),
  ADD CONSTRAINT ck_apunte_estado CHECK (estado IN ('ADELANTADO','PAGADO','PENDIENTE_PAGO','PENDIENTE_CARGO')),
  ADD CONSTRAINT ck_apunte_hecho_por CHECK (hecho_por_socio_id IS NULL OR hecho_por IS NULL);
