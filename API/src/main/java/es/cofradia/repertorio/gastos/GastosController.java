package es.cofradia.repertorio.gastos;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Gastos y abonos. Solo ADMIN (SecurityConfig). Los justificantes van por AdjuntoController. */
@RestController @RequestMapping("/api/v1")
public class GastosController {
    private final GastosService service;

    public GastosController(GastosService service) { this.service = service; }

    @GetMapping("/temporadas/{temporadaId}/apuntes")
    public List<GastosService.Vista> lista(@PathVariable Long temporadaId) { return service.lista(temporadaId); }

    @PostMapping("/temporadas/{temporadaId}/apuntes") @ResponseStatus(HttpStatus.CREATED)
    public GastosService.Vista crear(@PathVariable Long temporadaId, @RequestBody GastosService.Peticion p,
                                     @AuthenticationPrincipal UserDetails user) {
        return service.crear(temporadaId, p, user == null ? null : user.getUsername());
    }

    @PutMapping("/apuntes/{id}")
    public GastosService.Vista editar(@PathVariable Long id, @RequestBody GastosService.Peticion p) { return service.editar(id, p); }

    @DeleteMapping("/apuntes/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void borrar(@PathVariable Long id) { service.borrar(id); }
}
