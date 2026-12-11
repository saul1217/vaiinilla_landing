import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';

/**
 * Las capturas no dependen de Google Fonts: desde CI la hoja de fonts.googleapis.com falla a veces
 * (`net::ERR_FAILED`) y la página queda pintada con la fuente de respaldo. Se sirve la misma hoja
 * (mismas familias y pesos que `index.html`) desde `@fontsource`, versión fija en package.json.
 * La app no cambia: sigue pidiendo Google Fonts; solo la prueba intercepta esas dos direcciones.
 */
const CARAS = [
  ...[400, 500, 600, 700, 800].map((peso) => ({ paquete: 'poppins', familia: 'Poppins', peso, estilo: 'normal' })),
  ...[600, 700].map((peso) => ({ paquete: 'poppins', familia: 'Poppins', peso, estilo: 'italic' })),
  ...[400, 500, 600, 700, 800, 900].map((peso) => ({ paquete: 'roboto', familia: 'Roboto', peso, estilo: 'normal' })),
];
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const ORIGEN_CSS = 'https://fonts.googleapis.com';
const ORIGEN_FUENTES = 'https://fonts.gstatic.com';

const require = createRequire(import.meta.url);

function archivo(cara: (typeof CARAS)[number]): string {
  const nombre = `${cara.paquete}-latin-${cara.peso}-${cara.estilo}.woff2`;
  let base: string;
  try {
    base = dirname(require.resolve(`@fontsource/${cara.paquete}/package.json`));
  } catch {
    throw new Error(`Falta @fontsource/${cara.paquete} (devDependency): corre npm ci. Sin ella las capturas saldrían con la fuente de respaldo.`);
  }
  const ruta = join(base, 'files', nombre);
  if (!existsSync(ruta)) throw new Error(`Falta la fuente ${ruta}: las capturas saldrían con la fuente de respaldo.`);
  return ruta;
}

function hoja(): string {
  return CARAS.map(
    (c) => `@font-face{font-family:'${c.familia}';font-style:${c.estilo};font-weight:${c.peso};font-display:swap;` +
      `src:url(${ORIGEN_FUENTES}/fixture/${c.paquete}-latin-${c.peso}-${c.estilo}.woff2) format('woff2');unicode-range:${LATIN}}`,
  ).join('\n');
}

export async function fuentesLocales(page: Page) {
  const rutas = new Map(CARAS.map((c) => [`${c.paquete}-latin-${c.peso}-${c.estilo}.woff2`, archivo(c)]));
  const css = hoja();
  await page.route(`${ORIGEN_CSS}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: css }),
  );
  await page.route(`${ORIGEN_FUENTES}/**`, (route) => {
    const ruta = rutas.get(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    if (!ruta) return route.abort('failed');
    return route.fulfill({ status: 200, contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(ruta) });
  });
}
