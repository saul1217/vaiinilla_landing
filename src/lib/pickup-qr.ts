import { isStripePaymentConfirmedByBackend } from './stripe-status';
import type { DeliveryValidation, OrderDetail } from '../types/api';

const STORAGE_PREFIX = 'vaiinilla.buyer.pickup-qr.v1.';
const CODE_PREFIX = 'vaiinilla.buyer.pickup-code.v1.';

/** Fields the API may send as the staff-scan payload. Never treat folio as a QR secret. */
const QR_FIELD_KEYS = [
  'qr_token',
  'qrToken',
  'token_entrega',
  'token_qr',
  'codigo_qr',
  'codigo_retiro',
  'pickup_token',
  'pickup_code',
] as const;

const PICKUP_SURFACE_STATES: OrderDetail['estado'][] = ['listo'];
const RECOVER_STATES: OrderDetail['estado'][] = ['cobrado', 'preparando', 'listo', 'entregado'];

function storageKey(orderId: string): string {
  return `${STORAGE_PREFIX}${orderId}`;
}

function writeStore(store: Storage | undefined, orderId: string, token: string): void {
  if (!store) return;
  store.setItem(storageKey(orderId), token);
}

function readStore(store: Storage | undefined, orderId: string): string | null {
  if (!store) return null;
  return store.getItem(storageKey(orderId))?.trim() || null;
}

function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

let legacyPurged = false;

/**
 * VSEC-16: el QR y el código de recoger ya no se guardan en localStorage (quedaban para siempre en
 * el navegador). Se borran los que dejaron versiones anteriores, una vez por carga.
 */
export function purgeLegacyPickupStorage(): void {
  if (legacyPurged || typeof window === 'undefined') return;
  legacyPurged = true;
  try {
    const local = window.localStorage;
    const keys: string[] = [];
    for (let index = 0; index < local.length; index += 1) {
      const key = local.key(index);
      if (key && (key.startsWith(STORAGE_PREFIX) || key.startsWith(CODE_PREFIX))) keys.push(key);
    }
    keys.forEach((key) => local.removeItem(key));
  } catch {
    // Sin localStorage no hay nada que borrar.
  }
}

/** Solo para pruebas: vuelve a permitir la limpieza de localStorage. */
export function resetLegacyPickupPurgeForTests(): void {
  legacyPurged = false;
}

/**
 * El QR de recoger vive solo en sessionStorage (dura lo que la pestaña). En otra visita vuelve a
 * llegar del servidor: en el pedido, en el seguimiento o por GET /pedidos/:id/qr.
 */
export function rememberPickupQrToken(orderId: string, token: string | null | undefined): void {
  if (typeof window === 'undefined' || !token?.trim()) return;
  purgeLegacyPickupStorage();
  writeStore(sessionStore(), orderId, token.trim());
}

export function readPickupQrToken(orderId: string): string | null {
  if (typeof window === 'undefined') return null;
  purgeLegacyPickupStorage();
  return readStore(sessionStore(), orderId);
}

