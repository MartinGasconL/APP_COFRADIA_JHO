package es.cofradia.repertorio.auth;

import java.util.Locale;
import java.util.regex.Pattern;

/** Reglas comunes de nombres de usuario y contraseñas. */
final class Usernames {

    private static final Pattern VALID = Pattern.compile("[a-z0-9][a-z0-9._-]{2,39}");
    static final int MIN_PASSWORD_LENGTH = 10;

    private Usernames() {
    }

    /** Los usuarios no distinguen mayúsculas ni espacios alrededor (en el móvil se cuelan con facilidad). */
    static String normalize(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }

    static String requireValid(String username) {
        String value = normalize(username);
        if (!VALID.matcher(value).matches()) {
            throw new IllegalArgumentException(
                    "El usuario debe tener entre 3 y 40 caracteres: letras sin tilde, números, punto, guion o guion bajo.");
        }
        return value;
    }

    static void requireStrongPassword(String password) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException(
                    "La contraseña debe tener al menos " + MIN_PASSWORD_LENGTH + " caracteres.");
        }
        if (password.length() > 128) {
            throw new IllegalArgumentException("La contraseña no puede tener más de 128 caracteres.");
        }
    }
}
