package es.cofradia.repertorio;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Arranca la aplicación completa contra MySQL: Flyway aplica todas las migraciones sobre una base vacía
 * e Hibernate (ddl-auto=validate) comprueba que las entidades coinciden con el esquema resultante.
 * En CI la base la proporciona el servicio MySQL de ci-api.yml; en local, la de API/docker-compose.yml.
 */
@SpringBootTest
class CofradiaApplicationTests {

    @Test
    void contextLoads() {
    }
}
