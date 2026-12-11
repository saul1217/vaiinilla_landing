import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import { fuentesLocales } from './fuentes';

function loadEnv(): Record<string, string> {
  try {
    const lines = readFileSync(resolve(process.cwd(), '.env.e2e.local'), 'utf8').split('\n');
    return Object.fromEntries(
      lines.filter((line) => line.includes('=')).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
    );
  } catch {
    return {};
  }
}

export const env = { ...loadEnv(), ...process.env };

// Tienda de CI de develop (ci-vaiinilla): dato fijo de esa base, /dev/test-setup no la siembra.
export const SHOP_SLUG = env.E2E_UI_SHOP_SLUG ?? env.E2E_PLACE_SLUG ?? 'ci-vaiinilla';
export const COURTS_SLUG = env.E2E_UI_COURTS_SLUG ?? env.E2E_PLACE_SLUG ?? 'ci-vaiinilla';
export const FROZEN_NOW = new Date('2026-10-20T15:00:00.000Z');
export const THEMES = ['light', 'dark'] as const;
export const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844 },
  { name: '1280x800', width: 1280, height: 800 },
] as const;

// Horas, contadores y folios cambian entre corridas: se ocultan, no se comparan.
export const VOLATILE_SELECTORS = [
  'time',
  '[data-volatile]',
  '.alumno-track-card__folio',
  '.alumno-pickup__folio',
  '.alumno-res__now',
  '.alumno-res__now-badge',
  '.alumno-res__hours-count',
  '.alumno-res__expired',
  '.alumno-res__hour-time',
  '.alumno-codesheet__slots',
];

const STABLE_CSS = `
*, *::before, *::after {
  animation: none !important;
  transition: none !important;
  caret-color: transparent !important;
  scroll-behavior: auto !important;
}
${VOLATILE_SELECTORS.join(',\n')} { visibility: hidden !important; }
`;

type ApiProblem = { status: number; url: string };

export const test = base.extend<{ prepared: Page; apiProblems: ApiProblem[] }>({
  // eslint-disable-next-line no-empty-pattern
  apiProblems: async ({}, provide) => {
    await provide([]);
  },
  prepared: async ({ page, apiProblems }, provide) => {
    await fuentesLocales(page);
    await page.clock.install({ time: FROZEN_NOW });
    await page.clock.setFixedTime(FROZEN_NOW);
    page.on('response', (response) => {
      if (response.url().includes('/api/v1/') && response.status() >= 500) {
        apiProblems.push({ status: response.status(), url: response.url() });
      }
    });
    page.on('requestfailed', (request) => {
      if (request.url().includes('/api/v1/')) apiProblems.push({ status: 0, url: request.url() });
    });
    await provide(page);
  },
});

export { expect };

// Pantallas con un canal de avisos abierto (lib/live-events.ts, SSE) nunca quedan en reposo de red.
type ReadyOptions = { live?: boolean };

// Respiro corto tras cargar una pantalla con canal de avisos: deja pintar lo que llegó con la última lectura.
const LIVE_BREATH_MS = 500;

// Sin networkidle, `document.fonts.ready` puede resolverse antes de que la fuente empiece a bajar y la
// captura sale con la de respaldo. Se pide cada combinación familia/peso/estilo que usa el texto visible,
// con ese mismo texto (las fuentes de Google se parten por rango de caracteres), y se espera a que baje.
async function cargarFuentesUsadas(page: Page) {
  await page.evaluate(async () => {
    const usos = new Map<string, string>();
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      const texto = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim();
      if (!texto) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const clave = `${st.fontStyle} ${st.fontWeight} 16px ${st.fontFamily}`;
      usos.set(clave, (usos.get(clave) ?? '') + texto);
    }
    // Una cara que falla (red, 404) rechaza `load`: no debe tumbar la prueba, el diagnóstico la deja anotada.
    await Promise.allSettled(Array.from(usos, ([fuente, texto]) => document.fonts.load(fuente, texto)));
  });
}

