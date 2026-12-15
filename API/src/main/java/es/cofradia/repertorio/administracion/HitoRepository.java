package es.cofradia.repertorio.administracion;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HitoRepository extends JpaRepository<Hito, Long> {
    List<Hito> findByPrestamoIdOrderById(Long prestamoId);
}
