package es.cofradia.repertorio.administracion;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import jakarta.persistence.EntityManager;
import java.util.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import static es.cofradia.repertorio.administracion.AdminDto.*;

@Service @Transactional(isolation=Isolation.READ_COMMITTED)
public class AdminService {
    private final SocioRepository socios;
    private final ArticuloRepository articulos;
    private final MaterialRepository materiales;
    private final PrestamoRepository prestamos;
    private final EntityManager em;
    private final AdjuntoRepository adjuntos;
    private final CatalogoService catalogos;
    private final es.cofradia.repertorio.media.MediaStorage storage;
    private final MaterialCambioRepository cambios;
    private final UbicacionCambioRepository ubicaciones;
    private final HitoService hitos;
    public final BigDecimal fianzaPorPieza;
    /** Con método: el servicio es transaccional y desde fuera se accede a su proxy, cuyos campos valen null. */
    public BigDecimal getFianzaPorPieza() { return fianzaPorPieza; }
    public AdminService(SocioRepository socios, ArticuloRepository articulos, MaterialRepository materiales,
        PrestamoRepository prestamos, EntityManager em, AdjuntoRepository adjuntos, CatalogoService catalogos,
        es.cofradia.repertorio.media.MediaStorage storage, MaterialCambioRepository cambios, UbicacionCambioRepository ubicaciones, HitoService hitos,
        @Value("${cofradia.fianza-por-pieza}") BigDecimal fianzaPorPieza) {
        this.socios=socios; this.articulos=articulos; this.materiales=materiales; this.prestamos=prestamos; this.em=em; this.fianzaPorPieza=fianzaPorPieza;
        this.adjuntos=adjuntos; this.storage=storage; this.cambios=cambios; this.ubicaciones=ubicaciones; this.hitos=hitos;
        this.catalogos=catalogos;
    }
    public List<Socio> socios() { var rows=socios.findByDeletedFalseOrderByNumeroSocio(); rows.forEach(s -> s.asignaciones.size()); return rows; }
    public Socio socio(Long id) { var s=socios.findById(id).filter(x -> !x.deleted).orElseThrow(() -> missing("Socio")); s.asignaciones.size(); return s; }
    public Socio saveSocio(Long id, SocioRequest r) {
        Socio s=id==null?new Socio():socio(id);
        Set<Integer> temporadas=new HashSet<>();
        List<Asignacion> asignaciones=new ArrayList<>();
        for(var a:r.asignaciones()) {
            if(!temporadas.add(a.temporada())) throw new IllegalArgumentException("Solo puede haber una asignación por temporada");
            var instrumento=catalogos.require("instrumentos",a.instrumento());
            if(a.desfase()!=null && !instrumento.permiteDesfase) throw new IllegalArgumentException("Este instrumento no admite desfase");
            var x=new Asignacion(); x.temporada=a.temporada(); x.instrumento=instrumento.nombre; x.desfase=a.desfase(); asignaciones.add(x);
        }
        s.nombre=r.nombre().trim(); s.apellidos=r.apellidos(); s.email=r.email(); s.direccion=r.direccion();
        s.tipoSocio=catalogos.optional("tipos-socio",r.tipoSocio()); s.estado=r.estado()==null?"activo":r.estado();
        s.fechaAlta=r.fechaAlta()==null?LocalDate.now():r.fechaAlta(); s.notas=r.notas(); s.fechaFirma=r.fechaFirma();
        s.junta=Boolean.TRUE.equals(r.junta());
        s.asignaciones.clear(); s.asignaciones.addAll(asignaciones); return socios.save(s);
    }
    /** Mete al socio en una temporada o cambia su instrumento en ella, sin tocar el resto de su ficha. */
    public Socio asignarTemporada(Long id, int temporada, AsignacionTemporada r) {
        if(temporada<1900 || temporada>2200) throw new IllegalArgumentException("La temporada no es válida");
        var s=socio(id);
        var instrumento=catalogos.require("instrumentos",r.instrumento());
        if(r.desfase()!=null && !instrumento.permiteDesfase) throw new IllegalArgumentException("Este instrumento no admite desfase");
        s.asignaciones.removeIf(a -> a.temporada==temporada);
        var x=new Asignacion(); x.temporada=temporada; x.instrumento=instrumento.nombre; x.desfase=r.desfase(); s.asignaciones.add(x);
        s.asignaciones.sort(Comparator.comparingInt((Asignacion a) -> a.temporada).reversed());
        return socios.save(s);
    }
    public void quitarTemporada(Long id, int temporada) {
        var s=socio(id);
        if(!s.asignaciones.removeIf(a -> a.temporada==temporada)) throw new NoSuchElementException("El socio no está en esa temporada");
        socios.save(s);
    }
    public void deleteSocio(Long id) { var s=socio(id); s.deleted=true; s.estado="baja"; socios.save(s); }
    public List<Articulo> articulos() { return articulos.findAll(); }
    public Articulo articulo(Long id) { return articulos.findById(id).orElseThrow(() -> missing("Artículo")); }
    public Articulo saveArticulo(Long id, ArticuloRequest r) {
        if(articulos.existsByNombreIgnoreCaseAndIdNot(r.nombre().trim(),id==null?0L:id)) throw conflict("Ya existe un artículo con ese nombre");
        var a=id==null?new Articulo():articulo(id);
        // Si no se envía, se conserva el valor actual (los artículos nuevos van por cantidad).
        boolean conCodigo=r.conCodigo()==null?(id!=null && a.conCodigo):r.conCodigo();
        if(id!=null && a.conCodigo && !conCodigo && materiales.findAll().stream().anyMatch(m -> m.articuloId.equals(a.id)))
            throw conflict("El artículo tiene unidades con código: no puede pasar a llevarse por cantidad");
        a.conCodigo=conCodigo; a.nombre=r.nombre().trim(); a.prefijo=r.prefijo(); a.requiereFianza=r.requiereFianza();
        a.grupoEdad=r.grupoEdad()==null||r.grupoEdad().isBlank()?null:r.grupoEdad(); a.estado=r.estado()==null||r.estado().isBlank()?"disponible":r.estado();
        return articulos.save(a);
    }
    public void deleteArticulo(Long id) {
        var a=articulo(id);
        if(materiales.findAll().stream().anyMatch(m -> m.articuloId.equals(id))) throw conflict("El artículo tiene piezas de inventario");
        var fotos=adjuntos.findByArticuloIdOrderById(id);
        adjuntos.deleteAll(fotos);
        articulos.delete(a);
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
            new org.springframework.transaction.support.TransactionSynchronization() {
                @Override public void afterCommit() { fotos.forEach(f -> storage.deleteQuietly(f.ruta)); }
            });
    }
    public List<Material> materiales() { return materiales.findAll().stream().map(this::availability).toList(); }
    public Material material(Long id) { return availability(materiales.findById(id).orElseThrow(() -> missing("Pieza"))); }
    private Material availability(Material m) { m.prestado=prestamos.activos(m.id,0L)>0; return m; }
    public Material saveMaterial(Long id, MaterialRequest r) {
        // Serializa la generación de identificadores del mismo artículo.
        var a=articulo(r.articuloId()); em.lock(a,jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if(!a.conCodigo) throw conflict("El artículo "+a.nombre+" no lleva código por unidad");
        var m=id==null?new Material():materiales.lockById(id).orElseThrow(() -> missing("Pieza"));
        Map<String,String> antes=id==null?null:valores(m);
        String code=r.identificador()==null?"":r.identificador().trim();
        if(code.isEmpty()) { String prefix=a.prefijo+r.grupoEdad().substring(0,1); int n=1;
            while(materiales.existsByIdentificadorIgnoreCaseAndIdNot(prefix+n,id==null?0L:id)) n++; code=prefix+n; }
        if(materiales.existsByIdentificadorIgnoreCaseAndIdNot(code,id==null?0L:id)) throw conflict("Ya existe la pieza "+code);
        m.identificador=code; m.articuloId=a.id; m.grupoEdad=r.grupoEdad(); m.talla=r.talla();
        m.estado=r.estado()==null?"disponible":r.estado(); m.ubicacion=catalogos.optional("ubicaciones",r.ubicacion()); m.notas=r.notas();
        var guardada=materiales.saveAndFlush(m);
        registrarCambio(guardada, antes);
        registrarUbicacion(guardada.id,antes==null?null:antes.get("Ubicación"),guardada.ubicacion,antes==null);
        return availability(guardada);
    }
    public void deleteMaterial(Long id) {
        var m=materiales.lockById(id).orElseThrow(() -> missing("Pieza"));
        if(prestamos.referencias(id)>0) throw conflict("La pieza tiene historial de préstamos; cambia su estado a baja");
        materiales.delete(m);
    }
    private Prestamo detalle(Prestamo p) {
        p.lineas.size();
        socios.findById(p.socioId).ifPresent(s -> p.socioNombre=(s.nombre+" "+Objects.toString(s.apellidos,"")).trim());
        return p;
    }
    public List<Prestamo> prestamos() { return prestamos.findAll().stream().map(this::detalle).toList(); }
    public Prestamo prestamo(Long id) { return detalle(prestamos.findById(id).orElseThrow(() -> missing("Préstamo"))); }
    public Prestamo savePrestamo(Long id, PrestamoRequest r) {
        var p=id==null?new Prestamo():prestamos.lockById(id).orElseThrow(() -> missing("Préstamo"));
        if(id==null || !Objects.equals(p.socioId,r.socioId())) {
            var s=socio(r.socioId()); if(!"activo".equals(s.estado)) throw new IllegalArgumentException("El socio está de baja");
        }
        var ids=new TreeSet<Long>();
        for(var l:r.lineas()) if(!ids.add(l.materialId())) throw new IllegalArgumentException("Una pieza no puede repetirse en el préstamo");
        // Orden fijo de bloqueos; también bloquea las piezas retiradas de la edición.
        p.lineas.forEach(l -> ids.add(l.materialId));
        Map<Long,Material> locked=new HashMap<>();
        for(Long mid:ids) locked.put(mid,materiales.lockById(mid).orElseThrow(() -> missing("Pieza")));
        var lines=new ArrayList<Linea>(); BigDecimal total=BigDecimal.ZERO;
        for(var l:r.lineas()) {
            var m=locked.get(l.materialId());
            // Una pieza que ya estaba conserva sus fechas; una nueva queda reservada hasta registrar su entrega.
            var x=p.lineas.stream().filter(old -> old.materialId.equals(m.id)).findFirst().orElse(null);
            if(x==null) {
                if("roto".equals(m.estado)||"descatalogado".equals(m.estado)) throw conflict("La pieza "+m.identificador+" está "+m.estado+" y no se puede prestar");
                x=new Linea(); x.materialId=m.id;
            }
            if(articulo(m.articuloId).requiereFianza) total=total.add(fianzaPorPieza);
            lines.add(x);
        }
        for(var l:p.lineas) if(l.fechaPrestamo!=null && lines.stream().noneMatch(x -> x.materialId.equals(l.materialId)))
            throw conflict("La pieza "+locked.get(l.materialId).identificador+" ya se ha entregado: deshaz antes su entrega para quitarla");
        p.socioId=r.socioId(); p.temporadaId=r.temporadaId();
        // Conserva el importe desconocido de los datos importados al editarlos.
        p.fianzaImporte=r.fianzaImporte()==null && id==null?total:r.fianzaImporte();
        p.justificanteFirmado=r.justificanteFirmado(); p.notas=r.notas();
        p.lineas.clear(); p.lineas.addAll(lines); return detalle(prestamos.saveAndFlush(p));
    }
    public void deletePrestamo(Long id) {
        var p=prestamos.lockById(id).orElseThrow(() -> missing("Préstamo"));
        p.lineas.stream().map(l -> l.materialId).sorted().distinct().forEach(materiales::lockById);
        hitos.borrarTodos(id);
        var files=adjuntos.findByPrestamoId(id);
        adjuntos.deleteAll(files);
        prestamos.delete(p);
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
            new org.springframework.transaction.support.TransactionSynchronization() {
                @Override public void afterCommit() { files.forEach(a -> storage.deleteQuietly(a.ruta)); }
            });
    }
    private static NoSuchElementException missing(String name) { return new NoSuchElementException(name+" no encontrado"); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
    /** Valores visibles de una unidad, con su nombre en español, para describir sus cambios. */
    private static Map<String,String> valores(Material m) {
        Map<String,String> v=new LinkedHashMap<>();
        v.put("Código",m.identificador); v.put("Grupo",m.grupoEdad); v.put("Talla",m.talla); v.put("Estado",m.estado);
        v.put("Ubicación",m.ubicacion); v.put("Notas",m.notas); return v;
    }
    /** Apunta en el rastro de la unidad el paso a una nueva (o a ninguna). Las altas sin ubicación no dejan rastro. */
    private void registrarUbicacion(Long materialId, String antes, String despues, boolean alta) {
        if(alta ? blank(despues)==null : Objects.equals(blank(antes),blank(despues))) return;
        var u=new UbicacionCambio(); u.materialId=materialId; u.ubicacion=blank(despues);
        u.desde=java.time.LocalDateTime.now();
        var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        u.registradoPor=auth==null?null:auth.getName();
        ubicaciones.save(u);
    }
    private void registrarCambio(Material m, Map<String,String> antes) {
        String detalle;
        if(antes==null) detalle="Alta de "+m.identificador;
        else {
            List<String> partes=new ArrayList<>();
            valores(m).forEach((k,nuevo) -> {
                String viejo=antes.get(k);
                if(!Objects.equals(blank(viejo),blank(nuevo))) partes.add(k+": "+(blank(viejo)==null?"—":viejo)+" → "+(blank(nuevo)==null?"—":nuevo));
            });
            if(partes.isEmpty()) return;
            detalle=String.join("; ",partes);
        }
        var c=new MaterialCambio(); c.materialId=m.id; c.tipo=antes==null?"ALTA":"CAMBIO"; c.detalle=detalle;
        c.registradoEn=java.time.LocalDateTime.now();
        var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        c.registradoPor=auth==null?null:auth.getName();
        cambios.save(c);
    }
    private static String blank(String s) { return s==null||s.isBlank()?null:s; }
}
