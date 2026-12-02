import { resolveStaffAppUrl } from '../lib/env';

export type OrderStatus =
  | 'por_aceptar'
  | 'por_cobrar'
  | 'cobrado'
  | 'preparando'
  | 'listo'
  | 'entregado'
  | 'cancelado'
  | 'no_recogido'
  | 'expirado';

export type PaymentMethod = 'stripe' | 'efectivo' | 'saldo';
export type EstablishmentKind =
  | 'cafeteria'
  | 'restaurante'
  | 'padel'
  | 'bar'
  | 'food_truck'
  | 'drive_thru'
  | 'comedor'
  | 'evento'
  | 'boliche';
export type SpaceKind = 'mesa' | 'barra' | 'cancha' | 'drive_thru' | 'asiento';
export type OrderDestination = 'para_llevar' | 'en_espacio' | 'a_domicilio';
export type OperationalRole = 'cliente' | 'cajero' | 'cocina' | 'admin' | 'mesero';

export type StripePaymentStatus =
  | 'pendiente_pago'
  | 'processing'
  | 'requires_action'
  | 'confirmado'
  | 'fallido'
  | 'cancelado'
  | 'pendiente_reembolso'
  | 'reembolsando'
  | 'reembolsado';

export interface ApiEnvelope<T> {
  data: T;
  meta: {
    cursor?: string | null;
    [key: string]: unknown;
  };
  error: null;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorEnvelope {
  data: null;
  meta?: Record<string, unknown>;
  error: ApiErrorBody;
}

/** Video del local: enlace https que la ficha pública muestra a los clientes. */
export interface StoreVideo {
  titulo: string;
  url: string;
}

export interface PublicEstablishment {
  /** Tarjeta: solo si el dueño la activó en su panel. Ausente (backend viejo) = no se ofrece. */
  acepta_tarjeta?: boolean;
  /** Permite pagar al final: sin sesión, lo dice la ficha pública. */
  permite_pago_al_final?: boolean;
  /** `false` = no cobra en caja: quien pide sin cuenta tiene que entrar. Ausente = sí. */
  permite_pago_en_caja?: boolean;
  /** Saldo y recargas: el dueño puede apagarlo. Ausente (backend viejo) = sí hay saldo. */
  permite_saldo?: boolean;
  /** La tienda tiene el asistente de pedidos para clientes (`asistente_modo = 'ambos'`). Ausente = sí. */
  asistente_clientes?: boolean;
  id: string;
  nombre: string;
  slug: string;
  identificador_cliente_etiqueta: string;
  identificador_cliente_obligatorio: boolean;
  /** Sin «pedir sin cuenta» en este negocio (migración 228). Ausente en un back anterior = se pide sin cuenta. */
  cuenta_obligatoria?: boolean;
  tipo?: EstablishmentKind;
  // Public profile (backend migrations 39–40); null until the business fills it in.
  descripcion?: string | null;
  imagen_url?: string | null;
  direccion?: string | null;
  horario?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  tiktok_url?: string | null;
  whatsapp_url?: string | null;
  sitio_web_url?: string | null;
  /** El negocio entrega a domicilio. Ausente (backend viejo) = no. */
  reparto_activo?: boolean;
  /** Videos del local (hasta 5). Ausente (backend viejo) = no hay videos. */
  videos_local?: StoreVideo[];
}

export interface CatalogCategory {
  id: number;
  nombre: string;
  orden: number;
}

export interface CatalogOption {
  id: number;
  nombre: string;
  precio_extra: string;
}

export interface CatalogOptionGroup {
  id: number;
  nombre: string;
  min_selecciones: number;
  max_selecciones: number;
  opciones: CatalogOption[];
}

export interface CatalogProduct {
  id: number;
  categoria_id: number;
  estacion_preparacion: 'cocina' | 'caja';
  nombre: string;
  descripcion: string | null;
  ingredientes: string | null;
  alergenos: string | null;
  tiempo_estimado_min: number;
  precio_mostrador: string;
  precio_digital: string;
  disponible: boolean;
  imagen_url: string | null;
  grupos_opcion: CatalogOptionGroup[];
  /** Encargos: días que tarda en prepararse (0 a 14). Ausente (back viejo) = 0. */
  dias_preparacion?: number;
}

export interface CatalogResponse {
  categorias: CatalogCategory[];
  productos: CatalogProduct[];
}

export type DeliveryValidation = 'qr_o_codigo' | 'qr' | 'codigo' | 'ninguna';

export interface OperationalStatus {
  recibiendo_pedidos: boolean;
  sesion_caja_abierta: boolean;
  caja_en_linea: boolean;
  cocina_en_linea: boolean;
  tiempo_estimado_min: number | null;
  consultado_en: string;
  /** Pagar al final: las apps lo ofrecen solo si es `true`. Ausente en backends viejos. */
  permite_pago_al_final?: boolean;
  /** `false` = el negocio no acepta «Pago en caja» (efectivo) desde la app. Ausente = sí. */
  permite_pago_en_caja?: boolean;
  /** `false` = el negocio no tiene cocina: lo prepara la barra. Ausente = sí tiene. */
  tiene_cocina?: boolean;
  /** Qué pide Caja para entregar: qr_o_codigo, qr, codigo o ninguna. Ausente = QR o código. */
  validacion_entrega?: 'qr_o_codigo' | 'qr' | 'codigo' | 'ninguna';
  /** Caja pide el QR o el código del cliente para cobrar lo pedido en la app (migración 225). */
  cobro_requiere_codigo?: boolean;
  /** Lo que el dueño dice que es el negocio; "Ya llegué" solo sale en `drive_thru`. */
  tipo?: EstablishmentKind;
  /** A domicilio (docs/reposteria-domicilio.md del back). Solo viaja si el negocio reparte. */
  reparto?: HomeDeliveryStatus;
  /** Se puede pagar todo al recibir, en efectivo o por transferencia. */
  permite_contra_entrega?: boolean;
  /** 10 a 90: con tarjeta se cobra solo ese porcentaje y el resto en la puerta. */
  anticipo_porcentaje?: number | null;
  /** Banco, CLABE y titular para pagar por transferencia al recibir. */
  datos_transferencia?: string | null;
  /** Encargos: viaja (true o false) solo si el negocio es repostería, reparte o toma encargos. */
  encargos_requieren_aceptar?: boolean;
  /** Hasta cuántos días adelante se puede pedir. */
  dias_adelanto_pedido?: number;
  /** "18:00": pasada esa hora, hoy ya no cuenta como día de margen. */
  hora_corte_pedido?: string | null;
  /** El negocio es una escuela: el alumno ve con quién conectar su cuenta. */
  modo_escuela?: boolean;
  /** Escuela: si el tutor ya validó el código de la escuela para agregar hijos. Ausente = sí. */
  tutor_habilitado?: boolean;
  /**
   * Cafeterías (back #265): cada cobro con tarjeta debe ser MAYOR que esto ("30.00"); si no, el
   * servidor responde 422 CARD_MIN_AMOUNT. null o ausente = sin mínimo propio.
   */
  tarjeta_minimo?: string | null;
}

export interface HomeDeliveryStatus {
  activo: boolean;
  radio_km: string | null;
  costo: string;
  minimo: string | null;
}

/** Respuesta de POST /pedidos/reparto/cotizar. */
export interface HomeDeliveryQuote {
  llega: boolean;
  distancia_km: string | null;
  costo: string | null;
  minimo: string | null;
}

/** Dirección de un pedido a domicilio, como la valida POST /pedidos. */
export interface DeliveryInput {
  direccion: string;
  referencia?: string;
  telefono: string;
  lat?: number;
  lng?: number;
}

/** Lo que el servidor dice del consentimiento de esta cuenta contra las versiones vigentes. */
export interface Reconsentimiento {
  requerido: boolean;
  terminos_version: string;
  privacidad_version: string;
}

export interface LegalVersions {
  terminos_version: string;
  terminos_url: string;
  privacidad_version: string;
  privacidad_url: string;
}

export interface IdentityRegistrationInput {
  nombre: string;
  terminos_version: string;
  privacidad_version: string;
}

export interface IdentityRegistration {
  usuario: {
    id: string;
    nombre: string;
    email: string;
    email_verificado_en: string | null;
  };
  consentimiento: {
    terminos_version: string;
    privacidad_version: string;
    aceptado_en: string;
  };
}

export interface SessionAccess {
  membresia_id: string;
  establecimiento: {
    id: string;
    nombre: string;
    slug: string;
  };
  rol: OperationalRole;
  identificador_cliente: string | null;
  estado_establecimiento: 'activo' | 'suspendido';
  cierre_operativo_disponible: boolean;
}

export interface ClientContextResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  contexto: {
    usuario_id: string;
    membresia_id: string;
    establecimiento_id: string;
    rol: OperationalRole;
    modo_restringido: null | 'solo_lectura' | 'cierre_operativo';
  };
}

