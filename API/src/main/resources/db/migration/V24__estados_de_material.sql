-- Estados del material: disponible, roto o descatalogado. «Prestado» no se guarda: sale de los
-- préstamos en curso. Los estados de conservación anteriores se agrupan en los nuevos.
ALTER TABLE articulos MODIFY estado VARCHAR(15) NOT NULL DEFAULT 'disponible';
ALTER TABLE materiales MODIFY estado VARCHAR(15) NOT NULL DEFAULT 'disponible';
UPDATE articulos SET estado = CASE estado WHEN 'dañado' THEN 'roto' WHEN 'baja' THEN 'descatalogado' ELSE 'disponible' END;
UPDATE materiales SET estado = CASE estado WHEN 'dañado' THEN 'roto' WHEN 'baja' THEN 'descatalogado' ELSE 'disponible' END;
