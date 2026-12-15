package es.cofradia.repertorio.administracion;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface ArticuloRepository extends JpaRepository<Articulo, Long> { boolean existsByNombreIgnoreCaseAndIdNot(String nombre, Long id);
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select a from Articulo a where a.id = :id") Optional<Articulo> lockById(@Param("id") Long id); }
