# syntax=docker/dockerfile:1
# Frontend de la Cofradía: Angular compilado y servido por nginx, que además reenvía /api al backend.
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
RUN apk add --no-cache apache2-utils \
 && touch /etc/nginx/auth.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/30-basic-auth.sh /docker-entrypoint.d/30-basic-auth.sh
RUN chmod +x /docker-entrypoint.d/30-basic-auth.sh
COPY --from=build /src/dist/web-cofradia/browser /usr/share/nginx/html
# Solo se sustituyen en la plantilla las variables API_* y los DNS del contenedor (los lee la imagen de nginx)
ENV NGINX_ENVSUBST_FILTER="^(API_|NGINX_LOCAL_RESOLVERS)" \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    API_UPSTREAM=http://api:8080
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
