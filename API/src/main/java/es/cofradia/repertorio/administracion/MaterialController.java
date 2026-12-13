package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import java.util.List;
import static es.cofradia.repertorio.administracion.AdminDto.*;
@RestController @RequestMapping("/api/v1/materiales")
public class MaterialController {
    private final AdminService service;
    public MaterialController(AdminService service) { this.service=service; }
    @GetMapping public List<Material> list() { return service.materiales(); }
    @GetMapping("/{id}") public Material get(@PathVariable Long id) { return service.material(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Material create(@Valid @RequestBody MaterialRequest r) { return service.saveMaterial(null,r); }
    @PutMapping("/{id}") public Material update(@PathVariable Long id,@Valid @RequestBody MaterialRequest r) { return service.saveMaterial(id,r); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.deleteMaterial(id); }
}
