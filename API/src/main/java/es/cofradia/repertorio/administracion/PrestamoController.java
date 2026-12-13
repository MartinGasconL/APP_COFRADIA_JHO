package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import java.util.List;
import static es.cofradia.repertorio.administracion.AdminDto.*;
@RestController @RequestMapping("/api/v1/prestamos")
public class PrestamoController {
    private final AdminService service;
    public PrestamoController(AdminService service) { this.service=service; }
    @GetMapping public List<Prestamo> list() { return service.prestamos(); }
    @GetMapping("/{id}") public Prestamo get(@PathVariable Long id) { return service.prestamo(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Prestamo create(@Valid @RequestBody PrestamoRequest r) { return service.savePrestamo(null,r); }
    @PutMapping("/{id}") public Prestamo update(@PathVariable Long id,@Valid @RequestBody PrestamoRequest r) { return service.savePrestamo(id,r); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.deletePrestamo(id); }
}
