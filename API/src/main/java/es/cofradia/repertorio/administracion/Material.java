package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
@Entity @Table(name="materiales")
public class Material {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String identificador;
    public Long articuloId;
    public String grupoEdad;
    public String talla;
    public String estado;
    public String ubicacion;
    @Column(columnDefinition="TEXT") public String notas;
    @Transient public boolean prestado;
}
