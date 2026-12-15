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
    /** Columnas que usan cada catálogo (una opción en uso no se puede borrar). */
    private static final Map<String,List<String>> REFERENCES=Map.of(
        "tipos-socio",List.of("socios.tipo_socio"), "instrumentos",List.of("socio_asignaciones.instrumento"),
        "ubicaciones",List.of("materiales.ubicacion"), "comercios",List.of("apuntes.comercio"));
    /** Además de las anteriores, al renombrar se actualiza el historial para que el rastro siga cuadrando. */
    private static final Map<String,List<String>> HISTORIAL=Map.of("ubicaciones",List.of("ubicacion_historial.ubicacion",
        "inventario_movimientos.ubicacion","inventario_movimientos.ubicacion_destino"));

    public CatalogoService(CatalogoRepository repository,EntityManager em) { this.repository=repository; this.em=em; }

    private List<String[]> references(String categoria) {
        List<String> refs=REFERENCES.get(categoria);
        if(refs==null) throw new NoSuchElementException("Catálogo no encontrado");
        return refs.stream().map(r -> r.split("\\.")).toList();
    }

    public List<CatalogoOpcion> list(String categoria) {
        references(categoria);
        return repository.findByCategoriaOrderByNombreAsc(categoria);
    }

    /** Bloquea la opción hasta guardar su referencia, para serializar altas con renombrados/borrados. */
    public CatalogoOpcion require(String categoria,String nombre) {
        references(categoria);
        return repository.lockByNombre(categoria,Objects.toString(nombre,"").trim())
            .orElseThrow(()->new IllegalArgumentException("Selecciona un valor del catálogo de "+categoria));
    }

    public String optional(String categoria,String nombre) {
        return nombre==null || nombre.isBlank()?null:require(categoria,nombre).nombre;
    }

    public CatalogoOpcion save(String categoria,Long id,String nombre,boolean permiteDesfase) {
        var refs=new ArrayList<>(references(categoria));
        HISTORIAL.getOrDefault(categoria,List.of()).forEach(r -> refs.add(r.split("\\.")));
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
            for(String[] ref:refs)
                em.createNativeQuery("update "+ref[0]+" set "+ref[1]+"=:nuevo where "+ref[1]+"=:anterior")
                    .setParameter("nuevo",normalized).setParameter("anterior",opcion.nombre).executeUpdate();
        }
        opcion.categoria=categoria; opcion.nombre=normalized; opcion.permiteDesfase=permiteDesfase;
        return repository.saveAndFlush(opcion);
    }

    public void delete(String categoria,Long id) {
        var refs=references(categoria);
        var opcion=repository.lockById(categoria,id).orElseThrow(()->new NoSuchElementException("Opción no encontrada"));
        long count=0;
        for(String[] ref:refs)
            count+=((Number)em.createNativeQuery("select count(*) from "+ref[0]+" where "+ref[1]+"=:nombre")
                .setParameter("nombre",opcion.nombre).getSingleResult()).longValue();
        // Una ubicación también está en uso si queda ahí alguna existencia; que haya pasado por ella no impide borrarla.
        if(categoria.equals("ubicaciones"))
            count+=em.createNativeQuery("select articulo_id from inventario_movimientos group by articulo_id having sum(case"
                +" when ubicacion_destino=:nombre then cantidad"
                +" when ubicacion=:nombre and tipo in ('COMPRA','DONACION') then cantidad"
                +" when ubicacion=:nombre then -cantidad else 0 end) > 0")
                .setParameter("nombre",opcion.nombre).getResultList().size();
        if(count>0) throw conflict("La opción está en uso; cambia las referencias antes de eliminarla");
        repository.delete(opcion);
    }

    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
}