export interface OrderSpace {
  id: number;
  nombre: string;
  /** Un `SpaceKind`; se deja como texto para no romper con tipos que el backend agregue. */
  tipo: string;
  /** Foto de la ficha del espacio; solo llega en la reserva de un pedido de renta. */
  imagen_url?: string | null;
}

export type ReservationState =
  | 'pendiente_pago'
  | 'confirmada'
  | 'en_curso'
  | 'terminada'
  | 'cancelada'
  | 'expirada'
  | 'conflicto';

/** La reserva de un pedido de renta de cancha; `null` o ausente en cualquier otro pedido. */
export interface OrderReservation {
  id: string;
  espacio?: OrderSpace | null;
  inicio: string;
  fin: string;
  duracion_min: number;
  estado: ReservationState;
  /** Fin del apartado mientras la reserva espera pago; lo fija el backend según el método de pago. */
  expira_en?: string | null;
}

export interface OrderItemOption {
  opcion_id: number;
  nombre: string;
  precio_extra: string;
}

export interface OrderItem {
  id: number;
  producto_id: number;
  nombre_producto: string;
  /** Foto actual del producto; un servidor anterior no la envía. */
  imagen_url?: string | null;
  estacion_preparacion: 'cocina' | 'caja';
  cantidad: number;
  precio_digital_unitario: string;
  subtotal: string;
  opciones: OrderItemOption[];
  /** Rechazo por artículo: Cocina o Caja lo quitaron y ya no cuenta en el total. */
  rechazo?: { motivo: string; monto: string } | null;
}

