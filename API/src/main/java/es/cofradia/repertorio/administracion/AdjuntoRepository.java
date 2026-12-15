package es.cofradia.repertorio.administracion;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface AdjuntoRepository extends JpaRepository<Adjunto, Long> { List<Adjunto> findBySocioId(Long id); List<Adjunto> findByPrestamoId(Long id); List<Adjunto> findByArticuloIdOrderById(Long id);
    List<Adjunto> findByApunteIdInOrderById(Collection<Long> ids);
    List<Adjunto> findByHitoIdInOrderById(Collection<Long> ids); }
