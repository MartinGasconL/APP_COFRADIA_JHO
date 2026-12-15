package es.cofradia.repertorio.gastos;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApunteRepository extends JpaRepository<Apunte, Long> {
    List<Apunte> findByTemporadaIdOrderByFechaDescIdDesc(Long temporadaId);
}
