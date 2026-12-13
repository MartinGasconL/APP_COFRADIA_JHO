package es.cofradia.repertorio.administracion;

import java.util.*;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface CatalogoRepository extends JpaRepository<CatalogoOpcion,Long> {
    List<CatalogoOpcion> findByCategoriaOrderByNombreAsc(String categoria);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CatalogoOpcion c where c.categoria=:categoria and lower(c.nombre)=lower(:nombre)")
    Optional<CatalogoOpcion> lockByNombre(@Param("categoria") String categoria,@Param("nombre") String nombre);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CatalogoOpcion c where c.categoria=:categoria and c.id=:id")
    Optional<CatalogoOpcion> lockById(@Param("categoria") String categoria,@Param("id") Long id);
    boolean existsByCategoriaAndNombreIgnoreCaseAndIdNot(String categoria,String nombre,Long id);
}
