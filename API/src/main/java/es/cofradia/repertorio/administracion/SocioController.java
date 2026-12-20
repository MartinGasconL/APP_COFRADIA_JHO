package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import java.util.List;
import static es.cofradia.repertorio.administracion.AdminDto.*;
@RestController @RequestMapping("/api/v1/socios")
public class SocioController {
    private final AdminService service;
    public SocioController(AdminService service) { this.service=service; }
    @GetMapping public List<Socio> list() { return service.socios(); }
    @GetMapping("/{id}") public Socio get(@PathVariable Long id) { return service.socio(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Socio create(@Valid @RequestBody SocioRequest r) { return service.saveSocio(null,r); }
    @PutMapping("/{id}") public Socio update(@PathVariable Long id,@Valid @RequestBody SocioRequest r) { return service.saveSocio(id,r); }
    @PutMapping("/{id}/temporadas/{temporada}") public Socio asignar(@PathVariable Long id,@PathVariable int temporada,@Valid @RequestBody AsignacionTemporada r) { return service.asignarTemporada(id,temporada,r); }
    @DeleteMapping("/{id}/temporadas/{temporada}") @ResponseStatus(HttpStatus.NO_CONTENT) public void quitar(@PathVariable Long id,@PathVariable int temporada) { service.quitarTemporada(id,temporada); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.deleteSocio(id); }
}
