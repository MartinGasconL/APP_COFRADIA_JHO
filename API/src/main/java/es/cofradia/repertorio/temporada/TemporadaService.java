package es.cofradia.repertorio.temporada;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.*;

/**
 * Temporadas y matrices de ensayos. Con SQL directo: así, al editar una temporada solo se añaden o quitan
 * los días y canciones que cambian, y no se pierden las marcas de asistencia de los demás días.
 */
@Service
public class TemporadaService {

    public record Resumen(Long id, int anio, LocalDate fechaInicio, LocalDate fechaFin, int socios, boolean actual) {}
    public record Detalle(Long id, int anio, LocalDate fechaInicio, LocalDate fechaFin, boolean actual,
                          List<LocalDate> dias, List<Long> canciones) {}
    public record Peticion(Integer anio, LocalDate fechaInicio, LocalDate fechaFin, List<LocalDate> dias, List<Long> canciones) {}
    public record Fila(Long id, String nombre, String detalle) {}
    public record Marca(Long id, LocalDate fecha) {}
    public record Matriz(Detalle temporada, List<LocalDate> dias, List<Fila> filas, List<Marca> marcas) {}
    public record CambioMarca(Long id, LocalDate fecha, boolean marcada) {}

    private final JdbcTemplate db;

    public TemporadaService(JdbcTemplate db) {
        this.db = db;
    }

    @Transactional(readOnly = true)
    public List<Resumen> lista() {
        Long actual = actualId();
        return db.query("""
                SELECT t.id, t.anio, t.fecha_inicio, t.fecha_fin,
                  (SELECT COUNT(DISTINCT sa.socio_id) FROM socio_asignaciones sa JOIN socios s ON s.numero_socio = sa.socio_id
                    WHERE sa.temporada = t.anio AND s.deleted = FALSE) AS socios
                FROM temporadas t ORDER BY t.anio DESC""",
                (rs, i) -> new Resumen(rs.getLong("id"), rs.getInt("anio"), rs.getDate("fecha_inicio").toLocalDate(),
                        rs.getDate("fecha_fin").toLocalDate(), rs.getInt("socios"), Objects.equals(actual, rs.getLong("id"))));
    }

