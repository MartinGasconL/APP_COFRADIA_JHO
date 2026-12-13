package es.cofradia.repertorio.administracion;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MovimientoRepository extends JpaRepository<Movimiento, Long> {
    List<Movimiento> findByArticuloId(Long articuloId);
    boolean existsByArticuloId(Long articuloId);
}