function asToken(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function pickupQrPayloadFromOrder(order: OrderDetail): string | null {
  const record = order as OrderDetail & Record<string, unknown>;
  for (const key of QR_FIELD_KEYS) {
    const value = asToken(record[key]);
    if (value) return value;
  }
  const codigo = asToken(record.codigo);
  if (codigo && codigo !== String(order.folio) && codigo !== `#${order.folio}`) {
    return codigo;
  }
  return null;
}

export function resolvePickupQrToken(order: OrderDetail): string | null {
  return pickupQrPayloadFromOrder(order) ?? readPickupQrToken(order.id);
}

export function persistPickupQrFromOrder(order: OrderDetail): string | null {
  const fromOrder = pickupQrPayloadFromOrder(order);
  if (fromOrder) rememberPickupQrToken(order.id, fromOrder);
  rememberPickupCode(order.id, order.codigo_recoger);
  return resolvePickupQrToken(order);
}

const PICKUP_CODE = /^\d{4}$/;

/**
 * Los 4 dígitos que el cliente dicta en la barra si no le escanean el QR. Llegan con el QR al crear
 * el pedido o al recuperarlo; se guardan igual que el QR, solo en sessionStorage.
 */
export function rememberPickupCode(orderId: string, code: string | null | undefined): void {
  if (typeof window === 'undefined' || !code || !PICKUP_CODE.test(code.trim())) return;
  purgeLegacyPickupStorage();
  sessionStore()?.setItem(`${CODE_PREFIX}${orderId}`, code.trim());
}

export function resolvePickupCode(order: OrderDetail): string | null {
  const fromOrder = order.codigo_recoger?.trim();
  if (fromOrder && PICKUP_CODE.test(fromOrder)) return fromOrder;
  if (typeof window === 'undefined') return null;
  purgeLegacyPickupStorage();
  const saved = sessionStore()?.getItem(`${CODE_PREFIX}${order.id}`)?.trim();
  return saved && PICKUP_CODE.test(saved) ? saved : null;
}

export function shouldShowPickupSurface(order: OrderDetail): boolean {
  if (!PICKUP_SURFACE_STATES.includes(order.estado)) return false;
  if (order.metodo_pago === 'stripe' && !isStripePaymentConfirmedByBackend(order)) return false;
  return true;
}

export function shouldShowPickupQr(order: OrderDetail, token: string | null | undefined): boolean {
  if (!token?.trim()) return false;
  if (!shouldShowPickupSurface(order)) return false;
  if (order.metodo_pago === 'stripe') return isStripePaymentConfirmedByBackend(order);
  return true;
}

/**
 * Un pedido en efectivo que todavía se paga en caja: por cobrar, o preparándose o listo sin pagar
 * (con «Cocina prepara antes de cobrar» avanza antes del cobro). Con el cobro con código (225) el
 * cliente enseña su código ahí. Sin `saldo_pendiente` (back anterior), solo por cobrar.
 */
export function owesAtCounter(order: OrderDetail): boolean {
  if (order.metodo_pago !== 'efectivo' || order.pago_diferido === true) return false;
  if (order.estado === 'por_cobrar') return true;
  if (order.estado !== 'preparando' && order.estado !== 'listo') return false;
  const due = Number(order.saldo_pendiente ?? '0');
  return Number.isFinite(due) && due > 0;
}

export function shouldRecoverPickupQr(order: OrderDetail): boolean {
  // Por pagar en caja: el back da el código solo si el negocio pide código para cobrar.
  if (owesAtCounter(order)) return true;
  if (!RECOVER_STATES.includes(order.estado)) return false;
  if (order.metodo_pago === 'stripe' && !isStripePaymentConfirmedByBackend(order)) return false;
  return true;
}

export function isShortPickupCode(token: string): boolean {
  return /^[A-Za-z0-9_-]{3,12}$/.test(token);
}

/** Lo que decide qué prueba enseña el cliente: cómo valida la entrega el negocio y si pide código al cobrar. */
export interface PickupRules {
  mode?: DeliveryValidation;
  cobroCodigo?: boolean;
}

/**
 * Qué se enseña en el panel (migraciones 225 y 227 del back):
 * - listo: la prueba que acepta la entrega; con «sin validar», ninguna.
 * - por cobrar en caja con el cobro con código: el cobro trata «sin validar» como QR o código.
 * - «solo código»: el QR va plegado, para cuando el código se bloquee tras 5 intentos.
 * Sin modo (back anterior), QR y código, como siempre.
 */
export function pickupProofs(
  order: OrderDetail,
  rules: PickupRules = {},
): { surface: boolean; code: boolean; qr: 'show' | 'folded' | 'hidden' } {
  const atCounter = owesAtCounter(order) && rules.cobroCodigo === true;
  const surface = shouldShowPickupSurface(order) || atCounter;
  if (!surface) return { surface: false, code: false, qr: 'hidden' };
  const mode = rules.mode === 'ninguna' && atCounter ? 'qr_o_codigo' : rules.mode;
  switch (mode) {
    case 'qr':
      return { surface, code: false, qr: 'show' };
    case 'codigo':
      return { surface, code: true, qr: 'folded' };
    case 'ninguna':
      return { surface, code: false, qr: 'hidden' };
    default:
      return { surface, code: true, qr: 'show' };
  }
}

/**
 * «Mi código»: los pedidos del día en el orden en que el cliente los necesita a la mano. Primero lo
 * listo, después lo que se paga en caja, lo que se prepara y al final lo entregado.
 */
const MY_CODE_RANK: Partial<Record<OrderDetail['estado'], number>> = {
  listo: 0,
  por_cobrar: 1,
  por_aceptar: 2,
  cobrado: 3,
  preparando: 3,
  entregado: 4,
};

export function myCodeOrders(orders: OrderDetail[], today: string): OrderDetail[] {
  return orders
    .filter((order) => order.estado in MY_CODE_RANK && (order.fecha_operativa ?? today) === today)
    .sort((a, b) => (MY_CODE_RANK[a.estado] ?? 9) - (MY_CODE_RANK[b.estado] ?? 9) || b.folio - a.folio);
}
