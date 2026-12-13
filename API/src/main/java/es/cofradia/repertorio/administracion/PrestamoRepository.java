package es.cofradia.repertorio.administracion;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.*;
public interface PrestamoRepository extends JpaRepository<Prestamo, Long> { @Query("select count(p) from Prestamo p join p.lineas l where l.materialId = :material and l.fechaPrestamo is not null and l.fechaDevolucion is null and p.id <> :excepto")
    long activos(@Param("material") Long material, @Param("excepto") Long excepto);
    @Query("select count(p) from Prestamo p join p.lineas l where l.materialId = :material") long referencias(@Param("material") Long material);
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select p from Prestamo p where p.id = :id") Optional<Prestamo> lockById(@Param("id") Long id); }
