-- Las partes admiten segundos con decimales, como ya hacían sus fragmentos por pista.
ALTER TABLE song_sections
  MODIFY start_seconds DOUBLE NOT NULL,
  MODIFY end_seconds DOUBLE NOT NULL;

-- Quién toca cada fragmento: el jefe de tambores, el de bombos o los dos.
ALTER TABLE song_section_tracks
  ADD COLUMN jefe_tambores BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN jefe_bombos BOOLEAN NOT NULL DEFAULT FALSE;
