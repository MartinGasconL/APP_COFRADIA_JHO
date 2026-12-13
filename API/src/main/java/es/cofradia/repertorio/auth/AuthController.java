package es.cofradia.repertorio.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository contextRepository;
    private final CsrfAuthenticationStrategy csrfRotation;
    private final LoginAttempts attempts;
    private final AppUserRepository users;
    private final PasswordEncoder encoder;

    public AuthController(AuthenticationManager authenticationManager, SecurityContextRepository contextRepository,
                          CookieCsrfTokenRepository csrfTokens, LoginAttempts attempts,
                          AppUserRepository users, PasswordEncoder encoder) {
        this.authenticationManager = authenticationManager;
        this.contextRepository = contextRepository;
        this.csrfRotation = new CsrfAuthenticationStrategy(csrfTokens);
        // Con el mismo manejador que el filtro: la respuesta del login ya lleva la cookie del token nuevo.
        this.csrfRotation.setRequestHandler(new SpaCsrfTokenRequestHandler());
        this.attempts = attempts;
        this.users = users;
        this.encoder = encoder;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody AuthDto.LoginRequest body,
                                   HttpServletRequest request, HttpServletResponse response) {
        String username = Usernames.normalize(body.username());
        if (attempts.isLocked(username)) {
            return problem(HttpStatus.TOO_MANY_REQUESTS,
                    "Demasiados intentos fallidos. Espera unos minutos antes de volver a probar.");
        }
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(username, body.password()));
        } catch (AuthenticationException ex) {
            attempts.failed(username);
            return problem(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos.");
        }
        attempts.succeeded(username);

        // Sesión nueva tras autenticar (evita la fijación de sesión) y token CSRF nuevo.
        HttpSession previous = request.getSession(false);
        if (previous != null) previous.invalidate();
        request.getSession(true);
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);
        csrfRotation.onAuthentication(authentication, request, response);

        return ResponseEntity.ok(toMe(authentication));
    }

    /** Usuario de la sesión actual, o 401 si no hay sesión (el frontend lo consulta al arrancar). */
    @GetMapping("/me")
    public ResponseEntity<?> me(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof UserDetails)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(toMe(authentication));
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void changePassword(@AuthenticationPrincipal UserDetails principal,
                               @Valid @RequestBody AuthDto.ChangePasswordRequest body) {
        AppUser user = users.findByUsername(principal.getUsername()).orElseThrow(NoSuchElementException::new);
        if (!encoder.matches(body.currentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("La contraseña actual no es correcta.");
        }
        Usernames.requireStrongPassword(body.newPassword());
        user.setPasswordHash(encoder.encode(body.newPassword()));
    }

    private static AuthDto.Me toMe(Authentication authentication) {
        UserDetails user = (UserDetails) authentication.getPrincipal();
        Role role = user.getAuthorities().stream()
                .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                .filter(r -> r.equals(Role.ADMIN.name()))
                .findFirst().map(Role::valueOf).orElse(Role.SOCIO);
        return new AuthDto.Me(user.getUsername(), role);
    }

    private static ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail) {
        return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, detail));
    }
}
