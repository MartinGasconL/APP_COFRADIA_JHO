package es.cofradia.repertorio.administracion;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Existencias e historial por artículo. Solo ADMIN (SecurityConfig). */
@RestController @RequestMapping("/api/v1/inventario")
public class InventarioController {
    private final InventarioService service;

    public InventarioController(InventarioService service) { this.service = service; }

    @GetMapping("/articulos")
    public List<InventarioService.Resumen> resumen() { return service.resumen(); }

    @GetMapping("/articulos/{id}")
    public InventarioService.Historial historial(@PathVariable Long id) { return service.historial(id); }

    @GetMapping("/unidades/{id}")
    public InventarioService.HistorialUnidad unidad(@PathVariable Long id) { return service.historialUnidad(id); }

    @PostMapping("/articulos/{id}/movimientos") @ResponseStatus(HttpStatus.CREATED)
    public InventarioService.Evento registrar(@PathVariable Long id, @RequestBody InventarioService.MovimientoRequest body,
                                              @AuthenticationPrincipal UserDetails user) {
        return service.registrar(id, body, user == null ? null : user.getUsername());
    }

    @DeleteMapping("/movimientos/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void eliminar(@PathVariable Long id) { service.eliminar(id); }
}