export interface OrderDetail {
  id: string;
  folio: number;
  fecha_operativa: string;
  estado: OrderStatus;
  metodo_pago: PaymentMethod;
  destino: OrderDestination;
  espacio: OrderSpace | null;
  subtotal: string;
  ahorro_combinado: string;
  cashback_otorgado: string;
  total: string;
  version: number;
  creado_en: string;
  actualizado_en: string;
  notas_cocina: string | null;
  usuario: {
    nombre: string;
    matricula: string | null;
  } | null;
  items: OrderItem[];
  qr_token?: string | null;
  /** 4 dígitos para recoger sin escanear; llegan con el QR al crear el pedido. */
  codigo_recoger?: string | null;
  /** Dónde se forma para recogerlo (migración 222). Sin el back nuevo no viene. */
  fila?: { id: number; nombre: string; express: boolean } | null;
  pago?: OrderPayment | null;
  vence_operacion_en?: string | null;
  motivo_pendiente_operativo?: 'caja_inactiva' | 'cocina_inactiva' | null;
  /** Por qué Cocina o Caja cancelaron el pedido. */
  motivo_cancelacion?: string | null;
  /** Va a la cuenta del espacio (pagar al final). */
  /** Compra sin cuenta: el pedido es de un invitado. */
  invitado?: boolean;
  /** Solo al crear un pedido de invitado: el token de su enlace de seguimiento. */
  seguimiento_token?: string;
  pago_diferido?: boolean;
  /** Importes del registro de pagos; un back anterior no los manda. */
  monto_pagado?: string;
  saldo_pendiente?: string;
  /** Va a la cuenta y aún no se cobra. */
  pago_pendiente?: boolean;
  /** Cuándo avisó "ya llegué" (drive-thru); `null` si no lo ha hecho. */
  llegada_en?: string | null;
  reserva?: OrderReservation | null;
  /** Encargo: lo que cobra la tarjeta si no es el total; el resto se paga al recibir. */
  anticipo?: string | null;
  /** Encargo: hasta cuándo contesta el negocio. */
  aceptar_antes_de?: string | null;
  /** Encargo con tarjeta ya aceptado: hasta cuándo puede pagar el cliente. */
  pagar_antes_de?: string | null;
  /** Comida apartada de la escuela: el día y la franja en que se entrega. */
  fecha_entrega?: string | null;
  franja_entrega?: string | null;
}

