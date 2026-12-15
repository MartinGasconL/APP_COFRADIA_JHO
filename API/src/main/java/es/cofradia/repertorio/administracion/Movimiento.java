package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Entrada, salida o cambio de ubicación de existencias de un artículo que se lleva por cantidad. */
@Entity @Table(name="inventario_movimientos")
public class Movimiento {
    public enum Tipo {
        COMPRA(1), DONACION(1), VENTA(-1), BAJA(-1), TRASLADO(0);
        /** 1: entran existencias; -1: salen; 0: solo cambian de ubicación. */
        public final int signo;
        Tipo(int signo) { this.signo = signo; }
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
    /** A dónde entra (compra, donación) o de dónde sale (venta, baja, traslado). null = sin ubicación. */
    public String ubicacion;
    /** Solo en los traslados. */
    @Column(name="ubicacion_destino") public String ubicacionDestino;
    @Column(name="registrado_por", length=80) public String registradoPor;
    @Column(name="registrado_en", nullable=false) public LocalDateTime registradoEn;

    /** Efecto sobre las existencias totales: positivo para entradas, negativo para salidas, 0 en traslados. */
    public int delta() { return tipo.signo * cantidad; }
}
