package es.cofradia.repertorio.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Seguridad de la API contra una base real (la de CI o la de API/docker-compose.yml): Flyway crea el
 * admin con contraseña temporal y AdminBootstrap la sustituye por la de esta propiedad.
 */
@SpringBootTest(properties = "cofradia.admin-initial-password=" + AuthIntegrationTest.ADMIN_PASSWORD)
@AutoConfigureMockMvc
class AuthIntegrationTest {

    static final String ADMIN_PASSWORD = "Prueba-admin-123";

    @Autowired
    MockMvc mvc;

    private static String loginJson(String user, String password) {
        return "{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}";
    }

    private MockHttpSession login(String user, String password) throws Exception {
        MvcResult result = mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(loginJson(user, password)))
                .andExpect(status().isOk())
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    @Test
    void sinSesionLaApiResponde401() throws Exception {
        mvc.perform(get("/api/v1/songs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized());
    }

    // Contexto limpio: el post-procesador csrf() de spring-security-test sustituye el repositorio de
    // tokens de la aplicación por uno de prueba que no escribe la cookie, y el cambio persiste.
    @Test
    @DirtiesContext(methodMode = DirtiesContext.MethodMode.BEFORE_METHOD)
    void laPrimeraPeticionEntregaLaCookieCsrfYElLoginSinTokenSeRechaza() throws Exception {
        mvc.perform(get("/api/v1/auth/me")).andExpect(cookie().exists("XSRF-TOKEN"));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("admin", ADMIN_PASSWORD)))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminEntraConsultaYSale() throws Exception {
        MockHttpSession session = login("  Admin ", ADMIN_PASSWORD);
        mvc.perform(get("/api/v1/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("admin"))
                .andExpect(jsonPath("$.role").value("ADMIN"));
        mvc.perform(get("/api/v1/songs").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/users").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/version").session(session)).andExpect(jsonPath("$.version").value("dev"));

        mvc.perform(post("/api/v1/auth/logout").session(session).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void lasModificacionesExigenTokenCsrf() throws Exception {
        MockHttpSession session = login("admin", ADMIN_PASSWORD);
        mvc.perform(post("/api/v1/users").session(session).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"sin-csrf\",\"password\":\"Una-clave-larga-1\",\"role\":\"SOCIO\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void contrasenaIncorrectaYBloqueoTrasCincoIntentos() throws Exception {
        String user = "bloqueo-" + UUID.randomUUID().toString().substring(0, 8);
        for (int i = 0; i < LoginAttempts.MAX_FAILURES; i++) {
            mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                            .content(loginJson(user, "incorrecta")))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson(user, "incorrecta")))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void unSocioConsultaPeroNoModificaNiGestionaUsuarios() throws Exception {
        MockHttpSession admin = login("admin", ADMIN_PASSWORD);
        String socio = "socio-" + UUID.randomUUID().toString().substring(0, 8);
        mvc.perform(post("/api/v1/users").session(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + socio + "\",\"password\":\"Clave-de-socio-1\",\"role\":\"SOCIO\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("SOCIO"));

        MockHttpSession session = login(socio, "Clave-de-socio-1");
        mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(jsonPath("$.role").value("SOCIO"));
        mvc.perform(get("/api/v1/songs").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/songs").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/users").session(session)).andExpect(status().isForbidden());
        // Los datos de socios, material y préstamos son personales: un socio no puede ni leerlos.
        mvc.perform(get("/api/v1/socios").session(session)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/prestamos").session(session)).andExpect(status().isForbidden());

        // Cambiar su propia contraseña sí puede, y la nueva debe cumplir la longitud mínima.
        mvc.perform(put("/api/v1/auth/password").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"Clave-de-socio-1\",\"newPassword\":\"corta\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/auth/password").session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"Clave-de-socio-1\",\"newPassword\":\"Clave-de-socio-2\"}"))
                .andExpect(status().isNoContent());
        login(socio, "Clave-de-socio-2");
    }

    @Test
    void noSePuedeBorrarElUltimoAdministradorNiAUnoMismo() throws Exception {
        MockHttpSession admin = login("admin", ADMIN_PASSWORD);
        String body = mvc.perform(get("/api/v1/users").session(admin)).andReturn().getResponse().getContentAsString();
        assertThat(body).contains("\"username\":\"admin\"");
        String adminId = body.replaceAll("(?s).*\\{\"id\":(\\d+),\"username\":\"admin\".*", "$1");
        mvc.perform(delete("/api/v1/users/" + adminId).session(admin).with(csrf()))
                .andExpect(status().isBadRequest());
    }
}
