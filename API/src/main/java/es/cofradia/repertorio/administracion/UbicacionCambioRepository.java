package es.cofradia.repertorio.administracion;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface UbicacionCambioRepository extends JpaRepository<UbicacionCambio, Long> {
    List<UbicacionCambio> findByMaterialIdOrderByDesdeAscIdAsc(Long materialId);
}
