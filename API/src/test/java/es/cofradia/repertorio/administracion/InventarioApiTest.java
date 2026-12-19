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
                "prefijo", "E", "requiereFianza", false, "grupoEdad", "Infantil", "estado", "disponible")).get("id").asLong();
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
        assertThat(fila.get("estado").asText()).isEqualTo("disponible");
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
        JsonNode unidad = post("/api/v1/materiales", Map.of("articuloId", tambor, "grupoEdad", "Adulto", "estado", "roto"));
        long id = unidad.get("id").asLong();
        String codigo = unidad.get("identificador").asText();
        mvc.perform(put("/api/v1/materiales/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(Map.of("articuloId", tambor, "grupoEdad", "Adulto", "estado", "disponible", "talla", "M"))))
                .andExpect(status().isOk());
        long prestamo = post("/api/v1/prestamos", Map.of("socioId", socio, "lineas", List.of(Map.of("materialId", id)))).get("id").asLong();
        for (var hito : List.of(Map.of("tipo", "ENTREGA", "fecha", "2026-04-01", "texto", "Bien"), Map.of("tipo", "DEVOLUCION", "fecha", "2026-04-20", "texto", "Bien"))) {
            mvc.perform(multipart("/api/v1/prestamos/" + prestamo + "/hitos")
                    .file(new org.springframework.mock.web.MockMultipartFile("datos", "", "application/json", json.writeValueAsBytes(hito)))
                    .file(new org.springframework.mock.web.MockMultipartFile("fotos", "f.jpg", "image/jpeg", new byte[]{1, 2}))).andExpect(status().isCreated());
        }

        JsonNode h = json.readTree(mvc.perform(get("/api/v1/inventario/unidades/" + id)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray());
        assertThat(h.get("articulo").asText()).startsWith("Tambor");
        assertThat(h.get("unidad").get("identificador").asText()).isEqualTo(codigo);
        List<String> tipos = new java.util.ArrayList<>();
        for (JsonNode e : h.get("eventos")) tipos.add(e.get("tipo").asText());
        assertThat(tipos).containsExactlyInAnyOrder("ALTA", "CAMBIO", "PRESTAMO", "DEVOLUCION");
        for (JsonNode e : h.get("eventos")) {
            if (e.get("tipo").asText().equals("CAMBIO")) {
                assertThat(e.get("notas").asText()).isEqualTo("Talla: — → M; Estado: roto → disponible");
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

    JsonNode actualizar(String url, Object body) throws Exception {
        var r = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(url)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(r.getResponse().getContentAsByteArray());
    }

    void rechaza(Map<String, Object> body, int codigo, String detalle) throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/inventario/articulos/" + escudo + "/movimientos")
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)))
                .andExpect(status().is(codigo)).andExpect(jsonPath("$.detail").value(detalle));
    }

    @Test
    void lasExistenciasSeRepartenPorUbicacionYSeMueveUnaCantidad() throws Exception {
        String sufijo = UUID.randomUUID().toString().substring(0, 6), martin = "Martín " + sufijo, rebeca = "Rebeca " + sufijo;
        long martinId = post("/api/v1/catalogos/ubicaciones", Map.of("nombre", martin)).get("id").asLong();
        long rebecaId = post("/api/v1/catalogos/ubicaciones", Map.of("nombre", rebeca)).get("id").asLong();

        // Siete escudos en Martín; dos pasan a Rebeca. Sigue siendo un solo artículo con siete.
        long compra = movimiento(Map.of("tipo", "COMPRA", "cantidad", 7, "importeUnitario", 18, "ubicacion", martin)).get("movimientoId").asLong();
        JsonNode cambio = movimiento(Map.of("tipo", "TRASLADO", "cantidad", 2, "ubicacion", martin, "ubicacionDestino", rebeca));
        assertThat(cambio.get("ubicacion").asText()).isEqualTo(martin);
        assertThat(cambio.get("ubicacionDestino").asText()).isEqualTo(rebeca);
        assertThat(cambio.get("registradoPor").asText()).isEqualTo("tesorera");
        mvc.perform(get("/api/v1/inventario/articulos/" + escudo))
                .andExpect(jsonPath("$.articulo.existencias").value(7))
                .andExpect(jsonPath("$.totalCompras").value(126.0))
                .andExpect(jsonPath("$.articulo.ubicaciones.length()").value(2))
                .andExpect(jsonPath("$.articulo.ubicaciones[0].ubicacion").value(martin))
                .andExpect(jsonPath("$.articulo.ubicaciones[0].cantidad").value(5))
                .andExpect(jsonPath("$.articulo.ubicaciones[1].ubicacion").value(rebeca))
                .andExpect(jsonPath("$.articulo.ubicaciones[1].cantidad").value(2));

        // No se mueve ni se vende más de lo que hay en cada sitio, aunque en total sí haya.
        rechaza(Map.of("tipo", "TRASLADO", "cantidad", 6, "ubicacion", martin, "ubicacionDestino", rebeca), 409,
                "No hay tantas existencias en «" + martin + "»: hay 5.");
        rechaza(Map.of("tipo", "VENTA", "cantidad", 3, "contraparte", "Ana", "ubicacion", rebeca), 409,
                "No hay tantas existencias en «" + rebeca + "»: hay 2.");
        rechaza(Map.of("tipo", "TRASLADO", "cantidad", 1, "ubicacion", martin, "ubicacionDestino", martin), 400,
                "El origen y el destino son la misma ubicación.");
        rechaza(Map.of("tipo", "TRASLADO", "cantidad", 1, "ubicacion", martin), 400, "Indica a qué ubicación se mueve.");
        // Borrar la compra dejaría Martín en negativo.
        mvc.perform(delete("/api/v1/inventario/movimientos/" + compra)).andExpect(status().isConflict());

        // Vender los dos de Rebeca la deja vacía: entonces sí se puede borrar la ubicación, pero no la de Martín.
        mvc.perform(delete("/api/v1/catalogos/ubicaciones/" + rebecaId)).andExpect(status().isConflict());
        movimiento(Map.of("tipo", "VENTA", "cantidad", 2, "contraparte", "Ana", "ubicacion", rebeca));
        mvc.perform(delete("/api/v1/catalogos/ubicaciones/" + rebecaId)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/catalogos/ubicaciones/" + martinId)).andExpect(status().isConflict());

        // Renombrar una ubicación no pierde sus existencias.
        actualizar("/api/v1/catalogos/ubicaciones/" + martinId, Map.of("nombre", "Local M " + sufijo));
        mvc.perform(get("/api/v1/inventario/articulos/" + escudo))
                .andExpect(jsonPath("$.articulo.ubicaciones.length()").value(1))
                .andExpect(jsonPath("$.articulo.ubicaciones[0].ubicacion").value("Local M " + sufijo))
                .andExpect(jsonPath("$.articulo.ubicaciones[0].cantidad").value(5));
    }

    @Test
    void laUbicacionDeUnaUnidadDejaRastro() throws Exception {
        String sufijo = UUID.randomUUID().toString().substring(0, 6);
        long almacen = post("/api/v1/catalogos/ubicaciones", Map.of("nombre", "Almacén " + sufijo)).get("id").asLong();
        String casa = post("/api/v1/catalogos/ubicaciones", Map.of("nombre", "Casa " + sufijo)).get("nombre").asText();

        // Unidad con código: alta sin ubicación (sin rastro), luego dos ubicaciones y quitarla.
        long tambor = post("/api/v1/articulos", Map.of("nombre", "Tambor U " + sufijo, "prefijo", "T",
                "requiereFianza", false, "conCodigo", true)).get("id").asLong();
        Map<String, Object> unidad = new HashMap<>(Map.of("articuloId", tambor, "grupoEdad", "Adulto"));
        long id = post("/api/v1/materiales", unidad).get("id").asLong();
        unidad.put("ubicacion", "Almacén " + sufijo);
        actualizar("/api/v1/materiales/" + id, unidad);
        unidad.put("talla", "M"); // un cambio que no es de ubicación no deja tramo nuevo
        actualizar("/api/v1/materiales/" + id, unidad);
        unidad.put("ubicacion", casa);
        actualizar("/api/v1/materiales/" + id, unidad);
        unidad.put("ubicacion", "");
        actualizar("/api/v1/materiales/" + id, unidad);
        mvc.perform(get("/api/v1/inventario/unidades/" + id))
                .andExpect(jsonPath("$.ubicaciones.length()").value(3))
                .andExpect(jsonPath("$.ubicaciones[0].ubicacion").doesNotExist())
                .andExpect(jsonPath("$.ubicaciones[1].ubicacion").value(casa))
                .andExpect(jsonPath("$.ubicaciones[2].ubicacion").value("Almacén " + sufijo));

        // Renombrar la ubicación actualiza el rastro.
        actualizar("/api/v1/catalogos/ubicaciones/" + almacen, Map.of("nombre", "Local " + sufijo));
        mvc.perform(get("/api/v1/inventario/unidades/" + id))
                .andExpect(jsonPath("$.ubicaciones[2].ubicacion").value("Local " + sufijo));
    }

    @Test
    void lasFotosSonDelArticuloSoloImagenesYSeBorranConEl() throws Exception {
        var foto = new org.springframework.mock.web.MockMultipartFile("file", "escudo.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, 1, 2});
        var r = mvc.perform(multipart("/api/v1/articulos/" + escudo + "/adjuntos").file(foto))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.tipo").value("image/jpeg")).andReturn();
        long id = json.readTree(r.getResponse().getContentAsByteArray()).get("id").asLong();
        mvc.perform(get("/api/v1/articulos/" + escudo + "/adjuntos"))
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].nombre").value("escudo.jpg"));
        mvc.perform(get("/api/v1/adjuntos/" + id)).andExpect(status().isOk());

        var pdf = new org.springframework.mock.web.MockMultipartFile("file", "factura.pdf", "application/pdf", "%PDF-1.4".getBytes());
        mvc.perform(multipart("/api/v1/articulos/" + escudo + "/adjuntos").file(pdf)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/articulos/999999/adjuntos")).andExpect(status().isNotFound());

        // Al borrar el artículo se van sus fotos.
        mvc.perform(delete("/api/v1/articulos/" + escudo)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/adjuntos/" + id)).andExpect(status().isNotFound());
    }
}
