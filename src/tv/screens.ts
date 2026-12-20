/**
 * Pantallas de TV que anuncian los pedidos listos (Doop «TV · Pedidos listos»).
 * Lógica pura sin dependencias de red ni de DOM: folios, lugares, espera, reparto del tablero,
 * llamados nuevos y códigos de vinculación.
 */

export type ScreenPlatform = 'google_tv' | 'android_tv' | 'roku' | 'otra';
export type NameVisibility = 'solo_numero' | 'nombre_inicial';

export interface ScreenSettings {
  announceTakeaway: boolean;
  announceTable: boolean;
  announcePreorders: boolean;
  nameVisibility: NameVisibility;
  removeAfterMinutes: number;
  tone: boolean;
}

export interface TvOrder {
  id: string;
  folio: number;
  /** «Sofía R.»; null con «solo el número» o sin nombre. */
  name: string | null;
  destination: 'para_llevar' | 'en_espacio';
  pickupAtBar: boolean;
  preorder: boolean;
  place: { type: string; name: string } | null;
  readyAt: string;
}

export interface TvBoard {
  screen: {
    id: string;
    name: string;
    platform: ScreenPlatform;
    settings: ScreenSettings;
    testRequestedAt: string | null;
  };
  store: { name: string; logoUrl: string | null; timeZone: string };
  cashOpen: boolean;
  orders: TvOrder[];
  generatedAt: string;
}

/** Lo que se llama a pantalla completa: un pedido que acaba de quedar listo o el llamado de prueba. */
export interface TvCall {
  key: string;
  folio: string;
  name: string | null;
  place: string;
  test: boolean;
}

export const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIRING_RE = /^[A-HJ-NP-Z2-9]{6}$/;
/** Más de esto en el tablero ya no cabe con el panel de «Recién listo»: se pasa a páginas. */
export const HERO_LIMIT = 10;
export const PAGE_SIZE = 12;
/** A partir de aquí la tarjeta se marca en ámbar: lleva rato esperando. */
export const WAITING_LONG_MIN = 5;
export const CALL_MS = 6000;

/** «047»: el folio del día con tres cifras, igual que en el ticket. */
export function folioLabel(folio: number): string {
  return String(Math.max(0, Math.trunc(folio))).padStart(3, '0');
}

/** Dónde se recoge o a dónde va. */
export function placeLabel(order: Pick<TvOrder, 'destination' | 'pickupAtBar' | 'preorder' | 'place'>): string {
  if (order.preorder) return 'Encargo · Caja';
  if (order.destination === 'para_llevar') return 'Para llevar · Caja';
  const place = order.place?.name ?? 'Tu lugar';
  return order.pickupAtBar ? `${place} · Pasa a la barra` : `${place} · Te lo llevamos`;
}

export function minutesSince(iso: string, now: number): number {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.floor((now - at) / 60_000));
}

export function waitLabel(iso: string, now: number): string {
  const minutes = minutesSince(iso, now);
  return minutes < 1 ? 'Ahora' : `Hace ${minutes} min`;
}

export const waitingLong = (iso: string, now: number) => minutesSince(iso, now) >= WAITING_LONG_MIN;

export type BoardLayout =
  | { kind: 'empty' }
  | { kind: 'hero'; hero: TvOrder; rest: TvOrder[] }
  | { kind: 'pages'; pages: TvOrder[][] };

/**
 * Cómo se reparte el tablero (Doop TV10 y TV13). Con pocos pedidos, el más reciente en grande y los demás del más
 * nuevo al más viejo. Con muchos, todos en páginas del más viejo al más nuevo: quien lleva más esperando va primero.
 */