export interface OrderPayment {
  payment_attempt_id: string;
  payment_intent_id: string;
  stripe_account_id: string;
  payment_status: StripePaymentStatus;
  client_secret?: string;
  publishable_key?: string;
  currency?: string;
  amount_cents?: number;
  application_fee_cents?: number;
  stripe_processing_fee_cents?: number;
  stripe_tax_cents?: number;
  total_deductions_cents?: number;
  cafeteria_net_cents?: number;
  vaiinilla_revenue_cents?: number;
}

export interface CreateOrderItemInput {
  producto_id: number;
  cantidad: number;
  opcion_ids: number[];
  notas?: string | null;
}

export interface CreateOrderInput {
  metodo_pago: PaymentMethod;
  destino: OrderDestination;
  espacio_id: number | null;
  notas_cocina: string | null;
  items: CreateOrderItemInput[];
  /** Pagar al final: efectivo y en un espacio, solo si el negocio lo permite. */
  pago_diferido?: boolean;
  /** El cliente confirmó explícitamente pedir para llevar con una silla activa. */
  confirmar_para_llevar?: boolean;
  /** Solo con destino `a_domicilio`. */
  entrega?: DeliveryInput;
  /** A domicilio con `efectivo`: se paga todo en la puerta. */
  al_recibir?: boolean;
  /** A domicilio con `stripe`: la tarjeta cobra el anticipo y el resto se paga en la puerta. */
  con_anticipo?: boolean;
  /** Encargo: el día de entrega, fecha de calendario `AAAA-MM-DD`. */
  fecha_entrega?: string;
}

export interface StripePaymentSession {
  payment_attempt_id: string;
  payment_intent_id: string;
  client_secret: string;
  stripe_account_id: string;
  publishable_key: string;
  payment_status: StripePaymentStatus;
}

export interface WalletSnapshot {
  id: string | null;
  usuario_id: string | null;
  establecimiento_id: string | null;
  saldo: string;
  actualizado_en: string | null;
  /** Con «Pagar con saldo» apagado el saldo se conserva pero no se gasta ni se recarga. */
  saldo_congelado?: boolean;
}

export interface WalletMovement {
  id: string;
  tipo: string;
  descripcion: string;
  monto: string;
  saldo_posterior: string;
  pedido_id: string | null;
  creado_en: string;
}

export interface WalletData {
  cliente: {
    usuario_id: string;
    nombre: string;
    identificador_cliente: string | null;
  };
  wallet: WalletSnapshot;
  movimientos: WalletMovement[];
  /** Rango de la recarga con tarjeta del negocio ("50.00"); solo viene en la cartera propia. */
  recarga_tarjeta?: { minima: string | null; maxima: string | null };
}

/** POST/GET /wallets/me/recargas-stripe: `monto` entra al saldo; `total_cobrado_cents` es lo que se cobra. */
export interface CardReload {
  id: string;
  usuario_id: string;
  monto: string;
  total_cobrado_cents: number;
  estado: string;
  creado_en: string;
}

export interface CardReloadCheckout {
  recarga: CardReload;
  pago: {
    payment_intent_id: string;
    stripe_account_id: string;
    payment_status: string;
    currency: string;
    amount_cents: number;
    application_fee_cents: number;
    client_secret: string;
    publishable_key?: string | null;
  };
}

