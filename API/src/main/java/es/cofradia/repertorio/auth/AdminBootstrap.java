package es.cofradia.repertorio.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * La migración V1 crea el usuario admin con una contraseña temporal sin cifrar. Al arrancar, si sigue
 * siendo la temporal, se sustituye por la de COFRADIA_ADMIN_PASSWORD (cifrada). Mientras no se haga,
 * esa cuenta no puede iniciar sesión. Después la contraseña se cambia desde la aplicación y la
 * variable deja de tener efecto.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    static final String TEMPORARY_PREFIX = "{TEMPORAL}";
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final AppUserRepository users;
    private final PasswordEncoder encoder;
    private final String initialPassword;

    public AdminBootstrap(AppUserRepository users, PasswordEncoder encoder,
                          @Value("${cofradia.admin-initial-password:}") String initialPassword) {
        this.users = users;
        this.encoder = encoder;
        this.initialPassword = initialPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        users.findByUsername("admin")
                .filter(admin -> admin.getPasswordHash().startsWith(TEMPORARY_PREFIX))
                .ifPresent(admin -> {
                    if (initialPassword == null || initialPassword.isBlank()) {
                        log.warn("El usuario admin aún tiene la contraseña temporal y no puede entrar. "
                                + "Define COFRADIA_ADMIN_PASSWORD para fijar su contraseña inicial.");
                        return;
                    }
                    Usernames.requireStrongPassword(initialPassword);
                    admin.setPasswordHash(encoder.encode(initialPassword));
                    log.info("Contraseña inicial del usuario admin establecida.");
                });
    }
}
