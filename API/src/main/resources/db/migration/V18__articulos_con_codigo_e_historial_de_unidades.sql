-- Un artículo se lleva por código (cada unidad con su código: TA1, TA2…) o por cantidad (Escudo, Medalla…).
-- Los que ya tienen unidades registradas pasan a llevarse por código.
ALTER TABLE articulos ADD COLUMN con_codigo BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE articulos SET con_codigo = TRUE WHERE id IN (SELECT articulo_id FROM materiales);

-- Histórico de cada unidad con código: su alta y cada cambio (estado, ubicación, talla…).
CREATE TABLE material_historial (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 material_id BIGINT NOT NULL,
 tipo VARCHAR(10) NOT NULL,
 detalle TEXT,
 registrado_por VARCHAR(80),
 registrado_en DATETIME(6) NOT NULL,
 CONSTRAINT fk_historial_material FOREIGN KEY(material_id) REFERENCES materiales(id) ON DELETE CASCADE,
 INDEX ix_historial_material(material_id, registrado_en)
);
