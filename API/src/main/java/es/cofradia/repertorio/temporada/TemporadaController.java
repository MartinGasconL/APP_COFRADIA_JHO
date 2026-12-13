package es.cofradia.repertorio.temporada;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.NoSuchElementException;

/** Temporadas y matrices de ensayos. Solo ADMIN (SecurityConfig). «actual» sirve como id. */
@RestController @RequestMapping("/api/v1/temporadas")
public class TemporadaController {
    private final TemporadaService service;

    public TemporadaController(TemporadaService service) { this.service = service; }

    @GetMapping public List<TemporadaService.Resumen> lista() { return service.lista(); }

    @GetMapping("/{id}") public TemporadaService.Detalle detalle(@PathVariable String id) { return service.detalle(resolver(id)); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public TemporadaService.Detalle crear(@RequestBody TemporadaService.Peticion p) { return service.guardar(null, p); }

    @PutMapping("/{id}")
    public TemporadaService.Detalle editar(@PathVariable Long id, @RequestBody TemporadaService.Peticion p) { return service.guardar(id, p); }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void borrar(@PathVariable Long id) { service.borrar(id); }

    @GetMapping("/{id}/asistencia")
    public TemporadaService.Matriz asistencia(@PathVariable String id) { return service.asistencia(resolver(id)); }

    @PutMapping("/{id}/asistencia") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarAsistencia(@PathVariable Long id, @RequestBody TemporadaService.CambioMarca c) { service.marcarAsistencia(id, c); }

    @GetMapping("/{id}/canciones")
    public TemporadaService.Matriz canciones(@PathVariable String id) { return service.ensayosCanciones(resolver(id)); }

    @PutMapping("/{id}/canciones") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarCancion(@PathVariable Long id, @RequestBody TemporadaService.CambioMarca c) { service.marcarCancion(id, c); }

    private Long resolver(String id) {
        if ("actual".equals(id)) {
            Long actual = service.actualId();
            if (actual == null) throw new NoSuchElementException("Aún no hay ninguna temporada.");
            return actual;
        }
        try {
            return Long.valueOf(id);
        } catch (NumberFormatException e) {
            throw new NoSuchElementException("Temporada no encontrada");
        }
    }
}
