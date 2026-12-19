-- Notas de una temporada: cosas a tener en cuenta para las próximas.
CREATE TABLE temporada_notas (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 temporada_id BIGINT NOT NULL,
 texto TEXT NOT NULL,
 registrado_por VARCHAR(80),
 registrado_en DATETIME(6) NOT NULL,
 editado_en DATETIME(6) NULL,
 -- Las notas son de su temporada: si se borra la temporada, se borran con ella.
 CONSTRAINT fk_nota_temporada FOREIGN KEY(temporada_id) REFERENCES temporadas(id) ON DELETE CASCADE,
 INDEX ix_nota_temporada(temporada_id, registrado_en)
);