    /** La que incluye hoy; si ninguna, la que empezó más recientemente (o la primera futura si no hay pasadas). */
    @Transactional(readOnly = true)
    public Long actualId() {
        Date hoy = Date.valueOf(LocalDate.now());
        List<Long> ids = db.queryForList("SELECT id FROM temporadas WHERE ? BETWEEN fecha_inicio AND fecha_fin ORDER BY fecha_inicio DESC LIMIT 1", Long.class, hoy);
        if (ids.isEmpty()) ids = db.queryForList("SELECT id FROM temporadas WHERE fecha_inicio <= ? ORDER BY fecha_inicio DESC LIMIT 1", Long.class, hoy);
        if (ids.isEmpty()) ids = db.queryForList("SELECT id FROM temporadas ORDER BY fecha_inicio LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.get(0);
    }

    @Transactional(readOnly = true)
    public Detalle detalle(Long id) {
        List<Detalle> t = db.query("SELECT id, anio, fecha_inicio, fecha_fin FROM temporadas WHERE id = ?",
                (rs, i) -> new Detalle(rs.getLong("id"), rs.getInt("anio"), rs.getDate("fecha_inicio").toLocalDate(),
                        rs.getDate("fecha_fin").toLocalDate(), false, null, null), id);
        if (t.isEmpty()) throw new NoSuchElementException("Temporada no encontrada");
        Detalle d = t.get(0);
        return new Detalle(d.id(), d.anio(), d.fechaInicio(), d.fechaFin(), id.equals(actualId()), dias(id), canciones(id));
    }

    @Transactional
    public Detalle guardar(Long id, Peticion p) {
        if (p.anio() == null || p.anio() < 1900 || p.anio() > 2200) throw bad("Indica el año de la temporada.");
        if (p.fechaInicio() == null || p.fechaFin() == null) throw bad("Indica la fecha de inicio y de fin.");
        if (p.fechaInicio().isAfter(p.fechaFin())) throw bad("La fecha de inicio no puede ser posterior a la de fin.");
        Set<LocalDate> nuevosDias = new TreeSet<>(p.dias() == null ? List.of() : p.dias());
        for (LocalDate d : nuevosDias) {
            if (d.isBefore(p.fechaInicio()) || d.isAfter(p.fechaFin())) {
                throw bad("El día de ensayo " + d + " está fuera de las fechas de la temporada.");
            }
        }
        Set<Long> nuevasCanciones = new LinkedHashSet<>(p.canciones() == null ? List.of() : p.canciones());
        for (Long song : nuevasCanciones) {
            Integer ok = db.queryForObject("SELECT COUNT(*) FROM songs WHERE id = ? AND deleted = FALSE", Integer.class, song);
            if (ok == null || ok == 0) throw bad("La canción " + song + " no existe.");
        }
        try {
            if (id == null) {
                var key = new GeneratedKeyHolder();
                db.update(c -> {
                    PreparedStatement ps = c.prepareStatement("INSERT INTO temporadas(anio, fecha_inicio, fecha_fin) VALUES (?, ?, ?)",
                            Statement.RETURN_GENERATED_KEYS);
                    ps.setInt(1, p.anio()); ps.setDate(2, Date.valueOf(p.fechaInicio())); ps.setDate(3, Date.valueOf(p.fechaFin()));
                    return ps;
                }, key);
                id = Objects.requireNonNull(key.getKey()).longValue();
            } else {
                detalle(id);
                db.update("UPDATE temporadas SET anio = ?, fecha_inicio = ?, fecha_fin = ? WHERE id = ?",
                        p.anio(), Date.valueOf(p.fechaInicio()), Date.valueOf(p.fechaFin()), id);
            }
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe la temporada " + p.anio() + ".");
        }
        // Solo se tocan los días y canciones que cambian (las marcas de los demás se conservan).
        Set<LocalDate> actuales = new HashSet<>(dias(id));
        for (LocalDate d : actuales) if (!nuevosDias.contains(d)) db.update("DELETE FROM temporada_dias WHERE temporada_id = ? AND fecha = ?", id, Date.valueOf(d));
        for (LocalDate d : nuevosDias) if (!actuales.contains(d)) db.update("INSERT INTO temporada_dias(temporada_id, fecha) VALUES (?, ?)", id, Date.valueOf(d));
        Set<Long> cancionesActuales = new HashSet<>(canciones(id));
        for (Long s : cancionesActuales) if (!nuevasCanciones.contains(s)) db.update("DELETE FROM temporada_canciones WHERE temporada_id = ? AND song_id = ?", id, s);
        for (Long s : nuevasCanciones) if (!cancionesActuales.contains(s)) db.update("INSERT INTO temporada_canciones(temporada_id, song_id) VALUES (?, ?)", id, s);
        return detalle(id);
    }

    @Transactional
    public void borrar(Long id) {
        detalle(id);
        Integer apuntes = db.queryForObject("SELECT COUNT(*) FROM apuntes WHERE temporada_id = ?", Integer.class, id);
        if (apuntes != null && apuntes > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La temporada tiene gastos o abonos registrados y no se puede borrar.");
        }
        Integer prestamos = db.queryForObject("SELECT COUNT(*) FROM prestamos WHERE temporada_id = ?", Integer.class, id);
        if (prestamos != null && prestamos > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La temporada tiene préstamos registrados y no se puede borrar.");
        }
        db.update("DELETE FROM temporadas WHERE id = ?", id);
    }

    /** Filas: socios con asignación en el año de la temporada. Marcas: quién asistió cada día. */
    @Transactional(readOnly = true)
    public Matriz asistencia(Long id) {
        Detalle t = detalle(id);
        List<Fila> socios = db.query("""
                SELECT s.numero_socio, TRIM(CONCAT(s.nombre, ' ', COALESCE(s.apellidos, ''))) AS nombre, sa.instrumento, sa.desfase
                FROM socio_asignaciones sa JOIN socios s ON s.numero_socio = sa.socio_id
                WHERE sa.temporada = ? AND s.deleted = FALSE ORDER BY s.nombre, s.apellidos""",
                (rs, i) -> new Fila(rs.getLong("numero_socio"), rs.getString("nombre"),
                        rs.getString("instrumento") + (rs.getString("desfase") == null ? "" : " " + rs.getString("desfase"))), t.anio());
        List<Marca> marcas = db.query("SELECT socio_id, fecha FROM ensayo_asistencias WHERE temporada_id = ?",
                (rs, i) -> new Marca(rs.getLong("socio_id"), rs.getDate("fecha").toLocalDate()), id);
        return new Matriz(t, t.dias(), socios, marcas);
    }

    /** Filas: canciones de la temporada. Marcas: qué se ensayó cada día. */
    @Transactional(readOnly = true)
    public Matriz ensayosCanciones(Long id) {
        Detalle t = detalle(id);
        List<Fila> filas = db.query("""
                SELECT s.id, s.title FROM temporada_canciones tc JOIN songs s ON s.id = tc.song_id
                WHERE tc.temporada_id = ? ORDER BY s.title""",
                (rs, i) -> new Fila(rs.getLong("id"), rs.getString("title"), null), id);
        List<Marca> marcas = db.query("SELECT song_id, fecha FROM ensayo_canciones WHERE temporada_id = ?",
                (rs, i) -> new Marca(rs.getLong("song_id"), rs.getDate("fecha").toLocalDate()), id);
        return new Matriz(t, t.dias(), filas, marcas);
    }

    @Transactional
    public void marcarAsistencia(Long id, CambioMarca c) {
        Detalle t = comprobarDia(id, c.fecha());
        Integer asignado = db.queryForObject("SELECT COUNT(*) FROM socio_asignaciones WHERE socio_id = ? AND temporada = ?",
                Integer.class, c.id(), t.anio());
        if (asignado == null || asignado == 0) throw bad("El socio no tiene asignación en esta temporada.");
        if (c.marcada()) db.update("INSERT IGNORE INTO ensayo_asistencias(temporada_id, fecha, socio_id) VALUES (?, ?, ?)", id, Date.valueOf(c.fecha()), c.id());
        else db.update("DELETE FROM ensayo_asistencias WHERE temporada_id = ? AND fecha = ? AND socio_id = ?", id, Date.valueOf(c.fecha()), c.id());
    }

    @Transactional
    public void marcarCancion(Long id, CambioMarca c) {
        Detalle t = comprobarDia(id, c.fecha());
        if (!t.canciones().contains(c.id())) throw bad("La canción no está entre las de esta temporada.");
        if (c.marcada()) db.update("INSERT IGNORE INTO ensayo_canciones(temporada_id, fecha, song_id) VALUES (?, ?, ?)", id, Date.valueOf(c.fecha()), c.id());
        else db.update("DELETE FROM ensayo_canciones WHERE temporada_id = ? AND fecha = ? AND song_id = ?", id, Date.valueOf(c.fecha()), c.id());
    }

    private Detalle comprobarDia(Long id, LocalDate fecha) {
        Detalle t = detalle(id);
        if (fecha == null || !t.dias().contains(fecha)) throw bad("Ese día no es un día de ensayo de la temporada.");
        return t;
    }

    private List<LocalDate> dias(Long id) {
        return db.query("SELECT fecha FROM temporada_dias WHERE temporada_id = ? ORDER BY fecha",
                (rs, i) -> rs.getDate("fecha").toLocalDate(), id);
    }

    private List<Long> canciones(Long id) {
        return db.queryForList("SELECT song_id FROM temporada_canciones WHERE temporada_id = ? ORDER BY song_id", Long.class, id);
    }

    private static IllegalArgumentException bad(String message) {
        return new IllegalArgumentException(message);
    }
}
