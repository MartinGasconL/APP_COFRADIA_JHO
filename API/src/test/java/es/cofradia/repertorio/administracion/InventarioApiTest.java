package es.cofradia.repertorio.administracion;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Historial y existencias de inventario (H2, como AdminApiTest). */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:inventario;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop", "spring.flyway.enabled=false", "cofradia.media-dir=target/test-media"})
class InventarioApiTest {
    @Autowired WebApplicationContext context;
    @Autowired ObjectMapper json;
    MockMvc mvc;
    long escudo;

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("tesorera").roles("ADMIN")).with(csrf())).build();
        escudo = post("/api/v1/articulos", Map.of("nombre", "Escudo " + UUID.randomUUID().toString().substring(0, 6),
                "prefijo", "E", "requiereFianza", false, "grupoEdad", "Infantil", "estado", "nuevo")).get("id").asLong();
    }

    JsonNode post(String url, Object body) throws Exception {
        var r = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)))
                .andExpect(status().isCreated()).andReturn();
        return json.readTree(r.getResponse().getContentAsByteArray());
    }

    JsonNode movimiento(Map<String, Object> body) throws Exception {
        return post("/api/v1/inventario/articulos/" + escudo + "/movimientos", body);
    }

    @Test
    void comprasYVentasCalculanExistenciasEHistorial() throws Exception {
        movimiento(Map.of("tipo", "COMPRA", "fecha", "2026-02-10", "cantidad", 20, "importeUnitario", 18.5, "contraparte", "Bordados del Huerto"));
        var venta = movimiento(Map.of("tipo", "VENTA", "fecha", "2026-03-01", "cantidad", 1, "importeUnitario", 25, "contraparte", "María Isabel"));
        assertThat(venta.get("contraparte").asText()).isEqualTo("María Isabel");
        assertThat(venta.get("registradoPor").asText()).isEqualTo("tesorera");

        mvc.perform(get("/api/v1/inventario/articulos/" + escudo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articulo.existencias").value(19))
                .andExpect(jsonPath("$.totalCompras").value(370.0))
                .andExpect(jsonPath("$.totalVentas").value(25.0))
                .andExpect(jsonPath("$.eventos[0].tipo").value("VENTA"))
                .andExpect(jsonPath("$.eventos[1].tipo").value("COMPRA"))
                .andExpect(jsonPath("$.eventos[1].importeTotal").value(370.0));
        JsonNode resumen = json.readTree(mvc.perform(get("/api/v1/inventario/articulos")).andReturn().getResponse().getContentAsByteArray());
        JsonNode fila = null;
        for (JsonNode n : resumen) if (n.get("id").asLong() == escudo) fila = n;
        assertThat(fila).isNotNull();
        assertThat(fila.get("existencias").asInt()).isEqualTo(19);
        assertThat(fila.get("grupoEdad").asText()).isEqualTo("Infantil");
        assertThat(fila.get("estado").asText()).isEqualTo("nuevo");
        assertThat(fila.get("ultimoMovimiento").asText()).isEqualTo("2026-03-01");
    }

    @Test
    void noSeVendeMasDeLoQueHayYLaVentaNecesitaComprador() throws Exception {
        movimiento(Map.of("tipo", "COMPRA", "cantidad", 2));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/inventario/articulos/" + escudo + "/movimientos")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tipo\":\"VENTA\",\"cantidad\":3,\"contraparte\":\"Ana\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("No hay existencias suficientes: quedan 2."));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/inventario/articulos/" + escudo + "/movimientos")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tipo\":\"VENTA\",\"cantidad\":1}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void borrarUnMovimientoNoPuedeDejarExistenciasNegativas() throws Exception {
        long compra = movimiento(Map.of("tipo", "COMPRA", "cantidad", 3)).get("movimientoId").asLong();
        long baja = movimiento(Map.of("tipo", "BAJA", "cantidad", 2, "notas", "Rotos en la procesión")).get("movimientoId").asLong();
        mvc.perform(delete("/api/v1/inventario/movimientos/" + compra)).andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/inventario/movimientos/" + baja)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/inventario/articulos/" + escudo)).andExpect(jsonPath("$.articulo.existencias").value(3));
    }

    @Test
    void unaUnidadConCodigoGuardaSuAltaSusCambiosYSusPrestamos() throws Exception {
        long tambor = post("/api/v1/articulos", Map.of("nombre", "Tambor " + UUID.randomUUID().toString().substring(0, 6),
                "prefijo", "T", "requiereFianza", false, "conCodigo", true)).get("id").asLong();
        long socio = post("/api/v1/socios", Map.of("nombre", "Lucía", "apellidos", "Prueba", "asignaciones", List.of())).get("numeroSocio").asLong();
        JsonNode unidad = post("/api/v1/materiales", Map.of("articuloId", tambor, "grupoEdad", "Adulto", "estado", "bueno"));
        long id = unidad.get("id").asLong();
        String codigo = unidad.get("identificador").asText();
        mvc.perform(put("/api/v1/materiales/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("articuloId", tambor, "grupoEdad", "Adulto", "estado", "regular", "talla", "M"))))
                .andExpect(status().isOk());
        Map<String, Object> linea = new HashMap<>(Map.of("materialId", id, "fechaDevolucion", "2026-04-20"));
        post("/api/v1/prestamos", Map.of("socioId", socio, "fechaPrestamo", "2026-04-01", "lineas", List.of(linea)));

        JsonNode h = json.readTree(mvc.perform(get("/api/v1/inventario/unidades/" + id)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray());
        assertThat(h.get("articulo").asText()).startsWith("Tambor");
        assertThat(h.get("unidad").get("identificador").asText()).isEqualTo(codigo);
        List<String> tipos = new java.util.ArrayList<>();
        for (JsonNode e : h.get("eventos")) tipos.add(e.get("tipo").asText());
        assertThat(tipos).containsExactlyInAnyOrder("ALTA", "CAMBIO", "PRESTAMO", "DEVOLUCION");
        for (JsonNode e : h.get("eventos")) {
            if (e.get("tipo").asText().equals("CAMBIO")) {
                assertThat(e.get("notas").asText()).isEqualTo("Talla: — → M; Estado: bueno → regular");
                assertThat(e.get("registradoPor").asText()).isEqualTo("tesorera");
            }
            if (e.get("tipo").asText().equals("PRESTAMO")) assertThat(e.get("contraparte").asText()).isEqualTo("Lucía Prueba");
        }

        // Un artículo con código no lleva compras/ventas ni puede dejar de llevar código mientras tenga unidades
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/inventario/articulos/" + tambor + "/movimientos")
                .contentType(MediaType.APPLICATION_JSON).content("{\"tipo\":\"COMPRA\",\"cantidad\":1}")).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/articulos/" + tambor).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Tambor x\",\"prefijo\":\"T\",\"requiereFianza\":false,\"conCodigo\":false}")).andExpect(status().isConflict());
        // Y uno sin código no admite unidades
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/materiales")
                .contentType(MediaType.APPLICATION_JSON).content("{\"articuloId\":" + escudo + ",\"grupoEdad\":\"Adulto\"}")).andExpect(status().isConflict());
    }
}
