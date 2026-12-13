package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** Alta o cambio de una unidad con código, con el detalle de qué cambió. */
@Entity @Table(name="material_historial")
public class MaterialCambio {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name="material_id", nullable=false) public Long materialId;
    @Column(nullable=false, length=10) public String tipo;
    @Column(columnDefinition="TEXT") public String detalle;
    @Column(name="registrado_por", length=80) public String registradoPor;
    @Column(name="registrado_en", nullable=false) public LocalDateTime registradoEn;
}
