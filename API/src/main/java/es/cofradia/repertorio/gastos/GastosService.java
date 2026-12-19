package es.cofradia.repertorio.gastos;

import es.cofradia.repertorio.administracion.*;
import es.cofradia.repertorio.media.MediaStorage;
import es.cofradia.repertorio.temporada.TemporadaService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/** Gastos y abonos de una temporada, con sus justificantes. */
@Service
public class GastosService {

    public record Peticion(Apunte.Tipo tipo, LocalDate fecha, String titulo, String descripcion, BigDecimal importe,
                           Apunte.FormaPago formaPago, Long socioId, String comercio, String contraparte,
                           Apunte.Estado estado, Long hechoPorSocioId, String hechoPor) {}

    public record Vista(Long id, Apunte.Tipo tipo, LocalDate fecha, String titulo, String descripcion, BigDecimal importe,
                        Apunte.FormaPago formaPago, Long socioId, String socioNombre, String comercio, String contraparte, String registradoPor,
                        List<Adjunto> adjuntos, Apunte.Estado estado, Long hechoPorSocioId, String hechoPorNombre, String hechoPor) {}

    private static final BigDecimal MAXIMO = new BigDecimal("99999999.99");

    private final ApunteRepository apuntes;
    private final AdjuntoRepository adjuntos;
    private final SocioRepository socios;
    private final TemporadaService temporadas;
    private final CatalogoService catalogos;
    private final MediaStorage storage;

    public GastosService(ApunteRepository apuntes, AdjuntoRepository adjuntos, SocioRepository socios,
                         TemporadaService temporadas, CatalogoService catalogos, MediaStorage storage) {
        this.apuntes = apuntes; this.adjuntos = adjuntos; this.socios = socios;
        this.temporadas = temporadas; this.catalogos = catalogos; this.storage = storage;
    }

    @Transactional(readOnly = true)
    public List<Vista> lista(Long temporadaId) {
        temporadas.detalle(temporadaId);
        List<Apunte> lista = apuntes.findByTemporadaIdOrderByFechaDescIdDesc(temporadaId);
        Map<Long, List<Adjunto>> porApunte = adjuntos.findByApunteIdInOrderById(lista.stream().map(a -> a.id).toList())
                .stream().collect(Collectors.groupingBy(a -> a.apunteId));
        return lista.stream().map(a -> vista(a, porApunte.getOrDefault(a.id, List.of()))).toList();
    }

    @Transactional
    public Vista crear(Long temporadaId, Peticion p, String usuario) {
        temporadas.detalle(temporadaId);
        Apunte a = new Apunte();
        a.temporadaId = temporadaId; a.registradoPor = usuario; a.registradoEn = LocalDateTime.now();
        return guardar(a, p);
    }

    @Transactional
    public Vista editar(Long id, Peticion p) { return guardar(apunte(id), p); }

