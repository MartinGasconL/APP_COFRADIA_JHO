-- Fotografías de los artículos del inventario (compartidas por todas sus unidades).
-- Reutilizan los adjuntos de administración: cada adjunto pertenece a un socio, un préstamo o un artículo.
ALTER TABLE admin_adjuntos ADD COLUMN articulo_id BIGINT NULL;
ALTER TABLE admin_adjuntos ADD CONSTRAINT fk_adjunto_articulo FOREIGN KEY(articulo_id) REFERENCES articulos(id);
ALTER TABLE admin_adjuntos DROP CHECK ck_adjunto_owner;
ALTER TABLE admin_adjuntos ADD CONSTRAINT ck_adjunto_owner
 CHECK ((socio_id IS NOT NULL) + (prestamo_id IS NOT NULL) + (articulo_id IS NOT NULL) = 1);
