package es.cofradia.repertorio.administracion;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface MaterialRepository extends JpaRepository<Material, Long> { boolean existsByIdentificadorIgnoreCaseAndIdNot(String identificador, Long id);
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select m from Material m where m.id = :id") Optional<Material> lockById(@Param("id") Long id); }