    @Transactional
    public void borrar(Long id) {
        Apunte a = apunte(id);
        List<Adjunto> ficheros = adjuntos.findByApunteIdInOrderById(List.of(id));
        adjuntos.deleteAll(ficheros);
        adjuntos.flush();
        apuntes.delete(a);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { ficheros.forEach(f -> storage.deleteQuietly(f.ruta)); }
        });
    }

    private Vista guardar(Apunte a, Peticion p) {
        if (p.tipo() == null) throw bad("Indica si es un gasto o un abono.");
        if (p.formaPago() == null) throw bad("Indica la forma de pago: efectivo o transferencia.");
        if (p.fecha() == null) throw bad("Indica la fecha.");
        String titulo = p.titulo() == null ? "" : p.titulo().trim();
        if (titulo.isEmpty()) throw bad("Indica un título.");
        if (titulo.length() > 150) throw bad("El título no puede superar 150 caracteres.");
        if (p.descripcion() != null && p.descripcion().length() > 10_000) throw bad("La descripción es demasiado larga.");
        if (p.importe() == null || p.importe().signum() <= 0) throw bad("El importe debe ser mayor que cero.");
        if (p.importe().stripTrailingZeros().scale() > 2) throw bad("El importe admite dos decimales como máximo.");
        if (p.importe().compareTo(MAXIMO) > 0) throw bad("El importe es demasiado grande.");
        Long socio = p.socioId();
        String contraparte = p.contraparte() == null || p.contraparte().isBlank() ? null : p.contraparte().trim();
        String comercio = catalogos.optional("comercios", p.comercio());
        if ((socio == null ? 0 : 1) + (comercio == null ? 0 : 1) + (contraparte == null ? 0 : 1) != 1) {
            throw bad(p.tipo() == Apunte.Tipo.GASTO ? "Indica a quién se ha pagado: un socio, un comercio u otro."
                    : "Indica quién lo ha dado: un socio, un comercio u otro.");
        }
        if (contraparte != null && contraparte.length() > 150) throw bad("El nombre no puede superar 150 caracteres.");
        // Un socio dado de baja después se conserva en sus apuntes; solo se comprueba al asignarlo.
        if (socio != null && !socio.equals(a.socioId)) {
            socios.findById(socio).filter(s -> !s.deleted).orElseThrow(() -> bad("El socio no existe."));
        }
        // Quién lo hizo y su estado: solo en los gastos; un abono es dinero que ya ha entrado.
        boolean gasto = p.tipo() == Apunte.Tipo.GASTO;
        Long hechoPorSocio = gasto ? p.hechoPorSocioId() : null;
        String hechoPor = !gasto || p.hechoPor() == null || p.hechoPor().isBlank() ? null : p.hechoPor().trim();
        Apunte.Estado estado = !gasto || p.estado() == null ? Apunte.Estado.PAGADO : p.estado();
        if (hechoPorSocio != null && hechoPor != null) throw bad("Indica quién lo hizo: un socio u otra persona, no los dos.");
        if (hechoPor != null && hechoPor.length() > 150) throw bad("El nombre de quien lo hizo no puede superar 150 caracteres.");
        if (estado == Apunte.Estado.ADELANTADO && hechoPorSocio == null && hechoPor == null)
            throw bad("Indica quién lo adelantó, para saber a quién devolvérselo.");
        if (hechoPorSocio != null && !hechoPorSocio.equals(a.hechoPorSocioId)) {
            socios.findById(hechoPorSocio).filter(s -> !s.deleted).orElseThrow(() -> bad("El socio no existe."));
        }
        a.estado = estado; a.hechoPorSocioId = hechoPorSocio; a.hechoPor = hechoPor;
        a.tipo = p.tipo(); a.fecha = p.fecha(); a.titulo = titulo;
        a.descripcion = p.descripcion() == null || p.descripcion().isBlank() ? null : p.descripcion().trim();
        a.importe = p.importe(); a.formaPago = p.formaPago();
        a.socioId = socio; a.comercio = comercio; a.contraparte = contraparte;
        Apunte guardado = apuntes.saveAndFlush(a);
        return vista(guardado, adjuntos.findByApunteIdInOrderById(List.of(guardado.id)));
    }

    private Vista vista(Apunte a, List<Adjunto> ficheros) {
        return new Vista(a.id, a.tipo, a.fecha, a.titulo, a.descripcion, a.importe, a.formaPago, a.socioId, nombreSocio(a.socioId),
                a.comercio, a.contraparte, a.registradoPor, ficheros, a.estado, a.hechoPorSocioId, nombreSocio(a.hechoPorSocioId), a.hechoPor);
    }

    private String nombreSocio(Long id) {
        return id == null ? null : socios.findById(id)
                .map(s -> (s.nombre + " " + Objects.toString(s.apellidos, "")).trim()).orElse("Socio dado de baja");
    }

    private Apunte apunte(Long id) {
        return apuntes.findById(id).orElseThrow(() -> new NoSuchElementException("Apunte no encontrado"));
    }

    private static IllegalArgumentException bad(String message) { return new IllegalArgumentException(message); }
}
