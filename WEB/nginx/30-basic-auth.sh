#!/bin/sh
# Activa autenticación básica si hay usuario y contraseña; si no, deja la configuración vacía.
set -e
if [ -n "${BASIC_AUTH_USER:-}" ] && [ -n "${BASIC_AUTH_PASSWORD:-}" ]; then
  htpasswd -bc /etc/nginx/.htpasswd "$BASIC_AUTH_USER" "$BASIC_AUTH_PASSWORD" >/dev/null 2>&1
  printf 'auth_basic "Cofradia";\nauth_basic_user_file /etc/nginx/.htpasswd;\n' > /etc/nginx/auth.conf
  echo "30-basic-auth: autenticación básica activada"
else
  : > /etc/nginx/auth.conf
  echo "30-basic-auth: sin autenticación (define BASIC_AUTH_USER y BASIC_AUTH_PASSWORD para activarla)"
fi
