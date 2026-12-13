package es.cofradia.repertorio.administracion;
import jakarta.persistence.*;
import java.time.LocalDate;
@Embeddable public class Linea { public Long materialId; public LocalDate fechaPrestamo; public LocalDate fechaDevolucion; }
