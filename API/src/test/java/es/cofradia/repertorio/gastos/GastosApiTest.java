package es.cofradia.repertorio.gastos;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.startsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Gastos y abonos de una temporada contra MySQL (Flyway V22). */
@SpringBootTest(properties = "cofradia.media-dir=target/test-media")
class GastosApiTest {
    @Autowired WebApplicationContext context;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    MockMvc mvc;
    long temporada;

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("tesorera").roles("ADMIN")).with(csrf())).build();
        int anio = 1900;
        while (db.queryForObject("SELECT COUNT(*) FROM temporadas WHERE anio = ?", Integer.class, anio) > 0) anio++;
        temporada = leer(enviar(post("/api/v1/temporadas"), Map.of("anio", anio, "fechaInicio", anio + "-01-01",
                "fechaFin", anio + "-12-31")).andExpect(status().isCreated())).get("id").asLong();
    }

    ResultActions enviar(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder r, Object body) throws Exception {
        return mvc.perform(r.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)));
    }

    JsonNode leer(ResultActions r) throws Exception { return json.readTree(r.andReturn().getResponse().getContentAsByteArray()); }

    Map<String, Object> gasto(Object... cambios) {
        Map<String, Object> g = new HashMap<>(Map.of("tipo", "GASTO", "fecha", "2026-12-01", "titulo", "Parches de bombo",
                "descripcion", "Dos parches", "importe", 45.9, "formaPago", "TRANSFERENCIA", "contraparte", "Un particular"));
        for (int i = 0; i < cambios.length; i += 2) g.put((String) cambios[i], cambios[i + 1]);
        return g;
    }

    String url() { return "/api/v1/temporadas/" + temporada + "/apuntes"; }

    @Test
    void gastosYAbonosConSusJustificantes() throws Exception {
        long socio = leer(enviar(post("/api/v1/socios"), Map.of("nombre", "Rebeca", "apellidos", "Prueba", "asignaciones", List.of()))).get("numeroSocio").asLong();
        long gasto = leer(enviar(post(url()), gasto()).andExpect(status().isCreated())
                .andExpect(jsonPath("$.registradoPor").value("tesorera"))).get("id").asLong();
        enviar(post(url()), gasto("tipo", "ABONO", "titulo", "Cuota", "importe", 30, "formaPago", "EFECTIVO",
                "socioId", socio, "contraparte", null, "fecha", "2026-12-05")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.socioNombre").value("Rebeca Prueba"));

        // Factura en PDF y foto del tique en el mismo gasto; se pueden abrir en el navegador.
        var pdf = new MockMultipartFile("file", "factura.pdf", "application/pdf", "%PDF-1.4".getBytes());
        var foto = new MockMultipartFile("file", "tique.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, 1});
        long adjunto = leer(mvc.perform(multipart("/api/v1/apuntes/" + gasto + "/adjuntos").file(pdf)).andExpect(status().isCreated())).get("id").asLong();
        mvc.perform(multipart("/api/v1/apuntes/" + gasto + "/adjuntos").file(foto)).andExpect(status().isCreated());
        mvc.perform(get("/api/v1/adjuntos/" + adjunto + "?ver=true")).andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf")).andExpect(header().string("Content-Disposition", startsWith("inline")));
        mvc.perform(get("/api/v1/adjuntos/" + adjunto)).andExpect(header().string("Content-Disposition", startsWith("attachment")));

        mvc.perform(get(url())).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].titulo").value("Cuota")) // más reciente primero
                .andExpect(jsonPath("$[1].importe").value(45.9))
                .andExpect(jsonPath("$[1].adjuntos.length()").value(2))
                .andExpect(jsonPath("$[1].adjuntos[0].nombre").value("factura.pdf"))
                .andExpect(jsonPath("$[1].adjuntos[0].ruta").doesNotExist());

        enviar(put("/api/v1/apuntes/" + gasto), gasto("importe", 50.25)).andExpect(status().isOk())
                .andExpect(jsonPath("$.importe").value(50.25)).andExpect(jsonPath("$.adjuntos.length()").value(2));

        // Una temporada con cuentas no se borra; un gasto se lleva sus justificantes.
        mvc.perform(delete("/api/v1/temporadas/" + temporada)).andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/apuntes/" + gasto)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/adjuntos/" + adjunto)).andExpect(status().isNotFound());
        mvc.perform(get(url())).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void estadoYQuienLoHizo() throws Exception {
        long socio = leer(enviar(post("/api/v1/socios"), Map.of("nombre", "Teresa", "apellidos", "Prueba", "asignaciones", List.of()))).get("numeroSocio").asLong();
        // Sin estado: pagado. Sin quién lo hizo: vale, salvo si es un adelanto.
        enviar(post(url()), gasto()).andExpect(status().isCreated()).andExpect(jsonPath("$.estado").value("PAGADO"))
                .andExpect(jsonPath("$.hechoPorSocioId").doesNotExist());
        enviar(post(url()), gasto("estado", "ADELANTADO")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Indica quién lo adelantó, para saber a quién devolvérselo."));
        long adelanto = leer(enviar(post(url()), gasto("estado", "ADELANTADO", "hechoPorSocioId", socio)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.hechoPorNombre").value("Teresa Prueba"))).get("id").asLong();
        enviar(post(url()), gasto("estado", "PENDIENTE_CARGO", "hechoPor", "  Jaime  ")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.hechoPor").value("Jaime"));
        enviar(post(url()), gasto("estado", "PENDIENTE_PAGO", "hechoPorSocioId", socio, "hechoPor", "Jaime")).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("estado", "OTRO")).andExpect(status().isBadRequest());
        // Al devolverle el dinero pasa a pagado y sigue constando quién lo adelantó
        enviar(put("/api/v1/apuntes/" + adelanto), gasto("estado", "PAGADO", "hechoPorSocioId", socio)).andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGADO")).andExpect(jsonPath("$.hechoPorSocioId").value(socio));
        // Un abono siempre está pagado y no lleva quién lo hizo
        enviar(post(url()), gasto("tipo", "ABONO", "estado", "PENDIENTE_PAGO", "hechoPor", "Jaime")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("PAGADO")).andExpect(jsonPath("$.hechoPor").doesNotExist());
    }

    @Test
    void quienPagaOCobraEsUnSocioUnComercioOTextoLibre() throws Exception {
        String nombre = "Música " + System.nanoTime();
        long comercio = leer(enviar(post("/api/v1/catalogos/comercios"), Map.of("nombre", nombre)).andExpect(status().isCreated())).get("id").asLong();
        enviar(post(url()), gasto("contraparte", null, "comercio", nombre)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.comercio").value(nombre));
        enviar(post(url()), gasto("tipo", "ABONO", "contraparte", "Ayuntamiento")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.contraparte").value("Ayuntamiento"));
        // Ni ninguno, ni dos, ni un comercio que no está en el catálogo.
        enviar(post(url()), gasto("contraparte", null)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Indica a quién se ha pagado: un socio, un comercio u otro."));
        enviar(post(url()), gasto("comercio", nombre)).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("contraparte", null, "comercio", "No existe")).andExpect(status().isBadRequest());
        // En uso no se borra; al renombrarlo cambian sus apuntes.
        mvc.perform(delete("/api/v1/catalogos/comercios/" + comercio)).andExpect(status().isConflict());
        enviar(put("/api/v1/catalogos/comercios/" + comercio), Map.of("nombre", nombre + " SL")).andExpect(status().isOk());
        mvc.perform(get(url())).andExpect(jsonPath("$[1].comercio").value(nombre + " SL"));
    }

    @Test
    void validacionesYSoloAdmin() throws Exception {
        enviar(post(url()), gasto("importe", 0)).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("importe", -5)).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("importe", 1.234)).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("titulo", "  ")).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("formaPago", null)).andExpect(status().isBadRequest());
        enviar(post(url()), gasto("tipo", "ABONO", "contraparte", null, "socioId", 999999)).andExpect(status().isBadRequest());
        enviar(post("/api/v1/temporadas/999999/apuntes"), gasto()).andExpect(status().isNotFound());

        long id = leer(enviar(post(url()), gasto())).get("id").asLong();
        mvc.perform(get(url()).with(user("ana").roles("SOCIO"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/apuntes/" + id + "/adjuntos").with(user("ana").roles("SOCIO"))).andExpect(status().isForbidden());
    }
}
