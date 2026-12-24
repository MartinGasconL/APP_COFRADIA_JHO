package es.cofradia.repertorio.administracion;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static es.cofradia.repertorio.administracion.Hito.Tipo.*;

/**
 * Hitos de un préstamo. Son la única forma de cambiar las fechas de entrega y devolución de sus piezas
 * y el estado de la fianza; deshacer un hito lo devuelve a como estaba.
 */
@Service
public class HitoService {

    /** piezas: null o vacío = todas las que falten. importe: solo en los de fianza (null = el del préstamo). */
    public record Peticion(Hito.Tipo tipo, LocalDate fecha, String texto, BigDecimal importe, List<Long> piezas) {}
    public record Pieza(Long id, String identificador) {}
    public record Vista(Long id, Hito.Tipo tipo, LocalDate fecha, String texto, BigDecimal importe, String registradoPor,
                        List<Pieza> piezas, List<Adjunto> fotos) {}

    private static final int MAX_FOTOS = 10;

    private final HitoRepository hitos;
    private final PrestamoRepository prestamos;
    private final MaterialRepository materiales;
    private final AdjuntoRepository adjuntos;
    private final Ficheros ficheros;

    public HitoService(HitoRepository hitos, PrestamoRepository prestamos, MaterialRepository materiales,
                       AdjuntoRepository adjuntos, Ficheros ficheros) {
        this.hitos = hitos; this.prestamos = prestamos; this.materiales = materiales;
        this.adjuntos = adjuntos; this.ficheros = ficheros;
    }

    @Transactional(readOnly = true)
    public List<Vista> lista(Long prestamoId) {
        if (!prestamos.existsById(prestamoId)) throw new NoSuchElementException("Préstamo no encontrado");
        List<Hito> lista = hitos.findByPrestamoIdOrderById(prestamoId);
        Map<Long, List<Adjunto>> fotos = adjuntos.findByHitoIdInOrderById(lista.stream().map(h -> h.id).toList())
                .stream().collect(Collectors.groupingBy(a -> a.hitoId));
        return lista.stream().map(h -> vista(h, fotos.getOrDefault(h.id, List.of()))).toList();
    }

    @Transactional
    public Vista registrar(Long prestamoId, Peticion r, List<MultipartFile> fotos, String usuario) {
        Prestamo p = bloquear(prestamoId);
        List<MultipartFile> imagenes = fotos == null ? List.of() : fotos;
        String texto = r.texto() == null || r.texto().isBlank() ? null : r.texto().trim();
        if (r.tipo() == null) throw bad("Indica qué se registra.");
        if (r.fecha() == null) throw bad("Indica la fecha.");
        if (texto != null && texto.length() > 10_000) throw bad("El texto es demasiado largo.");
        if (imagenes.size() > MAX_FOTOS) throw bad("Como máximo " + MAX_FOTOS + " fotos cada vez.");
        if (r.tipo().deMaterial() && texto == null) throw bad("Describe en qué estado está el material.");
        // Las fotos solo son obligatorias al entregar; al devolver, opcionales.
        if (r.tipo() == Hito.Tipo.ENTREGA && imagenes.isEmpty()) throw bad("Añade al menos una foto del estado del material.");

        Hito h = new Hito();
        h.prestamoId = p.id; h.tipo = r.tipo(); h.fecha = r.fecha(); h.texto = texto;
        h.registradoPor = usuario; h.registradoEn = LocalDateTime.now();
        switch (r.tipo()) {
            case ENTREGA -> {
                for (Linea l : elegidas(p, r.piezas(), l -> l.fechaPrestamo == null, "ya está entregada")) {
                    Material m = material(l.materialId);
                    if ("roto".equals(m.estado) || "descatalogado".equals(m.estado)) throw conflict("La pieza " + m.identificador + " está " + m.estado + " y no se puede prestar");
                    if (prestamos.activos(m.id, p.id) > 0) throw conflict("La pieza " + m.identificador + " ya está en otro préstamo en curso");
                    l.fechaPrestamo = r.fecha();
                    h.piezas.add(m.id);
                }
            }
            case DEVOLUCION -> {
                for (Linea l : elegidas(p, r.piezas(), l -> l.fechaPrestamo != null && l.fechaDevolucion == null, "no está pendiente de devolver")) {
                    if (r.fecha().isBefore(l.fechaPrestamo)) throw bad("La devolución debe ser igual o posterior a la entrega");
                    l.fechaDevolucion = r.fecha();
                    h.piezas.add(l.materialId);
                }
            }
            case FIANZA_PAGADA -> {
                if (p.fianzaPagada) throw conflict("La fianza ya consta como pagada");
                h.importe = importe(r.importe() == null ? p.fianzaImporte : r.importe());
                p.fianzaImporte = h.importe;
                p.fianzaPagada = true;
            }
            case FIANZA_DEVUELTA -> {
                if (!p.fianzaPagada) throw conflict("La fianza no consta como pagada");
                if (p.fianzaDevuelta) throw conflict("La fianza ya consta como devuelta");
                h.importe = importe(r.importe() == null ? p.fianzaImporte : r.importe());
                // Puede devolverse menos (por ejemplo, si el material vuelve roto), pero no más.
                if (p.fianzaImporte != null && p.fianzaImporte.signum() > 0 && h.importe.compareTo(p.fianzaImporte) > 0)
                    throw bad("No se puede devolver más que la fianza pagada (" + p.fianzaImporte + " €)");
                p.fianzaDevuelta = true;
            }
        }
        guardar(p);
        hitos.saveAndFlush(h);
        List<Adjunto> guardadas = new ArrayList<>();
        for (MultipartFile f : imagenes) {
            Adjunto a = ficheros.guardar(f, "hitos/" + h.id, true);
            a.hitoId = h.id;
            guardadas.add(adjuntos.save(a));
        }
        return vista(h, guardadas);
    }

