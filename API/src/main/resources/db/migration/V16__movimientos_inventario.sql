-- Historial de inventario por artículo: compras, donaciones recibidas, ventas y bajas.
-- Las existencias de cada artículo son la suma de entradas menos salidas. Los préstamos de piezas
-- no van aquí: se leen de prestamo_lineas y se muestran en el mismo historial.
CREATE TABLE inventario_movimientos (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 articulo_id BIGINT NOT NULL,
 tipo VARCHAR(20) NOT NULL,
 fecha DATE NOT NULL,
 cantidad INT NOT NULL,
 importe_unitario DECIMAL(10,2),
 socio_id BIGINT,
 contraparte VARCHAR(150),
 notas TEXT,
 registrado_por VARCHAR(80),
 registrado_en DATETIME(6) NOT NULL,
 CONSTRAINT fk_movimiento_articulo FOREIGN KEY(articulo_id) REFERENCES articulos(id),
 CONSTRAINT fk_movimiento_socio FOREIGN KEY(socio_id) REFERENCES socios(numero_socio),
 CONSTRAINT ck_movimiento_cantidad CHECK (cantidad > 0),
 INDEX ix_movimiento_articulo_fecha(articulo_id, fecha)
);
