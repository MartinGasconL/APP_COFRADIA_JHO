package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.multipart.MultipartFile;
import java.util.List;
import static es.cofradia.repertorio.administracion.AdminDto.*;
@RestController @RequestMapping("/api/v1/prestamos")
public class PrestamoController {
    private final AdminService service;
    private final HitoService hitos;
    public PrestamoController(AdminService service,HitoService hitos) { this.service=service; this.hitos=hitos; }
    @GetMapping public List<Prestamo> list() { return service.prestamos(); }
    @GetMapping("/{id}") public Prestamo get(@PathVariable Long id) { return service.prestamo(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public Prestamo create(@Valid @RequestBody PrestamoRequest r) { return service.savePrestamo(null,r); }
    @PutMapping("/{id}") public Prestamo update(@PathVariable Long id,@Valid @RequestBody PrestamoRequest r) { return service.savePrestamo(id,r); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.deletePrestamo(id); }

    @GetMapping("/{id}/hitos") public List<HitoService.Vista> hitos(@PathVariable Long id) { return hitos.lista(id); }
    /** Datos y fotos en la misma petición: o se guarda todo o nada. */
    @PostMapping(value="/{id}/hitos",consumes=MediaType.MULTIPART_FORM_DATA_VALUE) @ResponseStatus(HttpStatus.CREATED)
    public HitoService.Vista registrar(@PathVariable Long id,@RequestPart("datos") HitoService.Peticion datos,
        @RequestPart(name="fotos",required=false) List<MultipartFile> fotos,@AuthenticationPrincipal UserDetails user) {
        return hitos.registrar(id,datos,fotos,user==null?null:user.getUsername());
    }
    @DeleteMapping("/{id}/hitos/{hito}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deshacer(@PathVariable Long id,@PathVariable Long hito) { hitos.deshacer(id,hito); }
}
