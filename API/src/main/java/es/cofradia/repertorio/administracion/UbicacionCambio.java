package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** Desde cuándo una unidad con código está en una ubicación. */
@Entity @Table(name="ubicacion_historial")
public class UbicacionCambio {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name="material_id", nullable=false) public Long materialId;
    /** null: se quitó la ubicación. */
    public String ubicacion;
    @Column(nullable=false) public LocalDateTime desde;
    @Column(name="registrado_por", length=80) public String registradoPor;
}
