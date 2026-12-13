package es.cofradia.repertorio.auth;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.NoSuchElementException;

/** Gestión de usuarios. Solo ADMIN (lo exige SecurityConfig). */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final AppUserRepository users;
    private final PasswordEncoder encoder;

    public UserController(AppUserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    @GetMapping
    public List<AuthDto.UserResponse> list() {
        return users.findAllByOrderByUsernameAsc().stream().map(AuthDto.UserResponse::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AuthDto.UserResponse create(@Valid @RequestBody AuthDto.CreateUserRequest body) {
        String username = Usernames.requireValid(body.username());
        if (users.existsByUsername(username)) {
            throw new IllegalArgumentException("Ya existe un usuario con ese nombre.");
        }
        Usernames.requireStrongPassword(body.password());
        AppUser saved = users.saveAndFlush(new AppUser(username, encoder.encode(body.password()), body.role()));
        return AuthDto.UserResponse.of(users.findById(saved.getId()).orElse(saved));
    }

    @PutMapping("/{id}")
    @Transactional
    public AuthDto.UserResponse update(@PathVariable Long id, @RequestBody AuthDto.UpdateUserRequest body,
                                       @AuthenticationPrincipal UserDetails principal) {
        AppUser user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Usuario no encontrado"));
        if (body.role() != null && body.role() != user.getRole()) {
            if (user.getUsername().equals(principal.getUsername())) {
                throw new IllegalArgumentException("No puedes cambiar tu propio rol.");
            }
            if (user.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
                throw new IllegalArgumentException("Debe quedar al menos un administrador.");
            }
            user.setRole(body.role());
        }
        if (body.password() != null) {
            Usernames.requireStrongPassword(body.password());
            user.setPasswordHash(encoder.encode(body.password()));
        }
        return AuthDto.UserResponse.of(user);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable Long id, @AuthenticationPrincipal UserDetails principal) {
        AppUser user = users.findById(id).orElseThrow(() -> new NoSuchElementException("Usuario no encontrado"));
        if (user.getUsername().equals(principal.getUsername())) {
            throw new IllegalArgumentException("No puedes borrar tu propio usuario.");
        }
        if (user.getRole() == Role.ADMIN && users.countByRole(Role.ADMIN) <= 1) {
            throw new IllegalArgumentException("Debe quedar al menos un administrador.");
        }
        users.delete(user);
    }
}
