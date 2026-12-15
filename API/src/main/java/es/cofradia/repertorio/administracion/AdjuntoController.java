package es.cofradia.repertorio.administracion;

import es.cofradia.repertorio.media.MediaStorage;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController @RequestMapping("/api/v1")
public class AdjuntoController {
    private final AdjuntoRepository repository;
    private final AdminService service;
    private final MediaStorage storage;
    private final es.cofradia.repertorio.gastos.ApunteRepository apuntes;
    private static final Map<String,String> TYPES=Map.of("pdf","application/pdf","jpg","image/jpeg","jpeg","image/jpeg","png","image/png","webp","image/webp");
    public AdjuntoController(AdjuntoRepository repository, AdminService service, MediaStorage storage,
        es.cofradia.repertorio.gastos.ApunteRepository apuntes) {
        this.repository=repository; this.service=service; this.storage=storage; this.apuntes=apuntes;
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
    public Adjunto upload(@PathVariable String owner,@PathVariable Long id,@RequestPart("file") MultipartFile file) throws IOException {
        owner(owner,id);
        String original=Objects.requireNonNullElse(file.getOriginalFilename(),"archivo").replace('\\','/');
        original=original.substring(original.lastIndexOf('/')+1);
        String ext=original.substring(original.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        if(!TYPES.containsKey(ext)) throw new IllegalArgumentException("Usa PDF, JPG, PNG o WEBP");
        // Los artículos solo llevan fotografías.
        if(owner.equals("articulos") && !TYPES.get(ext).startsWith("image/")) throw new IllegalArgumentException("Usa una foto JPG, PNG o WEBP");
        if(file.isEmpty()||file.getSize()>20*1024*1024) throw new IllegalArgumentException("El archivo debe tener contenido y no superar 20 MB");
        if(original.length()>255) throw new IllegalArgumentException("El nombre del archivo es demasiado largo");
        var a=new Adjunto(); a.nombre=original; a.tipo=TYPES.get(ext);
        switch(owner) {
            case "socios" -> a.socioId=id;
            case "prestamos" -> a.prestamoId=id;
            case "apuntes" -> a.apunteId=id;
            default -> a.articuloId=id;
        }
        a.ruta="administracion/"+owner+"/"+id+"/"+UUID.randomUUID()+"."+ext;
        storage.store(a.ruta,file.getInputStream());
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) { if(status!=STATUS_COMMITTED) storage.deleteQuietly(a.ruta); }
        });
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
        repository.delete(a);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { storage.deleteQuietly(a.ruta); }
        });
    }
}
