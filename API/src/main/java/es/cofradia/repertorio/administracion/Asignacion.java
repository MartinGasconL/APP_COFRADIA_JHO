package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
@Embeddable public class Asignacion { public int temporada; public String instrumento; public String desfase; }
