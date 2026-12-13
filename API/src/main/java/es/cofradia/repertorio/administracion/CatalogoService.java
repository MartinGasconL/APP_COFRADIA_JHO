package es.cofradia.repertorio.administracion;

import jakarta.persistence.EntityManager;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(isolation=Isolation.READ_COMMITTED)
public class CatalogoService {
    private final CatalogoRepository repository;
    private final EntityManager em;
    private static final Map<String,String> REFERENCES=Map.of(
        "tipos-socio","socios.tipo_socio", "instrumentos","socio_asignaciones.instrumento", "ubicaciones","materiales.ubicacion");

    public CatalogoService(CatalogoRepository repository,EntityManager em) { this.repository=repository; this.em=em; }

    private String[] reference(String categoria) {
        String ref=REFERENCES.get(categoria);
        if(ref==null) throw new NoSuchElementException("Catálogo no encontrado");
        return ref.split("\\.");
    }

    public List<CatalogoOpcion> list(String categoria) {
        reference(categoria);
        return repository.findByCategoriaOrderByNombreAsc(categoria);
    }

    /** Bloquea la opción hasta guardar su referencia, para serializar altas con renombrados/borrados. */
    public CatalogoOpcion require(String categoria,String nombre) {
        reference(categoria);
        return repository.lockByNombre(categoria,Objects.toString(nombre,"").trim())
            .orElseThrow(()->new IllegalArgumentException("Selecciona un valor del catálogo de "+categoria));
    }

    public String optional(String categoria,String nombre) {
        return nombre==null || nombre.isBlank()?null:require(categoria,nombre).nombre;
    }

    public CatalogoOpcion save(String categoria,Long id,String nombre,boolean permiteDesfase) {
        var ref=reference(categoria);
        var opcion=id==null?new CatalogoOpcion():repository.lockById(categoria,id)
            .orElseThrow(()->new NoSuchElementException("Opción no encontrada"));
        String normalized=nombre.trim();
        if(repository.existsByCategoriaAndNombreIgnoreCaseAndIdNot(categoria,normalized,id==null?0L:id))
            throw conflict("Ya existe una opción con ese nombre");
        if(!categoria.equals("instrumentos") && permiteDesfase)
            throw new IllegalArgumentException("El desfase solo se configura en instrumentos");
        if(id!=null && categoria.equals("instrumentos") && opcion.permiteDesfase && !permiteDesfase) {
            long count=((Number)em.createNativeQuery("select count(*) from socio_asignaciones where instrumento=:nombre and desfase is not null")
                .setParameter("nombre",opcion.nombre).getSingleResult()).longValue();
            if(count>0) throw conflict("Hay asignaciones con desfase; revísalas antes de desactivarlo");
        }
        if(id!=null && !normalized.equals(opcion.nombre)) {
            // Los nombres se mantienen en el contrato previo de socios/materiales; se renombra también su historial.
            em.createNativeQuery("update "+ref[0]+" set "+ref[1]+"=:nuevo where "+ref[1]+"=:anterior")
                .setParameter("nuevo",normalized).setParameter("anterior",opcion.nombre).executeUpdate();
        }
        opcion.categoria=categoria; opcion.nombre=normalized; opcion.permiteDesfase=permiteDesfase;
        return repository.saveAndFlush(opcion);
    }

    public void delete(String categoria,Long id) {
        var ref=reference(categoria);
        var opcion=repository.lockById(categoria,id).orElseThrow(()->new NoSuchElementException("Opción no encontrada"));
        long count=((Number)em.createNativeQuery("select count(*) from "+ref[0]+" where "+ref[1]+"=:nombre")
            .setParameter("nombre",opcion.nombre).getSingleResult()).longValue();
        if(count>0) throw conflict("La opción está en uso; cambia las referencias antes de eliminarla");
        repository.delete(opcion);
    }

    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
}
