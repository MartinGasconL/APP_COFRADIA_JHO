package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import java.util.List;
import static es.cofradia.repertorio.administracion.AdminDto.*;
@RestController @RequestMapping("/api/v1/articulos")
public class ArticuloController {
    private final AdminService service;
    public ArticuloController(AdminService service) { this.service=service; }
    @GetMapping public List<Articulo> list() { return service.articulos(); }
    @GetMapping("/{id}") public Articulo get(@PathVariable Long id) { return service.articulo(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Articulo create(@Valid @RequestBody ArticuloRequest r) { return service.saveArticulo(null,r); }
    @PutMapping("/{id}") public Articulo update(@PathVariable Long id,@Valid @RequestBody ArticuloRequest r) { return service.saveArticulo(id,r); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.deleteArticulo(id); }
}
