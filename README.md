# Repertorio de la Cofradía

Aplicación para preparar los ensayos de una cofradía de tambores y bombos: consultar marchas, escuchar instrumentos por separado o simultáneamente y practicar fragmentos con sus indicaciones.

El proyecto combina un cliente Angular, una API Spring Boot y almacenamiento de audio. La interfaz utiliza una paleta granate y crema con superficies translúcidas, navegación adaptable y una tipografía servida localmente.

![Repertorio en escritorio](WEB/docs/images/repertorio-desktop.png)

## Funcionalidades

- Repertorio con búsqueda y filtros de uso, pregunta/respuesta y desfase.
- Reproducción sincronizada mediante Web Audio API, velocidad ajustable y metrónomo.
- Selección de tambor, bombo, dos desfases de bombo y grabación completa.
- Cronograma de fragmentos con notas e intervalos de audio por pista.
- Administración de canciones, subida de audio y grabación con micrófono.
- Borradores de estudio con ramas alternativas y reordenación de partes.
- Información en Markdown, con vista previa, imágenes, vídeos y diagramas Mermaid.

## Arquitectura

| Capa                                   | Responsabilidad                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `WEB/` — Angular 21, TypeScript y SCSS | Rutas y formularios, estado con signals, reproducción en el navegador y sistema visual compartido. |
| `API/` — Java 17 y Spring Boot 3       | API REST, validación, persistencia con JPA y procesamiento asíncrono de audio.                     |
| MySQL 8 y Flyway                       | Datos de canciones, pistas y secciones; evolución del esquema mediante migraciones.                |
| FFmpeg y almacenamiento local          | Conversión de los archivos subidos y lectura de su duración.                                       |
| Playwright                             | Regresiones de navegación, distribución, teclado y controles con una API simulada.                 |

El navegador solicita `/api` al mismo origen. En desarrollo, Angular lo redirige a `localhost:8080` mediante su proxy. La API guarda los metadatos en MySQL y los archivos fuera de la base de datos. Mermaid se carga bajo demanda cuando hay diagramas.

## Arranque local

Requisitos: Git, Node.js 24 LTS, npm 11 y Docker con Compose. La opción con contenedores incluye Java, Maven y FFmpeg para la API.

```bash
git clone https://github.com/MartinGasconL/APP_COFRADIA_JHO.git
cd APP_COFRADIA_JHO
cd API
docker compose up -d --build
```

En otra terminal, desde la raíz del repositorio:

```bash
cd WEB
npm ci
npm start -- --host 127.0.0.1 --port 4300 --ssl=false
```

Abre **http://localhost:4300**. Entra con **admin / admin-desarrollo** (contraseña inicial que fija `API/docker-compose.yml` solo en local; cámbiala en «Mi cuenta»). La API escucha en el puerto 8080 y MySQL se expone localmente en el 3307. El repertorio puede estar vacío: crea una canción desde Administración y sube un audio propio para probarlo.

Para detener los contenedores conservando los datos, ejecuta `docker compose down` desde `API/`. Los datos y archivos se conservan en volúmenes de Docker.

En Windows también puedes usar `npm.cmd` si PowerShell bloquea `npm.ps1`.

### Micrófono y acceso desde móvil

En el ordenador utiliza `localhost` y concede permiso al micrófono. Para acceder mediante una IP de la red local, la grabación requiere HTTPS y un certificado de confianza en el dispositivo. El script [WEB/certs/generate.sh](WEB/certs/generate.sh) documenta la generación de certificados locales con Bash y OpenSSL. No se incluyen claves privadas en el repositorio.

## Verificación

Desde `WEB/`:

```bash
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```

Playwright arranca el servidor de desarrollo en el puerto 4300. Utiliza datos ficticios y audio silencioso, intercepta la API y no necesita MySQL ni escribe en una base real. Usa un puerto libre para evitar reutilizar otra instancia; por ejemplo, en PowerShell: `$env:COFRADIA_FRONTEND_URL='http://localhost:4399'`.