export function boardLayout(orders: TvOrder[]): BoardLayout {
  if (orders.length === 0) return { kind: 'empty' };
  const newest = [...orders].sort((a, b) => Date.parse(b.readyAt) - Date.parse(a.readyAt) || b.folio - a.folio);
  const [hero, ...rest] = newest;
  if (hero && newest.length <= HERO_LIMIT) return { kind: 'hero', hero, rest };
  const oldest = [...newest].reverse();
  const pages: TvOrder[][] = [];
  for (let i = 0; i < oldest.length; i += PAGE_SIZE) pages.push(oldest.slice(i, i + PAGE_SIZE));
  return { kind: 'pages', pages };
}

/**
 * Los pedidos que hay que llamar: los que no estaban en la consulta anterior. En la primera consulta no se llama a
 * nadie (al prender la tele no se anuncian veinte pedidos de golpe).
 */
export function newCalls(previous: ReadonlySet<string> | null, orders: TvOrder[]): TvCall[] {
  if (previous == null) return [];
  return orders
    .filter((o) => !previous.has(o.id))
    .sort((a, b) => Date.parse(a.readyAt) - Date.parse(b.readyAt))
    .map((o) => ({ key: o.id, folio: folioLabel(o.folio), name: o.name, place: placeLabel(o), test: false }));
}

/** El llamado de prueba que pide el gerente: solo si cambió desde lo último que vio la tele. */
export function testCall(previous: string | null | undefined, current: string | null): TvCall | null {
  if (previous === undefined || current == null || current === previous) return null;
  return {
    key: `prueba-${current}`,
    folio: '000',
    name: 'Llamado de prueba',
    place: 'Así se ve un pedido listo',
    test: true,
  };
}

/** Lo que el gerente escanea o teclea: el código de 6 letras o la liga del QR. null si no es un código posible. */
export function parsePairingCode(input: string): string | null {
  const last = input.trim().split('/').filter(Boolean).pop() ?? '';
  const code = last.replace(/[\s.\-·]/g, '').toUpperCase();
  return PAIRING_RE.test(code) ? code : null;
}

/** «K7P · 4QX»: en dos mitades para leerlo de lejos. */
export function pairingCodeLabel(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} · ${code.slice(3)}` : code;
}

/**
 * La liga del QR en el mismo sitio que abrió la tele (`window.location.origin` en quien la llama): develop apunta a
 * develop y producción a producción. Sin respaldo fijo a producción.
 */
export const pairingQrValue = (code: string, origin: string) => `${origin.replace(/\/$/, '')}/tv/${code}`;

/** «3:58»: lo que le queda al código. */
export function countdownLabel(expiresAt: string, now: number): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** «12:41» en la zona del negocio; si el navegador no la conoce, en la suya. */
export function clockLabel(now: number, timeZone: string | null): string {
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };
  try {
    return new Date(now).toLocaleTimeString('es-MX', timeZone ? { ...options, timeZone } : options);
  } catch {
    return new Date(now).toLocaleTimeString('es-MX', options);
  }
}

/** «Para llevar y en mesa» / «Solo en mesa» / «Nada»: el resumen de qué anuncia. */
export function announcesLabel(s: Pick<ScreenSettings, 'announceTakeaway' | 'announceTable' | 'announcePreorders'>) {
  const parts = [s.announceTakeaway && 'para llevar', s.announceTable && 'en mesa', s.announcePreorders && 'encargos']
    .filter(Boolean)
    .join(', ')
    .replace(/, ([^,]*)$/, ' y $1');
  return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : 'No anuncia nada';
}

export type CardTone = 'normal' | 'nuevo' | 'espera';

export function cardTone(order: TvOrder, now: number, newest: boolean): CardTone {
  if (newest) return 'nuevo';
  return waitingLong(order.readyAt, now) ? 'espera' : 'normal';
}

export const nameVisibilityLabel = (v: NameVisibility) =>
  v === 'solo_numero' ? 'Solo el número' : 'Número, nombre e inicial';

export const platformLabel = (p: ScreenPlatform) =>
  ({ google_tv: 'Google TV', android_tv: 'Android TV', roku: 'Roku', otra: 'Otra tele' })[p];
