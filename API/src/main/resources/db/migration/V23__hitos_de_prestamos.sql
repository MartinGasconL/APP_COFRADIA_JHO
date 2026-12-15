-- El material se presta para una temporada, y cada préstamo pasa por cuatro hitos: se entrega el material,
-- se paga la fianza, se devuelve el material y se devuelve la fianza.
ALTER TABLE prestamos ADD COLUMN temporada_id BIGINT NULL;
ALTER TABLE prestamos ADD CONSTRAINT fk_prestamo_temporada FOREIGN KEY(temporada_id) REFERENCES temporadas(id);

CREATE TABLE prestamo_hitos (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 prestamo_id BIGINT NOT NULL,
 tipo VARCHAR(20) NOT NULL,
 -- NULL solo en los anteriores a esta migración, de los que no se guardaba la fecha (fianzas).
 fecha DATE NULL,
 texto TEXT,
 importe DECIMAL(10,2) NULL,
 registrado_por VARCHAR(80),
 registrado_en DATETIME(6) NOT NULL,
 CONSTRAINT fk_hito_prestamo FOREIGN KEY(prestamo_id) REFERENCES prestamos(id) ON DELETE CASCADE,
 CONSTRAINT ck_hito_tipo CHECK (tipo IN ('ENTREGA','FIANZA_PAGADA','DEVOLUCION','FIANZA_DEVUELTA')),
 INDEX ix_hito_prestamo(prestamo_id, id)
);
-- Qué piezas se entregaron o devolvieron en cada hito (puede hacerse en varias veces).
CREATE TABLE prestamo_hito_piezas (
 hito_id BIGINT NOT NULL,
 material_id BIGINT NOT NULL,
 PRIMARY KEY(hito_id, material_id),
 CONSTRAINT fk_hito_pieza_hito FOREIGN KEY(hito_id) REFERENCES prestamo_hitos(id) ON DELETE CASCADE,
 CONSTRAINT fk_hito_pieza_material FOREIGN KEY(material_id) REFERENCES materiales(id)
);

-- Fotos del estado del material en cada hito: reutilizan los adjuntos de administración.
ALTER TABLE admin_adjuntos ADD COLUMN hito_id BIGINT NULL;
ALTER TABLE admin_adjuntos ADD CONSTRAINT fk_adjunto_hito FOREIGN KEY(hito_id) REFERENCES prestamo_hitos(id);
ALTER TABLE admin_adjuntos DROP CHECK ck_adjunto_owner;
ALTER TABLE admin_adjuntos ADD CONSTRAINT ck_adjunto_owner
 CHECK ((socio_id IS NOT NULL) + (prestamo_id IS NOT NULL) + (articulo_id IS NOT NULL) + (apunte_id IS NOT NULL)
        + (hito_id IS NOT NULL) = 1);

-- Préstamos que ya existían. Temporada: la que incluye la entrega o, si ninguna, la última empezada hasta ese día.
UPDATE prestamos p SET p.temporada_id = (
  SELECT t.id FROM temporadas t WHERE t.fecha_inicio <= p.fecha_prestamo
  ORDER BY (p.fecha_prestamo <= t.fecha_fin) DESC, t.fecha_inicio DESC LIMIT 1)
WHERE p.fecha_prestamo IS NOT NULL;

INSERT INTO prestamo_hitos(prestamo_id, tipo, fecha, registrado_en)
SELECT DISTINCT prestamo_id, 'ENTREGA', fecha_prestamo, CURRENT_TIMESTAMP(6) FROM prestamo_lineas WHERE fecha_prestamo IS NOT NULL;
INSERT INTO prestamo_hito_piezas(hito_id, material_id)
SELECT h.id, l.material_id FROM prestamo_hitos h JOIN prestamo_lineas l ON l.prestamo_id = h.prestamo_id AND l.fecha_prestamo = h.fecha
WHERE h.tipo = 'ENTREGA';
INSERT INTO prestamo_hitos(prestamo_id, tipo, importe, registrado_en)
SELECT id, 'FIANZA_PAGADA', NULLIF(fianza_importe, 0), CURRENT_TIMESTAMP(6) FROM prestamos WHERE fianza_pagada;
INSERT INTO prestamo_hitos(prestamo_id, tipo, fecha, registrado_en)
SELECT DISTINCT prestamo_id, 'DEVOLUCION', fecha_devolucion, CURRENT_TIMESTAMP(6) FROM prestamo_lineas WHERE fecha_devolucion IS NOT NULL;
INSERT INTO prestamo_hito_piezas(hito_id, material_id)
SELECT h.id, l.material_id FROM prestamo_hitos h JOIN prestamo_lineas l ON l.prestamo_id = h.prestamo_id AND l.fecha_devolucion = h.fecha
WHERE h.tipo = 'DEVOLUCION';
INSERT INTO prestamo_hitos(prestamo_id, tipo, importe, registrado_en)
SELECT id, 'FIANZA_DEVUELTA', NULLIF(fianza_importe, 0), CURRENT_TIMESTAMP(6) FROM prestamos WHERE fianza_devuelta AND fianza_pagada;
