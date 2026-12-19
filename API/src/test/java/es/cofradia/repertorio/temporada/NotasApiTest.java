package es.cofradia.repertorio.temporada;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.Map;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Notas de una temporada contra MySQL (Flyway V25). */
@SpringBootTest
class NotasApiTest {
    @Autowired WebApplicationContext context;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    MockMvc mvc;
    long temporada;

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("secretaria").roles("ADMIN")).with(csrf())).build();
        int anio = 2099;
        while (db.queryForObject("SELECT COUNT(*) FROM temporadas WHERE anio = ?", Integer.class, anio) > 0) anio--;
        temporada = leer(enviar(post("/api/v1/temporadas"), Map.of("anio", anio, "fechaInicio", anio + "-01-01",
                "fechaFin", anio + "-12-31")).andExpect(status().isCreated())).get("id").asLong();
    }

    ResultActions enviar(MockHttpServletRequestBuilder r, Object body) throws Exception {
        return mvc.perform(r.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)));
    }

    JsonNode leer(ResultActions r) throws Exception { return json.readTree(r.andReturn().getResponse().getContentAsByteArray()); }

    String url() { return "/api/v1/temporadas/" + temporada + "/notas"; }

    @Test
    void notasDeUnaTemporada() throws Exception {
        long primera = leer(enviar(post(url()), Map.of("texto", "  Pedir los parches en octubre  ")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.texto").value("Pedir los parches en octubre"))
                .andExpect(jsonPath("$.registradoPor").value("secretaria"))
                .andExpect(jsonPath("$.editadoEn").doesNotExist())).get("id").asLong();
        long segunda = leer(enviar(post(url()), Map.of("texto", "Faltaron hábitos infantiles")).andExpect(status().isCreated())).get("id").asLong();

        // La más reciente, primero
        mvc.perform(get(url())).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value(segunda)).andExpect(jsonPath("$[1].id").value(primera));

        enviar(put("/api/v1/notas/" + primera), Map.of("texto", "Pedir los parches en septiembre")).andExpect(status().isOk())
                .andExpect(jsonPath("$.texto").value("Pedir los parches en septiembre"))
                .andExpect(jsonPath("$.editadoEn").exists());

        // Vacía o demasiado larga: error con el motivo
        enviar(post(url()), Map.of("texto", "   ")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail").value("Escribe la nota."));
        enviar(post(url()), Map.of("texto", "x".repeat(10_001))).andExpect(status().isBadRequest());
        enviar(post("/api/v1/temporadas/999999999/notas"), Map.of("texto", "Hola")).andExpect(status().isNotFound());

        mvc.perform(delete("/api/v1/notas/" + segunda)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/notas/" + segunda)).andExpect(status().isNotFound());
        mvc.perform(get(url())).andExpect(jsonPath("$", hasSize(1)));

        // Una temporada con notas se puede borrar: sus notas se van con ella
        mvc.perform(delete("/api/v1/temporadas/" + temporada)).andExpect(status().isNoContent());
        org.assertj.core.api.Assertions.assertThat(
                db.queryForObject("SELECT COUNT(*) FROM temporada_notas WHERE temporada_id = ?", Integer.class, temporada)).isZero();
    }

    @Test
    void soloLosAdministradores() throws Exception {
        mvc.perform(get(url()).with(user("socio").roles("SOCIO"))).andExpect(status().isForbidden());
        mvc.perform(post(url()).with(user("socio").roles("SOCIO")).contentType(MediaType.APPLICATION_JSON).content("{\"texto\":\"x\"}"))
                .andExpect(status().isForbidden());
    }
}
