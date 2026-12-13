package es.cofradia.repertorio.administracion;

import java.util.List;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/catalogos/{categoria}")
public class CatalogoController {
    public record Request(@NotBlank @Size(max=100) String nombre, boolean permiteDesfase) {}
    private final CatalogoService service;
    public CatalogoController(CatalogoService service) { this.service=service; }
    @GetMapping public List<CatalogoOpcion> list(@PathVariable String categoria) { return service.list(categoria); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public CatalogoOpcion create(@PathVariable String categoria,@Valid @RequestBody Request r) { return service.save(categoria,null,r.nombre(),r.permiteDesfase()); }
    @PutMapping("/{id}") public CatalogoOpcion update(@PathVariable String categoria,@PathVariable Long id,@Valid @RequestBody Request r) { return service.save(categoria,id,r.nombre(),r.permiteDesfase()); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String categoria,@PathVariable Long id) { service.delete(categoria,id); }
}
