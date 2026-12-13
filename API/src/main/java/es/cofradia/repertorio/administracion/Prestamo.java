package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
@Entity @Table(name="prestamos")
public class Prestamo {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public Long socioId;
    @Transient public String socioNombre;
    public LocalDate fechaPrestamo;
    public BigDecimal fianzaImporte;
    public boolean fianzaPagada;
    public boolean fianzaDevuelta;
    public boolean justificanteFirmado;
    @Column(columnDefinition="TEXT") public String notas;
    @ElementCollection @CollectionTable(name="prestamo_lineas", joinColumns=@JoinColumn(name="prestamo_id"))
    @OrderColumn(name="posicion") public List<Linea> lineas = new ArrayList<>();
    public String getEstado() {
        if (!lineas.isEmpty() && lineas.stream().allMatch(l -> l.fechaDevolucion != null)) return "devuelto";
        return lineas.stream().anyMatch(l -> l.fechaPrestamo != null && l.fechaDevolucion == null) ? "en curso" : "reservado";
    }
}
