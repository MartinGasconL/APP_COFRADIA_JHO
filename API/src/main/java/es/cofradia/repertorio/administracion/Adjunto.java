package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.*;
@Entity @Table(name="admin_adjuntos")
public class Adjunto {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public Long socioId;
    public Long prestamoId;
    public String nombre;
    public String tipo;
    @com.fasterxml.jackson.annotation.JsonIgnore public String ruta;
}
