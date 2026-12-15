package es.cofradia.repertorio.administracion;

import es.cofradia.repertorio.media.MediaStorage;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController @RequestMapping("/api/v1")
public class AdjuntoController {
    private final AdjuntoRepository repository;
    private final AdminService service;
    private final MediaStorage storage;
    private final es.cofradia.repertorio.gastos.ApunteRepository apuntes;
    private final Ficheros ficheros;
    public AdjuntoController(AdjuntoRepository repository, AdminService service, MediaStorage storage,
        es.cofradia.repertorio.gastos.ApunteRepository apuntes, Ficheros ficheros) {
        this.repository=repository; this.service=service; this.storage=storage; this.apuntes=apuntes; this.ficheros=ficheros;
    }
    @GetMapping("/administracion/config") public Map<String,Object> config() { return Map.of("fianzaPorPieza",service.getFianzaPorPieza()); }
    private void owner(String owner,Long id) {
        if(owner.equals("socios")) service.socio(id);
        else if(owner.equals("prestamos")) service.prestamo(id);
        else if(owner.equals("articulos")) service.articulo(id);
        else if(owner.equals("apuntes")) { if(!apuntes.existsById(id)) throw new NoSuchElementException("Apunte no encontrado"); }
        else throw new NoSuchElementException("Tipo de adjunto no encontrado");
    }
    @GetMapping("/{owner:socios|prestamos|articulos|apuntes}/{id}/adjuntos")
    public List<Adjunto> list(@PathVariable String owner,@PathVariable Long id) {
        owner(owner,id);
        return switch(owner) {
            case "socios" -> repository.findBySocioId(id);
            case "prestamos" -> repository.findByPrestamoId(id);
            case "apuntes" -> repository.findByApunteIdInOrderById(List.of(id));
            default -> repository.findByArticuloIdOrderById(id);
        };
    }
    @PostMapping(value="/{owner:socios|prestamos|articulos|apuntes}/{id}/adjuntos",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED) @Transactional
    public Adjunto upload(@PathVariable String owner,@PathVariable Long id,@RequestPart("file") MultipartFile file) {
        owner(owner,id);
        // Los artículos solo llevan fotografías.
        var a=ficheros.guardar(file,owner+"/"+id,owner.equals("articulos"));
        switch(owner) {
            case "socios" -> a.socioId=id;
            case "prestamos" -> a.prestamoId=id;
            case "apuntes" -> a.apunteId=id;
            default -> a.articuloId=id;
        }
        return repository.save(a);
    }
    /** Con ?ver=true se abre en el navegador (fotos y PDF) en vez de descargarse. */
    @GetMapping("/adjuntos/{id}") public ResponseEntity<Resource> download(@PathVariable Long id,@RequestParam(defaultValue="false") boolean ver) {
        var a=repository.findById(id).orElseThrow(() -> new NoSuchElementException("Adjunto no encontrado"));
        if(!storage.exists(a.ruta)) throw new NoSuchElementException("Archivo no encontrado");
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(a.tipo))
            .header("X-Content-Type-Options","nosniff")
            .header(HttpHeaders.CONTENT_DISPOSITION,(ver?ContentDisposition.inline():ContentDisposition.attachment()).filename(a.nombre,StandardCharsets.UTF_8).build().toString())
            .cacheControl(CacheControl.noStore()).body(new FileSystemResource(storage.resolve(a.ruta)));
    }
    @DeleteMapping("/adjuntos/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id) {
        var a=repository.findById(id).orElseThrow(() -> new NoSuchElementException("Adjunto no encontrado"));
        // Son la prueba del estado del material: solo se quitan deshaciendo el registro entero.
        if(a.hitoId!=null) throw new org.springframework.web.server.ResponseStatusException(HttpStatus.CONFLICT,"La foto forma parte de una entrega o devolución");
        repository.delete(a);
        ficheros.borrarAlConfirmar(List.of(a));
    }
}