export interface CartLine {
  productId: number;
  quantity: number;
  optionIds: number[];
  productName: string;
  notes?: string;
  /** Precio con tarjeta (con la comisión si el negocio la pasa): lo que muestra el menú. */
  unitPreview: string;
  /** Precio de mostrador: efectivo, saldo y pagar al final. Ausente en carritos viejos. */
  unitCounter?: string;
  imageUrl: string | null;
}

export const STAFF_APP_URL = resolveStaffAppUrl(import.meta.env.VITE_STAFF_APP_URL);
export const ESTABLISHMENT_CLOSED_MESSAGE =
  'El establecimiento no está abierto en este momento. Verifica que esté abierto y desliza hacia abajo para actualizar.';

/** Montos de la mesa compartida: texto con dos decimales ("10.10"). */
export interface SharedTableAmounts {
  total: string;
  pagado: string;
  pendiente: string;
}

export interface SharedTableOrder {
  /** null en los pedidos de otra persona. */
  id: string | null;
  folio: number;
  estado: OrderStatus;
  items_resumen: string;
  total: string;
  pendiente_cobro: boolean;
  creado_en: string | null;
  /** "Esto lo pago yo": alias de quien dijo que lo paga. */
  pagara?: string | null;
  lo_pago_yo?: boolean;
}

export interface SharedTableGroup extends SharedTableAmounts {
  /** null: pedidos de quien no se unió a la mesa. */
  alias: string | null;
  /** Identificador interno del participante; null en grupos sin participante. Nunca uses el alias como key. */
  participante_id: string | null;
  soy_yo: boolean;
  pedidos: SharedTableOrder[];
}

/** Participante temporal de la sesión activa de una mesa. El alias es solo etiqueta visible. */
export interface TableParticipant {
  id: string;
  alias: string;
  soy_yo: boolean;
}

/** Quién soy yo en la sesión activa de la mesa. */
export interface TableSelf {
  id: string;
  alias: string;
}

/** GET /mesas/espacio/:token (rol cliente): sesión activa de la mesa y quién soy. */
export interface TableSession {
  espacio: { id: number; nombre: string; tipo: string };
  sesion_id: string;
  participantes: TableParticipant[];
  yo: TableSelf | null;
}

/** GET /mesas/actual. Contrato: back docs/mesa-compartida.md. */
export interface SharedTable {
  espacio: { id: number; nombre: string; tipo: string };
  /** Sesión activa de la mesa; la identidad local solo vale si coincide. */
  sesion_id: string;
  mi_alias: string;
  /** Quién soy en esta sesión; null si aún no me uní. */
  mi_participante: TableSelf | null;
  cuenta_abierta: boolean;
  participantes: (TableParticipant & { unido_en: string | null })[];
  grupos: SharedTableGroup[];
  totales: SharedTableAmounts;
  mi_parte: SharedTableAmounts;
  /** Solo en POST /mesas/unirse: token de este dispositivo para su participante (se guarda local). */
  dispositivo_token?: string;
}

/** Sesión de invitado (compra sin cuenta): una sesión de cliente más su identidad. */
export interface GuestSessionResponse extends ClientContextResponse {
  /** `llave` solo llega en el alta: es lo único que identifica al invitado. */
  invitado: { nombre: string; llave?: string };
  /** Prueba de escaneo (QA-009): con `token` el invitado aparta canchas hasta `vence_en`. */
  entrada?: { token: string; vence_en: string | null } | null;
}

/** Pedido visto por su enlace de seguimiento; `qr_token` llega ya pagado. */
export type TrackedOrder = OrderDetail & { qr_token: string | null };

/** Respuesta de POST /invitados/reclamar: lo que se mudó a la cuenta. */
export interface ClaimGuestOrdersResponse {
  reclamado: {
    pedidos: number;
    establecimientos: string[];
    mesa_transferida: boolean;
    mesa_ocupada: boolean;
  };
  invitado: { nombre: string };
}
