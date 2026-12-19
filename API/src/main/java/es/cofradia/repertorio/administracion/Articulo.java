package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
@Entity @Table(name="articulos")
public class Articulo {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String nombre;
    public String prefijo;
    public boolean requiereFianza;
    @Column(name="grupo_edad", length=10) public String grupoEdad;
    @Column(nullable=false, length=15) public String estado = "disponible";
    /** true: cada unidad lleva su código (TA1…); false: se lleva por cantidad (existencias). */
    @Column(name="con_codigo", nullable=false) public boolean conCodigo;
}
