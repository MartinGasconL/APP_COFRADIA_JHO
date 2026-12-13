CREATE TABLE catalogo_opciones (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 categoria VARCHAR(30) NOT NULL,
 nombre VARCHAR(100) NOT NULL,
 permite_desfase BOOLEAN NOT NULL DEFAULT FALSE,
 CONSTRAINT uk_catalogo_nombre UNIQUE(categoria,nombre)
);
ALTER TABLE socios MODIFY tipo_socio VARCHAR(100);
INSERT INTO catalogo_opciones(categoria,nombre,permite_desfase) VALUES
 ('tipos-socio','vela',FALSE),('tipos-socio','toque',FALSE),
 ('instrumentos','Bombo',TRUE),('instrumentos','Tambor',FALSE),
 ('instrumentos','Corneta',FALSE),('instrumentos','Timbal',FALSE);
INSERT INTO catalogo_opciones(categoria,nombre,permite_desfase)
 SELECT DISTINCT 'tipos-socio',TRIM(s.tipo_socio),FALSE FROM socios s
 WHERE s.tipo_socio IS NOT NULL AND TRIM(s.tipo_socio)<>''
 AND NOT EXISTS (SELECT 1 FROM catalogo_opciones c WHERE c.categoria='tipos-socio' AND c.nombre=TRIM(s.tipo_socio));
INSERT INTO catalogo_opciones(categoria,nombre,permite_desfase)
 SELECT DISTINCT 'instrumentos',TRIM(a.instrumento),FALSE FROM socio_asignaciones a
 WHERE TRIM(a.instrumento)<>''
 AND NOT EXISTS (SELECT 1 FROM catalogo_opciones c WHERE c.categoria='instrumentos' AND c.nombre=TRIM(a.instrumento));
INSERT INTO catalogo_opciones(categoria,nombre,permite_desfase)
 SELECT DISTINCT 'ubicaciones',TRIM(ubicacion),FALSE FROM materiales
 WHERE ubicacion IS NOT NULL AND TRIM(ubicacion)<>'';
UPDATE socios SET tipo_socio=NULLIF(TRIM(tipo_socio),'');
UPDATE socio_asignaciones SET instrumento=TRIM(instrumento);
UPDATE materiales SET ubicacion=NULLIF(TRIM(ubicacion),'');
