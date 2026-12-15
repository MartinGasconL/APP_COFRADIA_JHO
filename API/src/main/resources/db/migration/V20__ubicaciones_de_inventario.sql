-- Artículos por cantidad: las existencias se reparten por ubicación. Cada movimiento dice a qué ubicación
-- entra o de cuál sale, y un TRASLADO mueve una cantidad de una a otra. NULL = sin ubicación.
ALTER TABLE inventario_movimientos ADD COLUMN ubicacion VARCHAR(255) NULL;
ALTER TABLE inventario_movimientos ADD COLUMN ubicacion_destino VARCHAR(255) NULL;

-- Unidades con código: están en una sola ubicación; se guarda por cuáles han pasado y desde cuándo.
CREATE TABLE ubicacion_historial (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 material_id BIGINT NOT NULL,
 ubicacion VARCHAR(255) NULL,
 desde DATETIME(6) NOT NULL,
 registrado_por VARCHAR(80),
 CONSTRAINT fk_ubicacion_material FOREIGN KEY(material_id) REFERENCES materiales(id) ON DELETE CASCADE,
 INDEX ix_ubicacion_material(material_id, desde)
);

-- Unidades que ya tienen ubicación: el rastro empieza en su alta (o ahora, si no consta).
INSERT INTO ubicacion_historial(material_id, ubicacion, desde, registrado_por)
SELECT m.id, m.ubicacion,
       COALESCE((SELECT MIN(h.registrado_en) FROM material_historial h WHERE h.material_id = m.id), CURRENT_TIMESTAMP(6)),
       (SELECT MIN(h.registrado_por) FROM material_historial h WHERE h.material_id = m.id AND h.tipo = 'ALTA')
FROM materiales m
WHERE m.ubicacion IS NOT NULL;
