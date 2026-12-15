package es.cofradia.repertorio.administracion;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Existencias (en total y por ubicación) e historial de cada artículo. El historial mezcla los movimientos
 * registrados a mano (compras, donaciones, ventas, bajas, cambios de ubicación) con los préstamos y devoluciones de sus piezas.
 */
@Service
public class InventarioService {

    public record Resumen(Long id, String nombre, String prefijo, boolean requiereFianza, boolean conCodigo, String grupoEdad, String estado,
                          List<Reparto> ubicaciones, int existencias, long piezas, long piezasPrestadas, LocalDate ultimoMovimiento) {}

    /** Cuántas unidades hay en una ubicación (null = sin ubicación). */
    public record Reparto(String ubicacion, int cantidad) {}

    /** Un evento del historial. movimientoId solo existe en los registrados a mano (se pueden borrar). */
    public record Evento(LocalDate fecha, String tipo, int cantidad, BigDecimal importeUnitario, BigDecimal importeTotal,
                         String contraparte, String pieza, Long prestamoId, String notas, Long movimientoId,
                         String registradoPor, String ubicacion, String ubicacionDestino) {
        Evento(LocalDate fecha, String tipo, int cantidad, BigDecimal importeUnitario, BigDecimal importeTotal,
               String contraparte, String pieza, Long prestamoId, String notas, Long movimientoId, String registradoPor) {
            this(fecha, tipo, cantidad, importeUnitario, importeTotal, contraparte, pieza, prestamoId, notas, movimientoId,
                    registradoPor, null, null);
        }
    }

    public record Historial(Resumen articulo, BigDecimal totalCompras, BigDecimal totalVentas, List<Evento> eventos) {}

    /** Un paso de una unidad por una ubicación: desde cuándo y hasta cuándo (null = sigue ahí). ubicacion null = sin ubicación. */
    public record Tramo(String ubicacion, LocalDateTime desde, LocalDateTime hasta, String registradoPor) {}

    /** Ficha de una unidad con código: sus datos y su histórico (alta, cambios, préstamos y devoluciones). */
    public record HistorialUnidad(Material unidad, String articulo, List<Evento> eventos, List<Tramo> ubicaciones) {}

    public record MovimientoRequest(Movimiento.Tipo tipo, LocalDate fecha, Integer cantidad, BigDecimal importeUnitario,
                                    Long socioId, String contraparte, String notas,
                                    String ubicacion, String ubicacionDestino) {}

    private final ArticuloRepository articulos;
    private final MaterialRepository materiales;
    private final PrestamoRepository prestamos;
    private final SocioRepository socios;
    private final MovimientoRepository movimientos;
    private final MaterialCambioRepository cambios;
    private final UbicacionCambioRepository ubicaciones;
    private final CatalogoService catalogos;

    public InventarioService(ArticuloRepository articulos, MaterialRepository materiales, PrestamoRepository prestamos,
                             SocioRepository socios, MovimientoRepository movimientos, MaterialCambioRepository cambios,
                             UbicacionCambioRepository ubicaciones, CatalogoService catalogos) {
        this.articulos = articulos; this.materiales = materiales; this.prestamos = prestamos;
        this.socios = socios; this.movimientos = movimientos; this.cambios = cambios;
        this.ubicaciones = ubicaciones; this.catalogos = catalogos;
    }

    @Transactional(readOnly = true)
    public List<Resumen> resumen() {
        Map<Long, List<Movimiento>> porArticulo = movimientos.findAll().stream().collect(Collectors.groupingBy(m -> m.articuloId));
        Map<Long, List<Material>> piezas = materiales.findAll().stream().collect(Collectors.groupingBy(m -> m.articuloId));
        Set<Long> prestadas = piezasPrestadas();
        return articulos.findAll().stream()
                .sorted(Comparator.comparing(a -> a.nombre, String.CASE_INSENSITIVE_ORDER))
                .map(a -> resumen(a, porArticulo.getOrDefault(a.id, List.of()), piezas.getOrDefault(a.id, List.of()), prestadas))
                .toList();
    }

