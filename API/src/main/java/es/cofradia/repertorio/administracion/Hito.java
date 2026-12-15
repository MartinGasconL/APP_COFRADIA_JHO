package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.TreeSet;

/** Paso de un préstamo: entrega o devolución de material (con su estado y fotos), o cobro o devolución de la fianza. */
@Entity @Table(name="prestamo_hitos")
public class Hito {
    public enum Tipo {
        ENTREGA, FIANZA_PAGADA, DEVOLUCION, FIANZA_DEVUELTA;
        public boolean deMaterial() { return this == ENTREGA || this == DEVOLUCION; }
    }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name="prestamo_id", nullable=false) public Long prestamoId;
    @Enumerated(EnumType.STRING) @Column(nullable=false, length=20) public Tipo tipo;
    /** null solo en los anteriores a los hitos, de los que no se guardaba la fecha. */
    public LocalDate fecha;
    @Column(columnDefinition="TEXT") public String texto;
    @Column(precision=10, scale=2) public BigDecimal importe;
    @Column(name="registrado_por", length=80) public String registradoPor;
    @Column(name="registrado_en", nullable=false) public LocalDateTime registradoEn;
    @ElementCollection @CollectionTable(name="prestamo_hito_piezas", joinColumns=@JoinColumn(name="hito_id"))
    @Column(name="material_id") public Set<Long> piezas = new TreeSet<>();
}