// La captura no se toma con la fuente de respaldo: si una cara falló o las de la app no están, la prueba falla.
async function exigirFuentes(page: Page) {
  const problema = await page.evaluate(() => {
    const caras: FontFace[] = [];
    document.fonts.forEach((f) => caras.push(f));
    const malas = caras.filter((f) => f.status === 'error').map((f) => `${f.family} ${f.weight} ${f.style}`);
    if (malas.length) return `caras con error: ${malas.join(', ')}`;
    if (!caras.some((f) => f.family.replace(/['"]/g, '') === 'Roboto')) return 'no hay ninguna cara de Roboto registrada (la hoja de fuentes no llegó)';
    if (!caras.some((f) => f.family.replace(/['"]/g, '') === 'Poppins')) return 'no hay ninguna cara de Poppins registrada (la hoja de fuentes no llegó)';
    return '';
  });
  if (problema) throw new Error(`Fuentes no disponibles, no se captura con la de respaldo: ${problema}`);
}

export async function stabilize(page: Page, { live = false }: ReadyOptions = {}) {
  await page.addStyleTag({ content: STABLE_CSS });
  await cargarFuentesUsadas(page);
  await page.evaluate(() => document.fonts.ready);
  await exigirFuentes(page);
  // Con un canal de avisos abierto, networkidle espera hasta el timeout de la prueba: no se usa.
  if (!live) await page.waitForLoadState('networkidle').catch(() => undefined);
}

// Falla por datos de develop (API caída, tienda sin sembrar) => bloqueada, no regresión.
// Una corrida bloqueada se omite: no compara ni escribe capturas, así que no toca las referencias.
export function skipIfBlocked(apiProblems: ApiProblem[], extra?: string) {
  if (apiProblems.length || extra) {
    const detail = apiProblems.map((p) => `${p.status} ${p.url}`).join(' | ') || extra;
    test.info().annotations.push({ type: 'bloqueada', description: String(detail) });
    test.skip(true, `BLOQUEADA por datos/API de develop (no es regresión): ${detail}`);
  }
}

// Diagnóstico de fuentes en pantallas live: deja en la anotación `fuentes` (y en el log) qué pidió la
// página a Google Fonts y cómo quedó cada tipografía, para saber si la de respaldo sale por un error
// de red, una cancelación o por el `font-display`. No cambia el comportamiento de la prueba.
function vigilarFuentes(page: Page) {
  const peticiones: string[] = [];
  const fuente = (url: string) => /fonts\.(googleapis|gstatic)\.com|\.(woff2?|ttf|otf)(\?|$)/.test(url);
  page.on('requestfinished', async (r) => {
    if (!fuente(r.url())) return;
    const res = await r.response().catch(() => null);
    peticiones.push(`${res?.status() ?? '?'}${res?.fromServiceWorker() ? ' sw' : ''} ${r.url().slice(0, 90)}`);
  });
  page.on('requestfailed', (r) => {
    if (fuente(r.url())) peticiones.push(`FALLA ${r.failure()?.errorText ?? '?'} ${r.url().slice(0, 90)}`);
  });
  return async () => {
    const estado = await page.evaluate(() => ({
      caras: (() => { const todas: FontFace[] = []; document.fonts.forEach((f) => todas.push(f)); return todas; })().map((f) => `${f.family} ${f.weight} ${f.style} ${f.unicodeRange.slice(0, 18)}=${f.status}`),
      h1: (() => {
        const el = document.querySelector('h1');
        if (!el) return 'sin h1';
        const st = getComputedStyle(el);
        return `${st.fontFamily} | peso ${st.fontWeight} | Roboto ${st.fontWeight} cargada=${document.fonts.check(`${st.fontWeight} 16px Roboto`, el.textContent ?? '')}`;
      })(),
    }));
    const texto = [`peticiones: ${peticiones.join(' ; ') || 'ninguna'}`, `h1: ${estado.h1}`, `caras: ${estado.caras.join(' ; ')}`].join('\n');
    test.info().annotations.push({ type: 'fuentes', description: texto });
    console.log(`[fuentes] ${test.info().title}\n${texto}`);
  };
}

export async function gotoReady(
  page: Page,
  path: string,
  apiProblems: ApiProblem[],
  readyLocator?: string,
  options: ReadyOptions = {},
) {
  const { live = false } = options;
  const informarFuentes = live ? vigilarFuentes(page) : null;
  const response = await page.goto(path);
  skipIfBlocked(apiProblems, response && response.status() >= 500 ? `HTTP ${response.status()} en ${path}` : undefined);
  // Las pantallas con canal de avisos abierto (mis-pedidos) esperan su contenido, no el reposo de red.
  if (!live) await page.waitForLoadState('networkidle').catch(() => undefined);
  if (readyLocator) {
    const ready = await page
      .locator(readyLocator)
      .first()
      .waitFor({ timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    skipIfBlocked(apiProblems, ready ? undefined : `no apareció ${readyLocator} en ${path} (datos sembrados ausentes)`);
  }
  if (live) {
    // Sin networkidle no hay señal de que terminó de leer: se espera a que se vaya el esqueleto de carga.
    // Pueden ser varios (mesa compartida y pedidos): se esperan todos.
    const loaded = await expect(page.locator('.alumno-skeleton'))
      .toHaveCount(0, { timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    skipIfBlocked(apiProblems, loaded ? undefined : `el esqueleto de carga no se fue en ${path} (la API de develop no respondió a tiempo)`);
    await page.waitForTimeout(LIVE_BREATH_MS);
  }
  skipIfBlocked(apiProblems);
  await stabilize(page, options);
  await informarFuentes?.();
}

/**
 * Las fotos del negocio y de los productos de develop viven en un almacenamiento externo que cambia o
 * desaparece (la portada y la foto de «CI Tacos de prueba» dejaron de cargar y las capturas guardarían
 * una imagen rota). Se sirve una imagen fija para todo lo que no sea del mismo origen que la app;
 * lo propio (/vaini, /brand, íconos) sigue real.
 */
export async function imagenesFijas(page: Page) {
  const baseURL = test.info().project.use.baseURL;
  if (!baseURL) return;
  const appOrigin = new URL(baseURL).origin;
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (request.resourceType() !== 'image' || new URL(request.url()).origin === appOrigin) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#9aa08f"/></svg>',
    });
  });
}

/**
 * /pedir lista todos los negocios de develop: con otro negocio cambiaría la altura de la captura
 * y una máscara no lo evita. Deja solo la tienda de CI en la respuesta real.
 */
export async function soloTiendaDeCi(page: Page) {
  await page.route(/\/publico\/establecimientos(\?|$)/, async (route) => {
    const response = await route.fetch();
    const body = (await response.json().catch(() => null)) as { data?: { slug: string }[] | null } | null;
    // Si develop responde con error (data: null), la respuesta pasa tal cual y gotoReady la marca bloqueada.
    if (!response.ok() || !Array.isArray(body?.data)) return route.fulfill({ response });
    await route.fulfill({
      response,
      json: { ...body, data: body.data.filter((place) => place.slug === SHOP_SLUG) },
    });
  });
}

export async function signIn(page: Page) {
  if (!env.E2E_CLIENTE_EMAIL || !env.E2E_PASSWORD) {
    test.skip(true, 'BLOQUEADA: falta la cuenta cliente de CI (E2E_CLIENTE_EMAIL / E2E_PASSWORD).');
  }
  await page.goto('/cuenta');
  // Sin cuenta, /cuenta abre primero la portada; el formulario aparece tras «Entrar a mi cuenta».
  await page.getByRole('button', { name: 'Entrar a mi cuenta', exact: true }).click();
  await page.getByLabel(/correo/i).first().fill(env.E2E_CLIENTE_EMAIL!);
  await page.getByLabel(/contraseña/i).first().fill(env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const heading = page.getByRole('heading', { name: 'Entrar a mi cuenta' });
  const alert = page.getByRole('alert').first();
  const outcome = await Promise.race([
    heading.waitFor({ state: 'hidden', timeout: 45_000 }).then(() => 'ok' as const),
    alert.waitFor({ state: 'visible', timeout: 45_000 }).then(() => 'alert' as const),
  ]);
  if (outcome === 'ok') return;
  const message = (await alert.innerText()).trim();
  // Que la contraseña no quede en el snapshot de la página que guarda el reporte.
  await page.getByLabel(/contraseña/i).first().fill('');
  // Un rechazo de configuración de Firebase (referer/dominio no autorizado) no es una regresión de la interfaz.
  test.skip(
    /no está autorizado|referer|requests-from|unauthorized-domain|api-key|app-not-authorized/i.test(message),
    `BLOQUEADA por configuración de Firebase en develop-e2e: ${message}`,
  );
  throw new Error(`Inicio de sesión rechazado: ${message}`);
}

export const SCREENS = [
  { key: 'pedir', path: '/pedir', ready: '.alumno-discovery', auth: false, live: false },
  { key: 'menu-tienda', path: `/e/${SHOP_SLUG}`, ready: '.alumno-product', auth: false, live: false },
  { key: 'canchas', path: `/e/${COURTS_SLUG}/canchas`, ready: '.alumno-res', auth: false, live: false },
  // live: la mesa compartida abre un canal de avisos (SSE) que nunca cierra, así que no hay reposo de red.
  { key: 'mis-pedidos', path: '/cuenta/pedidos', ready: 'h1', auth: true, live: true },
] as const;