    @Transactional(readOnly = true)
    public Historial historial(Long articuloId) {
        Articulo articulo = articulo(articuloId);
        List<Movimiento> movs = movimientos.findByArticuloId(articuloId);
        List<Material> piezas = materiales.findAll().stream().filter(m -> articuloId.equals(m.articuloId)).toList();
        Map<Long, Material> piezaPorId = piezas.stream().collect(Collectors.toMap(m -> m.id, Function.identity()));
        Map<Long, String> nombres = nombresSocios();

        List<Evento> eventos = new ArrayList<>();
        for (Movimiento m : movs) {
            BigDecimal total = m.importeUnitario == null ? null : m.importeUnitario.multiply(BigDecimal.valueOf(m.cantidad));
            String quien = m.socioId != null ? nombres.getOrDefault(m.socioId, "Socio n.º " + m.socioId) : m.contraparte;
            eventos.add(new Evento(m.fecha, m.tipo.name(), m.cantidad, m.importeUnitario, total, quien, null, null,
                    m.notas, m.id, m.registradoPor, m.ubicacion, m.ubicacionDestino));
        }
        for (Prestamo p : prestamos.findAll()) {
            String socio = nombres.getOrDefault(p.socioId, "Socio n.º " + p.socioId);
            for (Linea l : p.lineas) {
                Material pieza = piezaPorId.get(l.materialId);
                if (pieza == null) continue;
                if (l.fechaPrestamo != null) eventos.add(new Evento(l.fechaPrestamo, "PRESTAMO", 1, null, null, socio,
                        pieza.identificador, p.id, null, null, null));
                if (l.fechaDevolucion != null) eventos.add(new Evento(l.fechaDevolucion, "DEVOLUCION", 1, null, null, socio,
                        pieza.identificador, p.id, null, null, null));
            }
        }
        // Más reciente primero; en el mismo día, los movimientos registrados después van antes.
        eventos.sort(Comparator.comparing(Evento::fecha).reversed()
                .thenComparing(e -> e.movimientoId() == null ? 0L : e.movimientoId(), Comparator.reverseOrder()));

        BigDecimal compras = suma(movs, Movimiento.Tipo.COMPRA);
        BigDecimal ventas = suma(movs, Movimiento.Tipo.VENTA);
        return new Historial(resumen(articulo, movs, piezas, piezasPrestadas()), compras, ventas, eventos);
    }

    @Transactional(readOnly = true)
    public HistorialUnidad historialUnidad(Long materialId) {
        Material m = materiales.findById(materialId).orElseThrow(() -> new NoSuchElementException("Unidad no encontrada"));
        m.prestado = piezasPrestadas().contains(m.id);
        Map<Long, String> nombres = nombresSocios();
        List<Evento> eventos = new ArrayList<>();
        for (MaterialCambio c : cambios.findByMaterialId(materialId)) {
            eventos.add(new Evento(c.registradoEn.toLocalDate(), c.tipo, 1, null, null, null, m.identificador, null,
                    c.detalle, null, c.registradoPor));
        }
        for (Prestamo p : prestamos.findAll()) {
            String socio = nombres.getOrDefault(p.socioId, "Socio n.º " + p.socioId);
            for (Linea l : p.lineas) {
                if (!materialId.equals(l.materialId)) continue;
                if (l.fechaPrestamo != null) eventos.add(new Evento(l.fechaPrestamo, "PRESTAMO", 1, null, null, socio,
                        m.identificador, p.id, null, null, null));
                if (l.fechaDevolucion != null) eventos.add(new Evento(l.fechaDevolucion, "DEVOLUCION", 1, null, null, socio,
                        m.identificador, p.id, null, null, null));
            }
        }
        eventos.sort(Comparator.comparing(Evento::fecha).reversed());
        return new HistorialUnidad(m, articulo(m.articuloId).nombre, eventos,
                tramos(ubicaciones.findByMaterialIdOrderByDesdeAscIdAsc(materialId)));
    }

