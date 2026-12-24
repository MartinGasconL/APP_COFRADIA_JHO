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
    Map<String,Object> loan() {
        Map<String,Object> r=new HashMap<>();r.put("socioId",socio);r.put("lineas",List.of(Map.of("materialId",material)));return r;
    }
    /** Registra un hito con su foto; piezas vacío = todas las pendientes. */
    org.springframework.test.web.servlet.ResultActions hito(long prestamo,String tipo,String fecha,Long... piezas) throws Exception {
        var datos=new org.springframework.mock.web.MockMultipartFile("datos","","application/json",json.writeValueAsBytes(Map.of("tipo",tipo,"fecha",fecha,"texto","En buen estado","piezas",List.of(piezas))));
        var foto=new org.springframework.mock.web.MockMultipartFile("fotos","estado.jpg","image/jpeg",new byte[]{(byte)0xFF,(byte)0xD8,1});
        return mvc.perform(multipart("/api/v1/prestamos/"+prestamo+"/hitos").file(datos).file(foto));
    }
    org.springframework.test.web.servlet.ResultActions editar(long id,Object body) throws Exception {
        return mvc.perform(put("/api/v1/prestamos/"+id).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(body)));
    }
    org.springframework.test.web.servlet.ResultActions ver(long id) throws Exception { return mvc.perform(get("/api/v1/prestamos/"+id)); }
    @Test void depositAndDerivedStatesAndPartialReturns() throws Exception {
        long second=create("materiales",Map.of("articuloId",article,"grupoEdad","Infantil")).get("id").asLong();
        var r=loan();r.put("lineas",List.of(Map.of("materialId",material),Map.of("materialId",second)));
        var p=create("prestamos",r);long id=p.get("id").asLong();
        assertThat(p.get("fianzaImporte").asDouble()).isEqualTo(40);assertThat(p.get("estado").asText()).isEqualTo("reservado");
        hito(id,"ENTREGA","2026-11-01").andExpect(status().isCreated()).andExpect(jsonPath("$.piezas.length()").value(2));
        ver(id).andExpect(jsonPath("$.estado").value("en curso")).andExpect(jsonPath("$.fechaPrestamo").value("2026-11-01"));
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(true));
        hito(id,"DEVOLUCION","2026-11-02",material).andExpect(status().isCreated());
        ver(id).andExpect(jsonPath("$.estado").value("en curso"));
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(false));
        hito(id,"DEVOLUCION","2026-11-03").andExpect(status().isCreated()).andExpect(jsonPath("$.piezas[0].id").value(second));
        ver(id).andExpect(jsonPath("$.estado").value("devuelto"));
        hito(id,"DEVOLUCION","2026-11-04").andExpect(status().isConflict());
    }
    @Test void reservationAndEditableDeposit() throws Exception {
        var r=loan();r.put("fianzaImporte",7.50);
        var p=create("prestamos",r);assertThat(p.get("estado").asText()).isEqualTo("reservado");assertThat(p.get("fianzaImporte").asDouble()).isEqualTo(7.5);
        mvc.perform(get("/api/v1/materiales/"+material)).andExpect(jsonPath("$.prestado").value(false));
        long otro=create("prestamos",loan()).get("id").asLong();
        hito(otro,"ENTREGA","2026-11-01").andExpect(status().isCreated());
        hito(p.get("id").asLong(),"ENTREGA","2026-11-02").andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("otro préstamo")));
    }
    @Test void noDepositArticlesAndManualAmountSurviveEditing() throws Exception {
        mvc.perform(put("/api/v1/articulos/"+article).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Sin fianza "+token,"prefijo","SF","requiereFianza",false)))).andExpect(status().isOk());
        var r=loan(); var p=create("prestamos",r);long id=p.get("id").asLong();
        assertThat(p.get("fianzaImporte").asDouble()).isZero();
        hito(id,"ENTREGA","2026-11-01").andExpect(status().isCreated());
        r.put("fianzaImporte",13.50);
        // Editar los datos no pierde la entrega ya registrada.
        editar(id,r).andExpect(status().isOk()).andExpect(jsonPath("$.fianzaImporte").value(13.5)).andExpect(jsonPath("$.estado").value("en curso"));
        r.put("fianzaImporte",null);
        editar(id,r).andExpect(status().isOk()).andExpect(jsonPath("$.fianzaImporte").isEmpty());
        // Una pieza entregada no se puede quitar sin deshacer su entrega.
        long otra=create("materiales",Map.of("articuloId",article,"grupoEdad","Adulto")).get("id").asLong();
        r.put("lineas",List.of(Map.of("materialId",otra)));
        editar(id,r).andExpect(status().isConflict());
    }
    @Test void hitosConTextoFotosFianzaYDeshacer() throws Exception {
        long id=create("prestamos",loan()).get("id").asLong();
        String url="/api/v1/prestamos/"+id+"/hitos";
        java.util.function.Function<Map<String,Object>,org.springframework.mock.web.MockMultipartFile> datos=m->{
            try { return new org.springframework.mock.web.MockMultipartFile("datos","","application/json",json.writeValueAsBytes(m)); } catch(Exception e) { throw new RuntimeException(e); }
        };
        var foto=new org.springframework.mock.web.MockMultipartFile("fotos","golpe.jpg","image/jpeg",new byte[]{(byte)0xFF,(byte)0xD8,1});
        var pdf=new org.springframework.mock.web.MockMultipartFile("fotos","hoja.pdf","application/pdf","%PDF".getBytes());
        // La entrega necesita el texto y una foto (no vale otro archivo); si falla no queda registrada.
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","ENTREGA","fecha","2026-11-01","texto"," "))).file(foto)).andExpect(status().isBadRequest());
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","ENTREGA","fecha","2026-11-01","texto","Bien")))).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("Añade al menos una foto del estado del material."));
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","ENTREGA","fecha","2026-11-01","texto","Bien"))).file(pdf)).andExpect(status().isBadRequest());
        ver(id).andExpect(jsonPath("$.estado").value("reservado"));

        long entrega=json.readTree(mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","ENTREGA","fecha","2026-11-01","texto","Un golpe en el aro"))).file(foto))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.fotos[0].nombre").value("golpe.jpg")).andReturn().getResponse().getContentAsByteArray()).get("id").asLong();
        long fianza=json.readTree(mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","FIANZA_PAGADA","fecha","2026-11-01","importe",30))))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsByteArray()).get("id").asLong();
        hito(id,"FIANZA_PAGADA","2026-11-02").andExpect(status().isConflict());
        hito(id,"DEVOLUCION","2026-10-31").andExpect(status().isBadRequest());
        // La devolución pide el estado por escrito, pero no fotos.
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","DEVOLUCION","fecha","2026-12-01","texto"," ")))).andExpect(status().isBadRequest());
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","DEVOLUCION","fecha","2026-12-01","texto","Sin daños"))))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.fotos.length()").value(0));
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","FIANZA_DEVUELTA","fecha","2026-12-01","importe",31)))).andExpect(status().isBadRequest());
        mvc.perform(multipart(url).file(datos.apply(Map.of("tipo","FIANZA_DEVUELTA","fecha","2026-12-01","importe",20,"texto","Se descuenta el parche")))).andExpect(status().isCreated());
        ver(id).andExpect(jsonPath("$.fianzaPagada").value(true)).andExpect(jsonPath("$.fianzaDevuelta").value(true)).andExpect(jsonPath("$.fianzaImporte").value(30.0));

        var lista=json.readTree(mvc.perform(get(url)).andExpect(jsonPath("$.length()").value(4)).andExpect(jsonPath("$[0].texto").value("Un golpe en el aro")).andReturn().getResponse().getContentAsByteArray());
        long adjunto=lista.get(0).get("fotos").get(0).get("id").asLong();
        mvc.perform(get("/api/v1/adjuntos/"+adjunto)).andExpect(status().isOk());
        // La foto es una prueba: no se borra suelta. Y se deshace en orden.
        mvc.perform(delete("/api/v1/adjuntos/"+adjunto)).andExpect(status().isConflict());
        mvc.perform(delete(url+"/"+entrega)).andExpect(status().isConflict());
        mvc.perform(delete(url+"/"+fianza)).andExpect(status().isConflict());
        for(int i=3;i>=0;i--) mvc.perform(delete(url+"/"+lista.get(i).get("id").asLong())).andExpect(status().isNoContent());
        ver(id).andExpect(jsonPath("$.estado").value("reservado")).andExpect(jsonPath("$.fechaPrestamo").isEmpty()).andExpect(jsonPath("$.fianzaPagada").value(false));
        mvc.perform(get("/api/v1/adjuntos/"+adjunto)).andExpect(status().isNotFound());

        hito(id,"ENTREGA","2026-11-05").andExpect(status().isCreated());
        mvc.perform(delete("/api/v1/prestamos/"+id)).andExpect(status().isNoContent());
        mvc.perform(get(url)).andExpect(status().isNotFound());
    }
    @Test void losHitosPuedenIrEnOtroOrden() throws Exception {
        long id=create("prestamos",loan()).get("id").asLong();
        // Fianza antes de la entrega, y devuelta con el material todavía fuera.
        hito(id,"FIANZA_PAGADA","2026-11-01").andExpect(status().isCreated());
        hito(id,"ENTREGA","2026-11-05").andExpect(status().isCreated());
        hito(id,"FIANZA_DEVUELTA","2026-11-10").andExpect(status().isCreated());
        ver(id).andExpect(jsonPath("$.estado").value("en curso")).andExpect(jsonPath("$.fianzaDevuelta").value(true));
        hito(id,"DEVOLUCION","2026-12-01").andExpect(status().isCreated());
        // Y sin fianza: se entrega y se devuelve, y la fianza se paga después si hace falta.
        long otro=create("prestamos",loan()).get("id").asLong();
        hito(otro,"ENTREGA","2026-12-02").andExpect(status().isCreated());
        hito(otro,"DEVOLUCION","2026-12-03").andExpect(status().isCreated());
        hito(otro,"FIANZA_PAGADA","2026-12-04").andExpect(status().isCreated());
        // Lo único imposible es devolver lo que no se ha dado.
        long nuevo=create("prestamos",loan()).get("id").asLong();
        hito(nuevo,"DEVOLUCION","2026-12-05").andExpect(status().isConflict());
        hito(nuevo,"FIANZA_DEVUELTA","2026-12-05").andExpect(status().isConflict());
    }
    @Test void simultaneousLoansOnlyOneSucceeds() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var ready=new CountDownLatch(2);var start=new CountDownLatch(1);
        long uno=create("prestamos",loan()).get("id").asLong(),dos=create("prestamos",loan()).get("id").asLong();
        try {
            java.util.function.LongFunction<Callable<Integer>> task=id->()->{ready.countDown();start.await();return hito(id,"ENTREGA","2026-11-01").andReturn().getResponse().getStatus();};
            var a=pool.submit(task.apply(uno));var b=pool.submit(task.apply(dos));assertThat(ready.await(5,TimeUnit.SECONDS)).isTrue();start.countDown();
            assertThat(List.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
        } finally { pool.shutdownNow(); }
    }
    @Test void damagedAndRetiredPiecesCannotBeLent() throws Exception {
        for(String state:List.of("roto","descatalogado")) {
            mvc.perform(put("/api/v1/materiales/"+material).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("articuloId",article,"grupoEdad","Adulto","estado",state)))).andExpect(status().isOk());
            mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan()))).andExpect(status().isConflict());
        }
    }
    @Test void logicalDeleteKeepsHistoryAndRejectsNewLoans() throws Exception {
        var p=create("prestamos",loan());
        mvc.perform(delete("/api/v1/socios/"+socio)).andExpect(status().isNoContent());
        assertThat(socios.findById(socio).orElseThrow().deleted).isTrue();
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/prestamos/"+p.get("id").asLong())).andExpect(status().isOk()).andExpect(jsonPath("$.socioId").value(socio));
        mvc.perform(post("/api/v1/prestamos").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(loan()))).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/materiales/"+material)).andExpect(status().isConflict());
    }
    @Test void validationAndSeasonUniqueness() throws Exception {
        mvc.perform(post("/api/v1/socios").contentType(MediaType.APPLICATION_JSON).content("{\"nombre\":\"\",\"asignaciones\":[]}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail").exists());
        var a=Map.of("temporada",2026,"instrumento","Bombo","desfase","A");
        mvc.perform(put("/api/v1/socios/"+socio).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Ana","asignaciones",List.of(a,a))))).andExpect(status().isBadRequest());
    }
    @Test void miembroDeLaJunta() throws Exception {
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(jsonPath("$.junta").value(false));
        var url="/api/v1/socios/"+socio;
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Ana","junta",true,"asignaciones",List.of())))).andExpect(status().isOk()).andExpect(jsonPath("$.junta").value(true));
        mvc.perform(get(url)).andExpect(jsonPath("$.junta").value(true));
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(Map.of("nombre","Ana","junta",false,"asignaciones",List.of())))).andExpect(jsonPath("$.junta").value(false));
    }
    @Test void asignarYQuitarTemporadaSinTocarLaFicha() throws Exception {
        var url="/api/v1/socios/"+socio+"/temporadas/2031";
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content("{\"instrumento\":\"Bombo\"}")).andExpect(status().isOk())
            .andExpect(jsonPath("$.nombre").value(org.hamcrest.Matchers.startsWith("Ana ")))
            .andExpect(jsonPath("$.asignaciones[0].temporada").value(2031)).andExpect(jsonPath("$.asignaciones[0].instrumento").value("Bombo"));
        // Repetirlo cambia el instrumento: sigue habiendo una sola asignación por temporada.
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content("{\"instrumento\":\"Bombo\"}")).andExpect(status().isOk())
            .andExpect(jsonPath("$.asignaciones.length()").value(1));
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content("{\"instrumento\":\"\"}")).andExpect(status().isBadRequest());
        mvc.perform(delete(url)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/socios/"+socio)).andExpect(jsonPath("$.asignaciones.length()").value(0));
        mvc.perform(delete(url)).andExpect(status().isNotFound());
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
