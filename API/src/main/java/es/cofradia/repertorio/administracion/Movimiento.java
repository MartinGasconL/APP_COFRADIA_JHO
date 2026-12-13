package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Entrada o salida de existencias de un artículo (compra, donación recibida, venta, baja). */
@Entity @Table(name="inventario_movimientos")
public class Movimiento {
    public enum Tipo {
        COMPRA(true), DONACION(true), VENTA(false), BAJA(false);
        public final boolean entrada;
        Tipo(boolean entrada) { this.entrada = entrada; }
    }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name="articulo_id", nullable=false) public Long articuloId;
    @Enumerated(EnumType.STRING) @Column(nullable=false, length=20) public Tipo tipo;
    @Column(nullable=false) public LocalDate fecha;
    @Column(nullable=false) public int cantidad;
    @Column(name="importe_unitario", precision=10, scale=2) public BigDecimal importeUnitario;
    @Column(name="socio_id") public Long socioId;
    @Column(length=150) public String contraparte;
    @Column(columnDefinition="TEXT") public String notas;
    @Column(name="registrado_por", length=80) public String registradoPor;
    @Column(name="registrado_en", nullable=false) public LocalDateTime registradoEn;

    /** Efecto sobre las existencias: positivo para entradas, negativo para salidas. */
    public int delta() { return tipo.entrada ? cantidad : -cantidad; }
}
