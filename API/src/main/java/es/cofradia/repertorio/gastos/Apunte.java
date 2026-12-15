package es.cofradia.repertorio.gastos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Un gasto o un abono (dinero que entra) de una temporada. */
@Entity @Table(name="apuntes")
public class Apunte {
    public enum Tipo { GASTO, ABONO }
    public enum FormaPago { EFECTIVO, TRANSFERENCIA }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name="temporada_id", nullable=false) public Long temporadaId;
    @Enumerated(EnumType.STRING) @Column(nullable=false, length=10) public Tipo tipo;
    @Column(nullable=false) public LocalDate fecha;
    @Column(nullable=false, length=150) public String titulo;
    @Column(columnDefinition="TEXT") public String descripcion;
    /** Siempre positivo; el signo lo da el tipo. */
    @Column(nullable=false, precision=10, scale=2) public BigDecimal importe;
    @Enumerated(EnumType.STRING) @Column(name="forma_pago", nullable=false, length=15) public FormaPago formaPago;
    /** A quién se paga o de quién se recibe: exactamente uno de los tres (socio, comercio del catálogo o texto libre). */
    @Column(name="socio_id") public Long socioId;
    @Column(length=100) public String comercio;
    @Column(length=150) public String contraparte;
    @Column(name="registrado_por", length=80) public String registradoPor;
    @Column(name="registrado_en", nullable=false) public LocalDateTime registradoEn;
}
