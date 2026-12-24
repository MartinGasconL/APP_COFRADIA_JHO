package es.cofradia.repertorio.song;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class PartesApiTest {
    @Autowired WebApplicationContext context;
    @Autowired ObjectMapper json;
    MockMvc mvc;

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("secretaria").roles("ADMIN")).with(csrf())).build();
    }

    @Test
    void decimalesYJefesEnLosFragmentos() throws Exception {
        var tambor = Map.of("type", "TAMBOR", "startSeconds", 1.25, "endSeconds", 8.5, "jefeTambores", true, "jefeBombos", true);
        var bombo = Map.of("type", "BOMBO", "startSeconds", 2.5, "endSeconds", 8.75);
        var parte = Map.of("title", "Llamada", "startSeconds", 1.25, "endSeconds", 8.75, "color", "#910000",
                "tracks", List.of(tambor, bombo));
        var cancion = Map.of("title", "Prueba de partes", "bpm", 90, "durationSeconds", 60, "draft", true,
                "sections", List.of(parte));
        var r = mvc.perform(post("/api/v1/songs").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(cancion)))
                .andExpect(status().isCreated()).andReturn();
        long id = json.readTree(r.getResponse().getContentAsString()).get("id").asLong();
        try {
            mvc.perform(get("/api/v1/songs/" + id))
                    .andExpect(jsonPath("$.sections[0].startSeconds").value(1.25))
                    .andExpect(jsonPath("$.sections[0].endSeconds").value(8.75))
                    .andExpect(jsonPath("$.sections[0].tracks[?(@.type=='TAMBOR')].startSeconds").value(1.25))
                    .andExpect(jsonPath("$.sections[0].tracks[?(@.type=='TAMBOR')].jefeTambores").value(true))
                    .andExpect(jsonPath("$.sections[0].tracks[?(@.type=='TAMBOR')].jefeBombos").value(true))
                    .andExpect(jsonPath("$.sections[0].tracks[?(@.type=='BOMBO')].jefeTambores").value(false))
                    .andExpect(jsonPath("$.sections[0].tracks[?(@.type=='BOMBO')].jefeBombos").value(false));
        } finally {
            mvc.perform(delete("/api/v1/songs/" + id)).andExpect(status().isNoContent());
        }
    }
}
