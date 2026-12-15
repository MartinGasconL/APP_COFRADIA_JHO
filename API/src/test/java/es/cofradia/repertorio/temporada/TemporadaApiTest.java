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
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Temporadas y matrices de ensayos contra MySQL (Flyway V19). */
@SpringBootTest
class TemporadaApiTest {
    @Autowired WebApplicationContext context;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    MockMvc mvc;
    int anio;
    long socio, otroSocio, cancion;

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("admin").roles("ADMIN")).with(csrf())).build();
        anio = ThreadLocalRandom.current().nextInt(2300, 9000) % 300 + 1900; // año libre en cada prueba
        while (db.queryForObject("SELECT COUNT(*) FROM temporadas WHERE anio = ?", Integer.class, anio) > 0) anio++;
        socio = crearSocio("Ana", anio);
        otroSocio = crearSocio("Sin asignar", anio - 1);
        db.update("INSERT INTO songs(title, description, bpm, duration_seconds) VALUES ('Marcha de prueba', '', 90, 60)");
        cancion = db.queryForObject("SELECT MAX(id) FROM songs", Long.class);
    }

    long crearSocio(String nombre, int temporada) throws Exception {
        var r = mvc.perform(post("/api/v1/socios").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(
                Map.of("nombre", nombre, "asignaciones", List.of(Map.of("temporada", temporada, "instrumento", "Tambor"))))))
                .andExpect(status().isCreated()).andReturn();
        return json.readTree(r.getResponse().getContentAsByteArray()).get("numeroSocio").asLong();
    }

    ResultActions guardar(Long id, List<String> dias) throws Exception {
        var body = json.writeValueAsBytes(Map.of("anio", anio, "fechaInicio", anio + "-01-01", "fechaFin", anio + "-12-31",
                "dias", dias, "canciones", List.of(cancion)));
        return mvc.perform((id == null ? post("/api/v1/temporadas") : put("/api/v1/temporadas/" + id))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void temporadaConSusEnsayosYMarcas() throws Exception {
        String d1 = anio + "-02-07", d2 = anio + "-02-14";
        JsonNode t = json.readTree(guardar(null, List.of(d1, d2)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsByteArray());
        long id = t.get("id").asLong();
        assertThat(t.get("dias")).hasSize(2);

        // Histórico: número de socios asignados a esa temporada
        JsonNode lista = json.readTree(mvc.perform(get("/api/v1/temporadas")).andReturn().getResponse().getContentAsByteArray());
        JsonNode fila = null;
        for (JsonNode n : lista) if (n.get("id").asLong() == id) fila = n;
        assertThat(fila.get("socios").asInt()).isEqualTo(1);

        // Asistencia: filas = socios asignados; marcar y desmarcar
        mvc.perform(get("/api/v1/temporadas/" + id + "/asistencia"))
                .andExpect(jsonPath("$.filas.length()").value(1))
                .andExpect(jsonPath("$.filas[0].id").value(socio))
                .andExpect(jsonPath("$.filas[0].detalle").value("Tambor"));
        marca("asistencia", id, socio, d1, true).andExpect(status().isNoContent());
        marca("asistencia", id, socio, d2, true).andExpect(status().isNoContent());
        marca("asistencia", id, otroSocio, d1, true).andExpect(status().isBadRequest());
        marca("asistencia", id, socio, anio + "-03-01", true).andExpect(status().isBadRequest());
        marca("canciones", id, cancion, d1, true).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/temporadas/" + id + "/canciones"))
                .andExpect(jsonPath("$.filas[0].nombre").value("Marcha de prueba"))
                .andExpect(jsonPath("$.marcas.length()").value(1));

        // Quitar un día no borra las marcas de los demás
        guardar(id, List.of(d1)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/temporadas/" + id + "/asistencia"))
                .andExpect(jsonPath("$.dias.length()").value(1))
                .andExpect(jsonPath("$.marcas.length()").value(1))
                .andExpect(jsonPath("$.marcas[0].fecha").value(d1));
    }

    @Test
    void validaciones() throws Exception {
        guardar(null, List.of((anio + 1) + "-01-10")).andExpect(status().isBadRequest());
        guardar(null, List.of()).andExpect(status().isCreated());
        guardar(null, List.of()).andExpect(status().isConflict());
    }

    ResultActions marca(String tipo, long id, long fila, String fecha, boolean marcada) throws Exception {
        return mvc.perform(put("/api/v1/temporadas/" + id + "/" + tipo).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("id", fila, "fecha", fecha, "marcada", marcada))));
    }

    @Test
    void elPrestamoEsDeUnaTemporadaYEstaNoSeBorra() throws Exception {
        long id = json.readTree(guardar(null, List.of()).andReturn().getResponse().getContentAsByteArray()).get("id").asLong();
        long articulo = db.queryForObject("SELECT MIN(id) FROM articulos", Long.class);
        db.update("INSERT INTO materiales(identificador, articulo_id, grupo_edad) VALUES (?, ?, 'Adulto')", "P" + id + anio, articulo);
        long pieza = db.queryForObject("SELECT MAX(id) FROM materiales", Long.class);
        mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(
                Map.of("socioId", socio, "temporadaId", id, "lineas", List.of(Map.of("materialId", pieza))))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.temporadaId").value(id));
        mvc.perform(delete("/api/v1/temporadas/" + id)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("La temporada tiene préstamos registrados y no se puede borrar."));
    }
}
