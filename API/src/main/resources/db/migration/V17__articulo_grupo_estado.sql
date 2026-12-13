-- Cada artículo del inventario tiene su grupo de edad (p. ej. «Hábito infantil» y «Hábito adulto»
-- son artículos distintos) y su estado de conservación.
ALTER TABLE articulos ADD COLUMN grupo_edad VARCHAR(10) NULL;
ALTER TABLE articulos ADD COLUMN estado VARCHAR(10) NOT NULL DEFAULT 'bueno';
