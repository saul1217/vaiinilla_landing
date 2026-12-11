# QA de interfaz y accesibilidad (QA-048)

Capturas comparadas, axe, pruebas de teclado y Lighthouse CI para `/pedir`, menú de tienda, canchas, «Mis pedidos» y «Mis reservas».

## Cómo corre

- Contra el preview de Vercel del mismo commit y la API de develop: `E2E_BASE_URL=<preview> npm run test:ui`.
- Datos del establecimiento de CI: la tienda ya existe en develop y `/dev/test-setup` no la siembra (ese endpoint solo crea `sandbox-agentes`). Sus horarios, productos y fotos son fijos; un cambio ahí altera las capturas. Slugs por defecto `ci-vaiinilla` (la tienda de CI de develop, la misma de `e2e/`, o `E2E_PLACE_SLUG`); se cambian con `E2E_UI_SHOP_SLUG` y `E2E_UI_COURTS_SLUG`. «Mis pedidos» y «Mis reservas» usan `E2E_CLIENTE_EMAIL` y `E2E_PASSWORD`.
- Lighthouse CI: `npm run lhci` con `lighthouserc.json` (umbrales de performance, accesibilidad y buenas prácticas en `/pedir`, canchas y menú). Se ejecuta con el preview como `--collect.url` absoluto.

## Estabilidad

- Reloj fijo con `page.clock` (`2026-10-20T15:00:00Z`), zona `America/Mexico_City`.
- Animaciones y transiciones desactivadas; horas, contadores y folios ocultos (`VOLATILE_SELECTORS` en `e2e-ui/support.ts`; para ocultar otro elemento basta `data-volatile`).
- Cada captura espera a que terminen las fuentes, la red y a que aparezca el contenido sembrado.
- Tamaños 390x844 y 1280x800, tema claro y oscuro.
- `mis-pedidos` (`live: true` en `SCREENS`) no espera `networkidle`: la mesa compartida mantiene abierto un canal de avisos (SSE, `lib/live-events.ts`) y la red nunca queda en reposo. Espera su contenido, que se vaya el esqueleto de carga y un respiro de 500 ms. Toda pantalla nueva que escuche avisos va con `live: true`. Como `document.fonts.ready` puede resolverse antes de que baje la fuente, `stabilize` con `live` pide primero cada combinación familia/peso/estilo del texto visible con `document.fonts.load`.
- En las capturas, toda imagen de otro origen (fotos de negocios y productos de develop) se sirve como una imagen fija (`imagenesFijas`), para que no dependa de dónde viva el almacenamiento. Lo propio (`/vaini`, `/brand`) sigue real.
- En `/pedir` solo se deja la tienda de CI en la respuesta de la API, para que un negocio nuevo no cambie la captura.

## Fuentes

Las pruebas no usan Google Fonts: desde CI la hoja de `fonts.googleapis.com` falla a veces (`net::ERR_FAILED`) y la página se pinta con la fuente de respaldo. `e2e-ui/fuentes.ts` intercepta `fonts.googleapis.com` y `fonts.gstatic.com` en todas las pantallas y sirve las mismas familias y pesos que `index.html` (Poppins y Roboto, subconjunto latino) desde `@fontsource` (devDependency con versión fija). La app sigue pidiendo Google Fonts. `playwright.ui.config.ts` bloquea el service worker de la PWA (`serviceWorkers: 'block'`), que pedía las fuentes por su cuenta y no pasaba por `page.route`. Si una cara falla o falta, `stabilize` lanza «Fuentes no disponibles» en vez de capturar con la de respaldo. Al cambiar las familias o pesos de `index.html`, actualiza la lista de `fuentes.ts`; al subir la versión de `@fontsource`, regenera las capturas.

## Corridas bloqueadas (datos de develop)

Si la API responde 5xx, falla la red hacia `/api/v1/` o no aparece el contenido sembrado, la prueba se **omite** con anotación `bloqueada` (`BLOQUEADA por datos/API de develop`). No cuenta como regresión y, al omitirse antes de comparar, no escribe ni modifica capturas. Las referencias no se actualizan en una corrida bloqueada.

## Referencias de capturas

Solo se generan en el contenedor fijo de Playwright en CI (`mcr.microsoft.com/playwright:v<versión de @playwright/test>-noble`) con `PLAYWRIGHT_CONTAINER=1 npx playwright test -c playwright.ui.config.ts visual --update-snapshots`. `playwright.ui.config.ts` rechaza `--update-snapshots` fuera de ese contenedor. Las referencias quedan en `e2e-ui/__screenshots__/`.

Corre `qa-interfaz` a mano con `update_snapshots`, baja el artefacto `capturas-referencia` y súbelo a `e2e-ui/__screenshots__/`: sin ese commit, cada prueba falla con «snapshot doesn't exist», no por diferencias.

## axe

Bloquea solo violaciones `serious` y `critical` (WCAG 2/2.1 A y AA, 390 px, ambos temas). Excepciones en `e2e-ui/a11y-exceptions.json`; cada una exige `ticket` con formato `owner/repo#N`.

## Teclado y estados

Escape cierra la hoja de producto y devuelve el foco; objetivos táctiles de 44 px; sin desbordamiento horizontal a 390 px; estados de error, vacío y carga sin pantalla en blanco.

## Workflow de CI

La integración de GitHub Actions no se pudo subir desde esta automatización (no puede modificar `.github/workflows`). Ejemplo en `docs/qa-interfaz.workflow.yml.example`.
