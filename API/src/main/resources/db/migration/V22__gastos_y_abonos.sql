-- Gastos y abonos de cada temporada. El importe siempre es positivo: el signo lo da el tipo.
CREATE TABLE apuntes (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 temporada_id BIGINT NOT NULL,
 tipo VARCHAR(10) NOT NULL,
 fecha DATE NOT NULL,
 titulo VARCHAR(150) NOT NULL,
 descripcion TEXT,
 importe DECIMAL(10,2) NOT NULL,
 forma_pago VARCHAR(15) NOT NULL,
 -- A quién se paga o de quién se recibe: un socio, un comercio del catálogo o un texto libre.
 socio_id BIGINT NULL,
 comercio VARCHAR(100) NULL,
 contraparte VARCHAR(150) NULL,
 registrado_por VARCHAR(80),
 registrado_en DATETIME(6) NOT NULL,
 -- Sin borrado en cascada: una temporada con cuentas no se puede eliminar.
 CONSTRAINT fk_apunte_temporada FOREIGN KEY(temporada_id) REFERENCES temporadas(id),
 CONSTRAINT fk_apunte_socio FOREIGN KEY(socio_id) REFERENCES socios(numero_socio),
 CONSTRAINT ck_apunte_tipo CHECK (tipo IN ('GASTO','ABONO')),
 CONSTRAINT ck_apunte_forma_pago CHECK (forma_pago IN ('EFECTIVO','TRANSFERENCIA')),
 CONSTRAINT ck_apunte_quien CHECK ((socio_id IS NOT NULL) + (comercio IS NOT NULL) + (contraparte IS NOT NULL) = 1),
 CONSTRAINT ck_apunte_importe CHECK (importe > 0),
 INDEX ix_apunte_temporada_fecha(temporada_id, fecha)
);

-- Justificantes (fotos y PDF): reutilizan los adjuntos de administración.
ALTER TABLE admin_adjuntos ADD COLUMN apunte_id BIGINT NULL;
ALTER TABLE admin_adjuntos ADD CONSTRAINT fk_adjunto_apunte FOREIGN KEY(apunte_id) REFERENCES apuntes(id);
ALTER TABLE admin_adjuntos DROP CHECK ck_adjunto_owner;
ALTER TABLE admin_adjuntos ADD CONSTRAINT ck_adjunto_owner
 CHECK ((socio_id IS NOT NULL) + (prestamo_id IS NOT NULL) + (articulo_id IS NOT NULL) + (apunte_id IS NOT NULL) = 1);
