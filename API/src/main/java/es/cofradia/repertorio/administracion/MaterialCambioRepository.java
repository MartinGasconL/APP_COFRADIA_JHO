package es.cofradia.repertorio.administracion;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MaterialCambioRepository extends JpaRepository<MaterialCambio, Long> {
    List<MaterialCambio> findByMaterialId(Long materialId);
}
