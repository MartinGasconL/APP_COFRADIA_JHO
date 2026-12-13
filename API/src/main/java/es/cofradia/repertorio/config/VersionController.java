package es.cofradia.repertorio.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Versión desplegada de la API (la etiqueta api-vX.Y.Z del despliegue; «dev» en local). */
@RestController
public class VersionController {

    private final String version;

    public VersionController(@Value("${cofradia.version}") String version) {
        this.version = version;
    }

    @GetMapping("/api/v1/version")
    public Map<String, String> version() {
        return Map.of("version", version);
    }
}
