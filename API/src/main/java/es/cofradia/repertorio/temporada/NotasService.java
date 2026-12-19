package es.cofradia.repertorio.temporada;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

/** Notas de una temporada: cosas a tener en cuenta para las próximas. La más reciente, primero. */
@Service
public class NotasService {

    public record Peticion(String texto) {}

    public record Nota(Long id, Long temporadaId, String texto, String registradoPor, LocalDateTime registradoEn,
                       LocalDateTime editadoEn) {}

    private static final int MAXIMO = 10_000;

    private final JdbcTemplate db;
    private final TemporadaService temporadas;

    public NotasService(JdbcTemplate db, TemporadaService temporadas) {
        this.db = db;
        this.temporadas = temporadas;
    }

    @Transactional(readOnly = true)
    public List<Nota> lista(Long temporadaId) {
        temporadas.detalle(temporadaId);
        return db.query("SELECT * FROM temporada_notas WHERE temporada_id = ? ORDER BY registrado_en DESC, id DESC",
                (rs, i) -> nota(rs), temporadaId);
    }

    @Transactional
    public Nota crear(Long temporadaId, Peticion p, String usuario) {
        temporadas.detalle(temporadaId);
        String texto = texto(p);
        var clave = new GeneratedKeyHolder();
        db.update(c -> {
            PreparedStatement ps = c.prepareStatement(
                    "INSERT INTO temporada_notas(temporada_id, texto, registrado_por, registrado_en) VALUES (?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, temporadaId);
            ps.setString(2, texto);
            ps.setString(3, usuario);
            ps.setTimestamp(4, Timestamp.valueOf(LocalDateTime.now()));
            return ps;
        }, clave);
        return buscar(clave.getKey().longValue());
    }

    @Transactional
    public Nota editar(Long id, Peticion p) {
        buscar(id);
        db.update("UPDATE temporada_notas SET texto = ?, editado_en = ? WHERE id = ?",
                texto(p), Timestamp.valueOf(LocalDateTime.now()), id);
        return buscar(id);
    }

    @Transactional
    public void borrar(Long id) {
        buscar(id);
        db.update("DELETE FROM temporada_notas WHERE id = ?", id);
    }

    private Nota buscar(Long id) {
        return db.query("SELECT * FROM temporada_notas WHERE id = ?", (rs, i) -> nota(rs), id).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "La nota no existe."));
    }

    private static String texto(Peticion p) {
        String texto = p == null || p.texto() == null ? "" : p.texto().strip();
        if (texto.isEmpty()) throw new IllegalArgumentException("Escribe la nota.");
        if (texto.length() > MAXIMO) throw new IllegalArgumentException("La nota es demasiado larga.");
        return texto;
    }

    private static Nota nota(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp editado = rs.getTimestamp("editado_en");
        return new Nota(rs.getLong("id"), rs.getLong("temporada_id"), rs.getString("texto"), rs.getString("registrado_por"),
                rs.getTimestamp("registrado_en").toLocalDateTime(), editado == null ? null : editado.toLocalDateTime());
    }
}
