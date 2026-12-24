package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
@Entity @Table(name="socios")
public class Socio {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long numeroSocio;
    public String nombre;
    public String apellidos;
    public String email;
    public String direccion;
    public String tipoSocio;
    public String estado;
    public LocalDate fechaAlta;
    @Column(columnDefinition="TEXT") public String notas;
    public LocalDate fechaFirma;
    /** Miembro de la junta: sale arriba al elegir socio. */
    public boolean junta;
    public boolean deleted;
    @ElementCollection @CollectionTable(name="socio_asignaciones", joinColumns=@JoinColumn(name="socio_id"))
    @OrderBy("temporada DESC") public List<Asignacion> asignaciones = new ArrayList<>();
}
