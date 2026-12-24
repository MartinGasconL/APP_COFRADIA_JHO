package es.cofradia.repertorio.administracion;

import es.cofradia.repertorio.media.MediaStorage;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.*;

/** Guarda y borra los archivos de los adjuntos junto con la transacción: si falla, no queda ninguno suelto. */
@Component
public class Ficheros {
    private static final Map<String,String> TYPES = Map.of("pdf","application/pdf","jpg","image/jpeg","jpeg","image/jpeg","png","image/png","webp","image/webp");
    private final MediaStorage storage;

    public Ficheros(MediaStorage storage) { this.storage = storage; }

    /** Adjunto con el archivo ya guardado, a falta de indicar a quién pertenece y de guardarlo en la base de datos. */
    public Adjunto guardar(MultipartFile file, String carpeta, boolean soloFotos) {
        String original = Objects.requireNonNullElse(file.getOriginalFilename(), "archivo").replace('\\', '/');
        original = original.substring(original.lastIndexOf('/') + 1);
        String ext = original.substring(original.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!TYPES.containsKey(ext)) throw new IllegalArgumentException(soloFotos ? "Usa una foto JPG, PNG o WEBP" : "Usa PDF, JPG, PNG o WEBP");
        if (soloFotos && !TYPES.get(ext).startsWith("image/")) throw new IllegalArgumentException("Usa una foto JPG, PNG o WEBP");
        if (file.isEmpty() || file.getSize() > 95L * 1024 * 1024) throw new IllegalArgumentException("El archivo debe tener contenido y no superar 95 MB");
        if (original.length() > 255) throw new IllegalArgumentException("El nombre del archivo es demasiado largo");
        var a = new Adjunto();
        a.nombre = original; a.tipo = TYPES.get(ext);
        a.ruta = "administracion/" + carpeta + "/" + UUID.randomUUID() + "." + ext;
        // Se registra antes de escribir: así también se limpia si la escritura se queda a medias.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) { if (status != STATUS_COMMITTED) storage.deleteQuietly(a.ruta); }
        });
        try {
            storage.store(a.ruta, file.getInputStream());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return a;
    }

    public void borrarAlConfirmar(Collection<Adjunto> adjuntos) {
        List<String> rutas = adjuntos.stream().map(a -> a.ruta).toList();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { rutas.forEach(storage::deleteQuietly); }
        });
    }
}