    @Transactional
    public Evento registrar(Long articuloId, MovimientoRequest r, String usuario) {
        // Bloquea el artículo: dos salidas a la vez no pueden gastar las mismas existencias.
        if (articulos.lockById(articuloId).orElseThrow(() -> new NoSuchElementException("Artículo no encontrado")).conCodigo) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Este artículo se lleva por unidades con código: su histórico está en cada unidad.");
        }
        if (r.tipo() == null) throw bad("Indica el tipo de movimiento.");
        if (r.cantidad() == null || r.cantidad() < 1) throw bad("La cantidad debe ser 1 o más.");
        if (r.cantidad() > 100_000) throw bad("La cantidad es demasiado grande.");
        if (r.importeUnitario() != null && r.importeUnitario().signum() < 0) throw bad("El importe no puede ser negativo.");
        String contraparte = r.contraparte() == null || r.contraparte().isBlank() ? null : r.contraparte().trim();
        if (contraparte != null && contraparte.length() > 150) throw bad("El nombre de la contraparte es demasiado largo.");
        if (r.socioId() != null) {
            socios.findById(r.socioId()).filter(s -> !s.deleted).orElseThrow(() -> bad("El socio no existe."));
            contraparte = null;
        }
        if (r.tipo() == Movimiento.Tipo.VENTA && r.socioId() == null && contraparte == null) {
            throw bad("Indica a quién se vende: un socio o un nombre.");
        }
        boolean traslado = r.tipo() == Movimiento.Tipo.TRASLADO;
        String ubicacion = catalogos.optional("ubicaciones", r.ubicacion());
        String destino = traslado ? catalogos.optional("ubicaciones", r.ubicacionDestino()) : null;
        if (traslado && destino == null) throw bad("Indica a qué ubicación se mueve.");
        if (traslado && destino.equals(ubicacion)) throw bad("El origen y el destino son la misma ubicación.");
        if (r.tipo().signo <= 0) {
            List<Movimiento> movs = movimientos.findByArticuloId(articuloId);
            int existencias = movs.stream().mapToInt(Movimiento::delta).sum();
            if (r.cantidad() > existencias) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "No hay existencias suficientes: quedan " + existencias + ".");
            }
            int ahi = porUbicacion(movs).getOrDefault(ubicacion, 0);
            if (r.cantidad() > ahi) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "No hay tantas existencias "
                        + (ubicacion == null ? "sin ubicación" : "en «" + ubicacion + "»") + ": hay " + ahi + ".");
            }
        }
        Movimiento m = new Movimiento();
        m.ubicacion = ubicacion; m.ubicacionDestino = destino;
        m.articuloId = articuloId; m.tipo = r.tipo(); m.fecha = r.fecha() == null ? LocalDate.now() : r.fecha();
        m.cantidad = r.cantidad(); m.importeUnitario = traslado ? null : r.importeUnitario(); m.socioId = traslado ? null : r.socioId();
        m.contraparte = traslado ? null : contraparte; m.notas = r.notas() == null || r.notas().isBlank() ? null : r.notas().trim();
        m.registradoPor = usuario; m.registradoEn = LocalDateTime.now();
        movimientos.save(m);
        return historial(articuloId).eventos().stream().filter(e -> m.id.equals(e.movimientoId())).findFirst().orElseThrow();
    }

    /** Deshace un movimiento registrado por error. No se permite si dejaría alguna ubicación en negativo. */
    @Transactional
    public void eliminar(Long movimientoId) {
        Movimiento m = movimientos.findById(movimientoId).orElseThrow(() -> new NoSuchElementException("Movimiento no encontrado"));
        articulos.lockById(m.articuloId);
        List<Movimiento> resto = movimientos.findByArticuloId(m.articuloId).stream().filter(x -> !x.id.equals(m.id)).toList();
        if (porUbicacion(resto).values().stream().anyMatch(n -> n < 0)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "No se puede borrar: las salidas o cambios de ubicación posteriores dejarían existencias en negativo.");
        }
        movimientos.delete(m);
    }

    private Resumen resumen(Articulo a, List<Movimiento> movs, List<Material> piezas, Set<Long> prestadas) {
        int existencias = movs.stream().mapToInt(Movimiento::delta).sum();
        LocalDate ultimo = movs.stream().map(m -> m.fecha).max(Comparator.naturalOrder()).orElse(null);
        long activas = piezas.stream().filter(p -> !"baja".equals(p.estado)).count();
        long fuera = piezas.stream().filter(p -> prestadas.contains(p.id)).count();
        return new Resumen(a.id, a.nombre, a.prefijo, a.requiereFianza, a.conCodigo, a.grupoEdad, a.estado,
                reparto(movs), existencias, activas, fuera, ultimo);
    }

    /** Existencias de cada ubicación; la clave null son las que no tienen ubicación. */
    private static Map<String, Integer> porUbicacion(List<Movimiento> movs) {
        Map<String, Integer> out = new HashMap<>();
        for (Movimiento m : movs) {
            if (m.tipo == Movimiento.Tipo.TRASLADO) {
                out.merge(m.ubicacion, -m.cantidad, Integer::sum);
                out.merge(m.ubicacionDestino, m.cantidad, Integer::sum);
            } else out.merge(m.ubicacion, m.delta(), Integer::sum);
        }
        return out;
    }

    /** Ubicaciones con existencias, por nombre; las que no tienen ubicación, al final. */
    private static List<Reparto> reparto(List<Movimiento> movs) {
        return porUbicacion(movs).entrySet().stream().filter(e -> e.getValue() != 0)
                .map(e -> new Reparto(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(Reparto::ubicacion, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
    }

    /** Convierte los cambios (en orden) en tramos con su fin; el más reciente primero. */
    private static List<Tramo> tramos(List<UbicacionCambio> cambios) {
        List<Tramo> out = new ArrayList<>();
        for (int i = 0; i < cambios.size(); i++) {
            UbicacionCambio c = cambios.get(i);
            LocalDateTime hasta = i + 1 < cambios.size() ? cambios.get(i + 1).desde : null;
            out.add(new Tramo(c.ubicacion, c.desde, hasta, c.registradoPor));
        }
        Collections.reverse(out);
        return out;
    }

    private Set<Long> piezasPrestadas() {
        return prestamos.findAll().stream().flatMap(p -> p.lineas.stream())
                .filter(l -> l.fechaPrestamo != null && l.fechaDevolucion == null)
                .map(l -> l.materialId).collect(Collectors.toSet());
    }

    private Map<Long, String> nombresSocios() {
        return socios.findAll().stream().collect(Collectors.toMap(s -> s.numeroSocio,
                s -> (s.nombre + " " + Objects.toString(s.apellidos, "")).trim()));
    }

    private static BigDecimal suma(List<Movimiento> movs, Movimiento.Tipo tipo) {
        return movs.stream().filter(m -> m.tipo == tipo && m.importeUnitario != null)
                .map(m -> m.importeUnitario.multiply(BigDecimal.valueOf(m.cantidad)))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private Articulo articulo(Long id) {
        return articulos.findById(id).orElseThrow(() -> new NoSuchElementException("Artículo no encontrado"));
    }

    private static IllegalArgumentException bad(String message) { return new IllegalArgumentException(message); }
}
