package es.cofradia.repertorio.auth;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bloqueo temporal tras varios intentos fallidos con el mismo usuario. Complementa el límite por IP
 * de Cloudflare: frena a quien prueba contraseñas desde muchas direcciones contra una misma cuenta.
 * Vive en memoria: un reinicio de la API lo pone a cero, lo que es aceptable para este uso.
 */
@Component
public class LoginAttempts {

    static final int MAX_FAILURES = 5;
    static final Duration LOCK = Duration.ofMinutes(15);

    private record Entry(int failures, Instant lockedUntil) {
    }

    private final Map<String, Entry> entries = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttempts() {
        this(Clock.systemUTC());
    }

    LoginAttempts(Clock clock) {
        this.clock = clock;
    }

    public boolean isLocked(String username) {
        Entry entry = entries.get(username);
        if (entry == null || entry.lockedUntil() == null) return false;
        if (clock.instant().isBefore(entry.lockedUntil())) return true;
        entries.remove(username);
        return false;
    }

    public void failed(String username) {
        entries.compute(username, (key, current) -> {
            int failures = (current == null ? 0 : current.failures()) + 1;
            Instant until = failures >= MAX_FAILURES ? clock.instant().plus(LOCK) : null;
            return new Entry(failures, until);
        });
    }

    public void succeeded(String username) {
        entries.remove(username);
    }
}