Las pruebas cubren ventanas de 320, 390, 768, 1024 y 1440 px, selección de pistas, navegación, formularios, foco de diálogos, guardado simulado y renderizado de Markdown. El detalle de resultados y límites está en [la revisión de interfaz](WEB/docs/revision-interfaz.md).

## Integración y despliegue

Los workflows de [.github/workflows](.github/workflows) separan la barrera de calidad del despliegue:

| Workflow         | Cuándo                                     | Qué hace                                                                                                                                                                |
| ---------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci-api.yml`     | Push y PR a `main` y `release/**`          | `mvn test` contra un MySQL efímero: Flyway aplica todas las migraciones desde cero e Hibernate valida el esquema. En los PR impide modificar migraciones ya publicadas. |
| `ci-web.yml`     | Push y PR a `main` y `release/**`          | `npm ci` y compilación de producción de Angular.                                                                                                                        |
| `docker-api.yml` | Etiqueta `api-vX.Y.Z` o `api-vX.Y.Z-pre.N` | Repite `ci-api`, publica la imagen en GHCR y la despliega con Podman Compose en un runner propio.                                                                       |
| `docker-web.yml` | Etiqueta `web-vX.Y.Z` o `web-vX.Y.Z-pre.N` | Repite `ci-web`, publica la imagen nginx en GHCR y la despliega del mismo modo.                                                                                         |

Las etiquetas con `-pre.` van al entorno `pre`; el resto, a `prod`. Cada entorno tiene su propio servidor y su runner, que se distinguen por la etiqueta del runner: `pre` (servidor de casa) y `prod` (VPS). Cada entorno de GitHub define sus propias variables y secretos:

- Variables: `COFRADIA_DOCKER_NETWORK`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `CORS_ORIGINS` y, opcionalmente, `BASIC_AUTH_USER`.
- Secretos: `DB_PASSWORD`, `ADMIN_INITIAL_PASSWORD` (contraseña inicial del usuario `admin`) y, si se usa autenticación básica, `BASIC_AUTH_PASSWORD`.

Los ficheros de Compose de producción están en [deploy/](deploy). La API guarda los archivos subidos en el volumen `cofradia-<entorno>-media`, que se conserva entre despliegues. nginx sirve el cliente y reenvía `/api` a la API del mismo entorno. En producción la web se publica con Cloudflare Tunnel: el servidor no abre ningún puerto.

## Estado y límites

Este repositorio es un proyecto en desarrollo y una muestra de portfolio. La API exige sesión: cookie `HttpOnly`/`Secure`/`SameSite=Lax`, protección CSRF, contraseñas con BCrypt, bloqueo temporal tras 5 intentos fallidos y dos roles (`ADMIN` gestiona; `SOCIO` solo consulta). La contraseña inicial del usuario `admin` se toma del secreto `ADMIN_INITIAL_PASSWORD` de cada entorno la primera vez que arranca; después se cambia desde la aplicación. Las subidas admiten hasta 95 MB.

La batería automatizada usa Chromium y una API simulada. La persistencia real, la grabación física y Safari/iOS necesitan comprobaciones de integración independientes.

La gestión de socios, inventario y préstamos se desarrolla en una rama separada y no forma parte de esta versión del repertorio.

## Decisiones de interfaz

Los tokens de color, superficies, controles y patrones comunes viven en `WEB/src/styles/`. Las tarjetas repetidas evitan desenfoques independientes; los controles conservan foco visible y los componentes contemplan movimiento y transparencia reducidos. El diseño y sus criterios están documentados en [el sistema visual](WEB/docs/design-system.md).

Manrope se distribuye con su [licencia OFL](WEB/public/fonts/manrope-OFL.txt). Para una demo compartida, utiliza grabaciones e imágenes que tengas permiso para publicar.
