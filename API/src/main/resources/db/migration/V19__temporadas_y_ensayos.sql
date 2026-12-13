-- Temporadas: año, fechas, días de ensayo y canciones a ensayar.
CREATE TABLE temporadas (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 anio INT NOT NULL UNIQUE,
 fecha_inicio DATE NOT NULL,
 fecha_fin DATE NOT NULL,
 CONSTRAINT ck_temporada_fechas CHECK (fecha_inicio <= fecha_fin)
);
CREATE TABLE temporada_dias (
 temporada_id BIGINT NOT NULL,
 fecha DATE NOT NULL,
 PRIMARY KEY (temporada_id, fecha),
 CONSTRAINT fk_dia_temporada FOREIGN KEY (temporada_id) REFERENCES temporadas(id) ON DELETE CASCADE
);
CREATE TABLE temporada_canciones (
 temporada_id BIGINT NOT NULL,
 song_id BIGINT NOT NULL,
 PRIMARY KEY (temporada_id, song_id),
 CONSTRAINT fk_tcancion_temporada FOREIGN KEY (temporada_id) REFERENCES temporadas(id) ON DELETE CASCADE,
 CONSTRAINT fk_tcancion_song FOREIGN KEY (song_id) REFERENCES songs(id)
);
-- Marcas de las matrices de ensayos: una fila = asistió / se ensayó.
CREATE TABLE ensayo_asistencias (
 temporada_id BIGINT NOT NULL,
 fecha DATE NOT NULL,
 socio_id BIGINT NOT NULL,
 PRIMARY KEY (temporada_id, fecha, socio_id),
 CONSTRAINT fk_asistencia_dia FOREIGN KEY (temporada_id, fecha) REFERENCES temporada_dias(temporada_id, fecha) ON DELETE CASCADE,
 CONSTRAINT fk_asistencia_socio FOREIGN KEY (socio_id) REFERENCES socios(numero_socio)
);
CREATE TABLE ensayo_canciones (
 temporada_id BIGINT NOT NULL,
 fecha DATE NOT NULL,
 song_id BIGINT NOT NULL,
 PRIMARY KEY (temporada_id, fecha, song_id),
 CONSTRAINT fk_ensayo_dia FOREIGN KEY (temporada_id, fecha) REFERENCES temporada_dias(temporada_id, fecha) ON DELETE CASCADE,
 CONSTRAINT fk_ensayo_cancion FOREIGN KEY (temporada_id, song_id) REFERENCES temporada_canciones(temporada_id, song_id) ON DELETE CASCADE
);
