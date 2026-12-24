package es.cofradia.repertorio.administracion;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.List;
public class AdminDto {
    public record AsignacionTemporada(@NotBlank @Size(max=100) String instrumento, @Pattern(regexp="[AB]") String desfase) {}
    public record AsignacionRequest(@Min(1900) @Max(2200) int temporada, @NotBlank @Size(max=100) String instrumento, @Pattern(regexp="[AB]") String desfase) {}
    public record SocioRequest(@NotBlank @Size(max=150) String nombre, @Size(max=150) String apellidos,
        @Email @Size(max=254) String email, @Size(max=500) String direccion,
        @Size(max=100) String tipoSocio, @Pattern(regexp="activo|baja") String estado,
        LocalDate fechaAlta, @Size(max=10000) String notas, LocalDate fechaFirma, @NotNull @Valid List<@NotNull AsignacionRequest> asignaciones, boolean junta) {}
    public record ArticuloRequest(@NotBlank @Size(max=100) String nombre, @NotBlank @Pattern(regexp="[A-Za-z]{1,10}") String prefijo, boolean requiereFianza,
        @Pattern(regexp="Adulto|Infantil|Cadete") String grupoEdad, @Pattern(regexp="disponible|roto|descatalogado") String estado, Boolean conCodigo) {}
    public record MaterialRequest(@Size(max=50) String identificador, @NotNull Long articuloId,
        @NotNull @Pattern(regexp="Adulto|Infantil|Cadete") String grupoEdad, @Size(max=50) String talla,
        @Pattern(regexp="disponible|roto|descatalogado") String estado, @Size(max=255) String ubicacion, @Size(max=10000) String notas) {}
    public record LineaRequest(@NotNull Long materialId) {}
    /** Sin fechas ni estado de la fianza: eso se registra con los hitos (HitoService). */
    public record PrestamoRequest(@NotNull Long socioId, Long temporadaId,
        @DecimalMin("0.00") @Digits(integer=8,fraction=2) BigDecimal fianzaImporte,
        boolean justificanteFirmado, @Size(max=10000) String notas,
        @NotEmpty @Size(max=100) @Valid List<@NotNull LineaRequest> lineas) {}
}
