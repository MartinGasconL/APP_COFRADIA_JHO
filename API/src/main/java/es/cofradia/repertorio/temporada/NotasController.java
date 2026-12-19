package es.cofradia.repertorio.temporada;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Notas de una temporada. Solo ADMIN (SecurityConfig: /temporadas/** y /notas/**). */
@RestController @RequestMapping("/api/v1")
public class NotasController {
    private final NotasService service;

    public NotasController(NotasService service) { this.service = service; }

    @GetMapping("/temporadas/{temporadaId}/notas")
    public List<NotasService.Nota> lista(@PathVariable Long temporadaId) { return service.lista(temporadaId); }

    @PostMapping("/temporadas/{temporadaId}/notas") @ResponseStatus(HttpStatus.CREATED)
    public NotasService.Nota crear(@PathVariable Long temporadaId, @RequestBody NotasService.Peticion p,
                                   @AuthenticationPrincipal UserDetails user) {
        return service.crear(temporadaId, p, user == null ? null : user.getUsername());
    }

    @PutMapping("/notas/{id}")
    public NotasService.Nota editar(@PathVariable Long id, @RequestBody NotasService.Peticion p) { return service.editar(id, p); }

    @DeleteMapping("/notas/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void borrar(@PathVariable Long id) { service.borrar(id); }
}
