# Cliente Angular del repertorio

La descripción del producto, arquitectura, arranque de MySQL/API y límites de la demo están en el [README del proyecto](../README.md).

## Desarrollo

Con Node.js 24 LTS y npm 11:

```bash
npm ci
npm start -- --host 127.0.0.1 --port 4300 --ssl=false
```

Abre http://localhost:4300. Las peticiones `/api` se redirigen a http://localhost:8080 usando `proxy.conf.json`. Entra con el usuario `admin` y la contraseña `admin-desarrollo` (la fija `API/docker-compose.yml` en local); la sesión la gestiona la API con una cookie.

El servidor tiene HTTPS configurado por defecto en `angular.json`. La opción `--ssl=false` permite arrancar en localhost sin certificados. Para grabar desde un móvil en la LAN, consulta [certs/generate.sh](certs/generate.sh).

## Compilación y pruebas

```bash
npm run build
npx playwright install chromium
npm run test:e2e
```

La compilación de producción se genera en `dist/web-cofradia/`. En un despliegue, el servidor debe servir el cliente, redirigir las rutas de Angular a `index.html` y enviar `/api` a la API.

Las pruebas e2e arrancan el frontend e interceptan las peticiones del backend. No necesitan una base de datos ni archivos de audio reales. Por defecto se ejecutan en Chromium y usan `http://localhost:4300`; `COFRADIA_FRONTEND_URL` permite escoger otro puerto. Con `CI=true` no se reutiliza un servidor existente.

- `npm run test:e2e:interfaz`: pruebas etiquetadas `@interfaz`.
- `npm run test:e2e:ui`: explorador interactivo de Playwright.
- `npx playwright show-report`: informe HTML de la última ejecución.
- `npx playwright test reproductor-editor.spec.ts`: regresiones del selector y editor de información.

Las capturas y trazas se guardan en `test-results/`; el informe, en `playwright-report/`. Ambos quedan fuera de Git. El script `npm test` corresponde al runner unitario de Angular; esta rama concentra su cobertura en Playwright y todavía no incorpora una batería unitaria propia.

## Organización

- `src/app/pages/`: repertorio, canciones y estudio.
- `src/app/layout/`: navegación y estructura de la aplicación.
- `src/app/info/`: editor, saneado de Markdown y diagramas.
- `src/app/audio-engine.ts`: reproducción sincronizada con Web Audio API.
- `src/styles/`: tokens y patrones visuales compartidos.
- `e2e/`: fixtures ficticios y pruebas de regresión.

Consulta [el sistema visual](docs/design-system.md) y [la revisión de interfaz](docs/revision-interfaz.md) antes de ampliar componentes. Las pruebas del cliente no sustituyen una validación con la API real ni una revisión de micrófono y Safari/iOS.
