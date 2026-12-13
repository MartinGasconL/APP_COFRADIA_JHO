package es.cofradia.repertorio.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public final class AuthDto {

    private AuthDto() {
    }

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {
    }

    public record Me(String username, Role role) {
    }

    public record ChangePasswordRequest(@NotBlank String currentPassword, @NotBlank String newPassword) {
    }

    public record UserResponse(Long id, String username, Role role, Instant createdAt) {
        static UserResponse of(AppUser user) {
            return new UserResponse(user.getId(), user.getUsername(), user.getRole(), user.getCreatedAt());
        }
    }

    public record CreateUserRequest(@NotBlank String username, @NotBlank String password, @NotNull Role role) {
    }

    /** Cambia el rol y/o restablece la contraseña; los campos nulos no se modifican. */
    public record UpdateUserRequest(Role role, String password) {
    }
}
