package es.cofradia.repertorio.administracion;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.MediaType;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:admin;MODE=MySQL;DB_CLOSE_DELAY=-1", "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=", "spring.jpa.hibernate.ddl-auto=create-drop", "spring.flyway.enabled=false", "cofradia.media-dir=target/test-media"})
@AutoConfigureMockMvc
class AdminApiTest {
    // Todas las peticiones como administrador y con token CSRF: este módulo solo es para ADMIN.
    @Autowired WebApplicationContext context;
    MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired SocioRepository socios;
    @Autowired PrestamoRepository prestamos;
    @Autowired AdminService service;
    @Autowired CatalogoRepository catalogos;
    long socio,material,article;
    String token;
    @BeforeEach void setup() throws Exception {
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity())
                .defaultRequest(get("/").with(user("admin").roles("ADMIN")).with(csrf())).build();
        if(catalogos.findByCategoriaOrderByNombreAsc("instrumentos").stream().noneMatch(c->c.nombre.equals("Bombo"))) {
            var bombo=new CatalogoOpcion(); bombo.categoria="instrumentos";bombo.nombre="Bombo";bombo.permiteDesfase=true;catalogos.save(bombo);
        }
        token=UUID.randomUUID().toString();
        socio=create("socios",Map.of("nombre","Ana "+token,"asignaciones",List.of())).get("numeroSocio").asLong();
        article=create("articulos",Map.of("nombre","Tambor "+token,"prefijo","T","requiereFianza",true,"conCodigo",true)).get("id").asLong();
        material=create("materiales",Map.of("articuloId",article,"grupoEdad","Adulto")).get("id").asLong();
    }
    com.fasterxml.jackson.databind.JsonNode create(String kind,Object body) throws Exception {
        var result=mvc.perform(post("/api/v1/"+kind).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isCreated()).andReturn();
        return json.readTree(result.getResponse().getContentAsByteArray());
    }
    Map<String,Object> loan(String date, String returned) {
        Map<String,Object> line=new HashMap<>();line.put("materialId",material);if(returned!=null)line.put("fechaDevolucion",returned);
        Map<String,Object> r=new HashMap<>();r.put("socioId",socio);r.put("fechaPrestamo",date);r.put("lineas",List.of(line));return r;
    }
    @Test void depositAndDerivedStatesAndPartialReturns() throws Exception {
        long second=create("materiales",Map.of("articuloId",article,"grupoEdad","Infantil")).get("id").asLong();
        var r=loan("2026-11-01",null);r.put("lineas",List.of(Map.of("materialId",material),Map.of("materialId",second)));
        var p=create("prestamos",r);assertThat(p.get("fianzaImporte").asDouble()).isEqualTo(40);assertThat(p.get("estado").asText()).isEqualTo("en curso");
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(true));
        r.put("lineas",List.of(Map.of("materialId",material,"fechaDevolucion","2026-11-02"),Map.of("materialId",second)));
        mvc.perform(put("/api/v1/prestamos/"+p.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(r))).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("en curso"));
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(false));
        r.put("lineas",List.of(Map.of("materialId",material,"fechaDevolucion","2026-11-02"),Map.of("materialId",second,"fechaDevolucion","2026-11-03")));
        mvc.perform(put("/api/v1/prestamos/"+p.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(r))).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("devuelto"));
    }
    @Test void reservationAndEditableDeposit() throws Exception {
        var r=loan(null,null);r.put("fianzaImporte",7.50);
        var p=create("prestamos",r);assertThat(p.get("estado").asText()).isEqualTo("reservado");assertThat(p.get("fianzaImporte").asDouble()).isEqualTo(7.5);
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(false));
        create("prestamos",loan("2026-11-01",null));
        mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan("2026-11-02",null)))).andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("otro préstamo")));
    }
    @Test void noDepositArticlesAndManualAmountSurviveEditing() throws Exception {
        mvc.perform(put("/api/v1/articulos/"+article).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Sin fianza "+token,"prefijo","SF","requiereFianza",false)))).andExpect(status().isOk());
        var r=loan("2026-11-01",null); var p=create("prestamos",r);
        assertThat(p.get("fianzaImporte").asDouble()).isZero();
        r.put("fianzaImporte",13.50);
        mvc.perform(put("/api/v1/prestamos/"+p.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(r))).andExpect(status().isOk()).andExpect(jsonPath("$.fianzaImporte").value(13.5));
        r.put("fianzaImporte",null);
        mvc.perform(put("/api/v1/prestamos/"+p.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(r))).andExpect(status().isOk()).andExpect(jsonPath("$.fianzaImporte").isEmpty());
    }
    @Test void simultaneousLoansOnlyOneSucceeds() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var ready=new CountDownLatch(2);var start=new CountDownLatch(1);
        try {
            Callable<Integer> task=()->{ready.countDown();start.await();return mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan("2026-11-01",null)))).andReturn().getResponse().getStatus();};
            var a=pool.submit(task);var b=pool.submit(task);assertThat(ready.await(5,TimeUnit.SECONDS)).isTrue();start.countDown();
            assertThat(List.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
        } finally { pool.shutdownNow(); }
    }
    @Test void damagedAndRetiredPiecesCannotBeLent() throws Exception {
        for(String state:List.of("dañado","baja")) {
            mvc.perform(put("/api/v1/materiales/"+material).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("articuloId",article,"grupoEdad","Adulto","estado",state)))).andExpect(status().isOk());
            mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan(null,null)))).andExpect(status().isConflict());
        }
    }
    @Test void logicalDeleteKeepsHistoryAndRejectsNewLoans() throws Exception {
        var p=create("prestamos",loan("2026-11-01",null));
        mvc.perform(delete("/api/v1/socios/"+socio)).andExpect(status().isNoContent());
        assertThat(socios.findById(socio).orElseThrow().deleted).isTrue();
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/prestamos/"+p.get("id").asLong())).andExpect(status().isOk()).andExpect(jsonPath("$.socioId").value(socio));
        mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan(null,null)))).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/materiales/"+material)).andExpect(status().isConflict());
    }
    @Test void validationAndSeasonUniqueness() throws Exception {
        mvc.perform(post("/api/v1/socios").contentType(MediaType.APPLICATION_JSON).content("{\"nombre\":\"\",\"asignaciones\":[]}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail").exists());
        var a=Map.of("temporada",2026,"instrumento","Bombo","desfase","A");
        mvc.perform(put("/api/v1/socios/"+socio).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Ana","asignaciones",List.of(a,a))))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan("2026-11-03","2026-11-01")))).andExpect(status().isBadRequest());
    }
    @Test void attachmentUploadDownloadDelete() throws Exception {
        var file=new org.springframework.mock.web.MockMultipartFile("file","ficha.pdf","application/pdf","%PDF-1.4 test".getBytes());
        var r=mvc.perform(multipart("/api/v1/socios/"+socio+"/adjuntos").file(file)).andExpect(status().isCreated()).andReturn();
        long id=json.readTree(r.getResponse().getContentAsByteArray()).get("id").asLong();
        mvc.perform(get("/api/v1/adjuntos/"+id)).andExpect(status().isOk()).andExpect(header().string("X-Content-Type-Options","nosniff"));
        mvc.perform(delete("/api/v1/adjuntos/"+id)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/adjuntos/"+id)).andExpect(status().isNotFound());
    }
    @Test void catalogsValidateRenameAndProtectReferences() throws Exception {
        String location="Almacén "+token;
        var option=create("catalogos/ubicaciones",Map.of("nombre",location));
        var body=Map.of("articuloId",article,"grupoEdad","Adulto","ubicacion",location);
        mvc.perform(put("/api/v1/materiales/"+material).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isOk());
        long id=option.get("id").asLong();
        mvc.perform(delete("/api/v1/catalogos/ubicaciones/"+id)).andExpect(status().isConflict());
        String renamed="Local "+token;
        mvc.perform(put("/api/v1/catalogos/ubicaciones/"+id).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre",renamed)))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.ubicacion").value(renamed));
        mvc.perform(post("/api/v1/catalogos/ubicaciones").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre",renamed.toUpperCase())))).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/materiales/"+material).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/materiales/"+material).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("articuloId",article,"grupoEdad","Adulto")))).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/catalogos/ubicaciones/"+id)).andExpect(status().isNoContent());
    }
    @Test void configurableMemberTypesAndInstruments() throws Exception {
        String type="Colaborador "+token; String instrument="Instrumento "+token;
        var t=create("catalogos/tipos-socio",Map.of("nombre",type));
        var i=create("catalogos/instrumentos",Map.of("nombre",instrument,"permiteDesfase",true));
        var body=Map.of("nombre","Ana","tipoSocio",type,"asignaciones",List.of(Map.of("temporada",2026,"instrumento",instrument,"desfase","B")));
        mvc.perform(put("/api/v1/socios/"+socio).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body))).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/catalogos/tipos-socio/"+t.get("id").asLong())).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/catalogos/instrumentos/"+i.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre",instrument,"permiteDesfase",false)))).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/catalogos/tipos-socio/"+t.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Tipo "+token)))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(jsonPath("$.tipoSocio").value("Tipo "+token));
        mvc.perform(put("/api/v1/catalogos/instrumentos/"+i.get("id").asLong()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Renombrado "+token,"permiteDesfase",true)))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(jsonPath("$.asignaciones[0].instrumento").value("Renombrado "+token));
        mvc.perform(put("/api/v1/socios/"+socio).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Ana","tipoSocio","inexistente","asignaciones",List.of())))).andExpect(status().isBadRequest());
    }
    @Test void configExponeLaFianzaPorPieza() throws Exception {
        mvc.perform(get("/api/v1/administracion/config")).andExpect(status().isOk()).andExpect(jsonPath("$.fianzaPorPieza").value(20.0));
    }
}
