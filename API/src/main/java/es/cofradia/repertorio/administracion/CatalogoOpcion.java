package es.cofradia.repertorio.administracion;

import jakarta.persistence.*;

@Entity
@Table(name="catalogo_opciones", uniqueConstraints=@UniqueConstraint(columnNames={"categoria","nombre"}))
public class CatalogoOpcion {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false,length=30) public String categoria;
    @Column(nullable=false,length=100) public String nombre;
    public boolean permiteDesfase;
}