    /** Deshace un hito registrado por error: revierte sus fechas o la fianza y borra sus fotos. */
    @Transactional
    public void deshacer(Long prestamoId, Long hitoId) {
        Prestamo p = bloquear(prestamoId);
        Hito h = hitos.findById(hitoId).filter(x -> x.prestamoId.equals(prestamoId)).orElseThrow(() -> new NoSuchElementException("Registro no encontrado"));
        switch (h.tipo) {
            case ENTREGA -> {
                for (Linea l : p.lineas) if (h.piezas.contains(l.materialId)) {
                    if (l.fechaDevolucion != null) throw conflict("Esa entrega ya tiene material devuelto: deshaz antes la devolución");
                    l.fechaPrestamo = null;
                }
            }
            case DEVOLUCION -> {
                for (Linea l : p.lineas) if (h.piezas.contains(l.materialId)) {
                    if (prestamos.activos(l.materialId, p.id) > 0)
                        throw conflict("La pieza " + material(l.materialId).identificador + " ya se ha vuelto a prestar");
                    l.fechaDevolucion = null;
                }
            }
            case FIANZA_PAGADA -> {
                if (p.fianzaDevuelta) throw conflict("La fianza ya se ha devuelto: deshaz antes su devolución");
                p.fianzaPagada = false;
            }
            case FIANZA_DEVUELTA -> p.fianzaDevuelta = false;
        }
        guardar(p);
        borrarFotos(List.of(h));
        hitos.delete(h);
    }

    /** Para borrar el préstamo entero: quita antes sus hitos y fotos. */
    @Transactional
    public void borrarTodos(Long prestamoId) {
        List<Hito> lista = hitos.findByPrestamoIdOrderById(prestamoId);
        borrarFotos(lista);
        hitos.deleteAll(lista);
        hitos.flush();
    }

    private void borrarFotos(List<Hito> lista) {
        List<Adjunto> fotos = adjuntos.findByHitoIdInOrderById(lista.stream().map(h -> h.id).toList());
        adjuntos.deleteAll(fotos);
        adjuntos.flush();
        ficheros.borrarAlConfirmar(fotos);
    }

    private Prestamo bloquear(Long id) {
        Prestamo p = prestamos.lockById(id).orElseThrow(() -> new NoSuchElementException("Préstamo no encontrado"));
        // Mismo orden que al guardar el préstamo: dos entregas a la vez no pueden llevarse la misma pieza.
        p.lineas.stream().map(l -> l.materialId).sorted().forEach(materiales::lockById);
        return p;
    }

    private void guardar(Prestamo p) {
        p.fechaPrestamo = p.lineas.stream().map(l -> l.fechaPrestamo).filter(Objects::nonNull).min(Comparator.naturalOrder()).orElse(null);
        prestamos.saveAndFlush(p);
    }

    private List<Linea> elegidas(Prestamo p, List<Long> pedidas, java.util.function.Predicate<Linea> pendiente, String motivo) {
        if (pedidas == null || pedidas.isEmpty()) {
            List<Linea> todas = p.lineas.stream().filter(pendiente).toList();
            if (todas.isEmpty()) throw conflict("No queda ninguna pieza pendiente");
            return todas;
        }
        List<Linea> out = new ArrayList<>();
        for (Long id : new TreeSet<>(pedidas)) {
            Linea l = p.lineas.stream().filter(x -> x.materialId.equals(id)).findFirst().orElseThrow(() -> bad("La pieza no está en este préstamo"));
            if (!pendiente.test(l)) throw conflict("La pieza " + material(id).identificador + " " + motivo);
            out.add(l);
        }
        return out;
    }

    private Vista vista(Hito h, List<Adjunto> fotos) {
        List<Pieza> piezas = materiales.findAllById(h.piezas).stream().map(m -> new Pieza(m.id, m.identificador))
                .sorted(Comparator.comparing(Pieza::identificador)).toList();
        return new Vista(h.id, h.tipo, h.fecha, h.texto, h.importe, h.registradoPor, piezas, fotos);
    }

    private Material material(Long id) { return materiales.findById(id).orElseThrow(() -> new NoSuchElementException("Pieza no encontrada")); }

    private static BigDecimal importe(BigDecimal i) {
        if (i == null || i.signum() <= 0) throw bad("Indica el importe de la fianza.");
        if (i.stripTrailingZeros().scale() > 2 || i.compareTo(new BigDecimal("99999999.99")) > 0) throw bad("El importe no es válido.");
        return i;
    }
    private static IllegalArgumentException bad(String m) { return new IllegalArgumentException(m); }
    private static ResponseStatusException conflict(String m) { return new ResponseStatusException(HttpStatus.CONFLICT, m); }
}
