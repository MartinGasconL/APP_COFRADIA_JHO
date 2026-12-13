CREATE TABLE socios (
 numero_socio BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 nombre VARCHAR(150) NOT NULL, apellidos VARCHAR(150), email VARCHAR(254), direccion VARCHAR(500),
 tipo_socio VARCHAR(10), estado VARCHAR(10) NOT NULL DEFAULT 'activo', fecha_alta DATE NOT NULL,
 notas TEXT, fecha_firma DATE, deleted BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE socio_asignaciones (
 socio_id BIGINT NOT NULL, temporada INT NOT NULL, instrumento VARCHAR(100) NOT NULL, desfase VARCHAR(1),
 CONSTRAINT uk_socio_temporada UNIQUE(socio_id, temporada),
 CONSTRAINT fk_asignacion_socio FOREIGN KEY(socio_id) REFERENCES socios(numero_socio)
);
CREATE TABLE articulos (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(100) NOT NULL UNIQUE,
 prefijo VARCHAR(10) NOT NULL, requiere_fianza BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE materiales (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, identificador VARCHAR(50) NOT NULL UNIQUE,
 articulo_id BIGINT NOT NULL, grupo_edad VARCHAR(10) NOT NULL, talla VARCHAR(50), estado VARCHAR(10) NOT NULL DEFAULT 'bueno',
 ubicacion VARCHAR(255), notas TEXT,
 CONSTRAINT fk_material_articulo FOREIGN KEY(articulo_id) REFERENCES articulos(id)
);
CREATE TABLE prestamos (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, socio_id BIGINT NOT NULL, fecha_prestamo DATE,
 fianza_importe DECIMAL(10,2), fianza_pagada BOOLEAN NOT NULL DEFAULT FALSE,
 fianza_devuelta BOOLEAN NOT NULL DEFAULT FALSE, justificante_firmado BOOLEAN NOT NULL DEFAULT FALSE, notas TEXT,
 CONSTRAINT fk_prestamo_socio FOREIGN KEY(socio_id) REFERENCES socios(numero_socio)
);
CREATE TABLE prestamo_lineas (
 prestamo_id BIGINT NOT NULL, posicion INT NOT NULL, material_id BIGINT NOT NULL, fecha_prestamo DATE, fecha_devolucion DATE,
 PRIMARY KEY(prestamo_id,posicion), CONSTRAINT uk_prestamo_material UNIQUE(prestamo_id,material_id),
 CONSTRAINT fk_linea_prestamo FOREIGN KEY(prestamo_id) REFERENCES prestamos(id) ON DELETE CASCADE,
 CONSTRAINT fk_linea_material FOREIGN KEY(material_id) REFERENCES materiales(id),
 INDEX ix_linea_disponibilidad(material_id,fecha_devolucion,fecha_prestamo)
);
CREATE TABLE admin_adjuntos (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, socio_id BIGINT, prestamo_id BIGINT,
 nombre VARCHAR(255) NOT NULL, tipo VARCHAR(100) NOT NULL, ruta VARCHAR(255) NOT NULL,
 CONSTRAINT fk_adjunto_socio FOREIGN KEY(socio_id) REFERENCES socios(numero_socio),
 CONSTRAINT fk_adjunto_prestamo FOREIGN KEY(prestamo_id) REFERENCES prestamos(id) ON DELETE CASCADE,
 CONSTRAINT ck_adjunto_owner CHECK ((socio_id IS NULL) <> (prestamo_id IS NULL))
);
