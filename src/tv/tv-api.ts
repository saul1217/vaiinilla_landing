/**
 * Cliente HTTP de las pantallas de TV (`pantalla/*` del contrato OpenAPI).
 * La tele nunca tiene sesión de persona ni manda `Idempotency-Key`, y un 401 del token de
 * pantalla nunca debe cerrar una sesión de comprador (`notifyOnUnauthorized: false`).
 */
import { request } from '../lib/api';
import type { NameVisibility, ScreenPlatform, ScreenSettings, TvBoard, TvOrder } from './screens';

export interface PairingRequest {
  code: string;
  secret: string;
  expiresAt: string;
}

export type PairingStatus =
  | { state: 'pendiente'; expiresAt: string | null }
  | { state: 'reclamada'; expiresAt: string | null; claimedBy: string | null; store: string | null }
  | { state: 'vinculada'; token: string; name: string | null; store: string | null };

interface RawSettings {
  anuncia_para_llevar?: boolean;
  anuncia_en_espacio?: boolean;
  anuncia_encargos?: boolean;
  nombre_visible?: string;
  quitar_tras_minutos?: number;
  tono?: boolean;
}

interface RawOrder {
  id: string;
  folio: number;
  nombre?: string | null;
  destino?: string;
  recoge_en_barra?: boolean;
  encargo?: boolean;
  espacio?: { tipo?: string | null; nombre?: string | null } | null;
  listo_en: string;
}

interface RawBoard {
  pantalla: {
    id: string;
    nombre?: string | null;
    plataforma?: string;
    ajustes?: RawSettings;
    prueba_solicitada_en?: string | null;
  };
  negocio: {
    nombre?: string | null;
    logo_url?: string | null;
    zona_horaria?: string | null;
  };
  caja_abierta?: boolean;
  pedidos?: RawOrder[];
  generado_en: string;
}

interface RawPairingRequest {
  codigo: string;
  secreto: string;
  expira_en: string;
}

interface RawPairingStatus {
  estado?: string;
  expira_en?: string | null;
  reclamada_por?: string | null;
  negocio?: string | null;
  token?: string;
  nombre?: string | null;
}

const PLATFORMS: ScreenPlatform[] = ['google_tv', 'android_tv', 'roku', 'otra'];

function platformOf(v: unknown): ScreenPlatform {
  return PLATFORMS.includes(v as ScreenPlatform) ? (v as ScreenPlatform) : 'otra';
}

function visibilityOf(v: unknown): NameVisibility {
  return v === 'solo_numero' ? 'solo_numero' : 'nombre_inicial';
}

function nonBlank(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function settingsOf(s?: RawSettings): ScreenSettings {
  return {
    announceTakeaway: Boolean(s?.anuncia_para_llevar),
    announceTable: Boolean(s?.anuncia_en_espacio),
    announcePreorders: Boolean(s?.anuncia_encargos),
    nameVisibility: visibilityOf(s?.nombre_visible),
    removeAfterMinutes: typeof s?.quitar_tras_minutos === 'number' ? Math.trunc(s.quitar_tras_minutos) : 20,
    tone: Boolean(s?.tono),
  };
}

function orderOf(o: RawOrder): TvOrder {
  return {
    id: String(o.id),
    folio: Math.trunc(Number(o.folio) || 0),
    name: nonBlank(o.nombre),
    destination: o.destino === 'en_espacio' ? 'en_espacio' : 'para_llevar',
    pickupAtBar: o.recoge_en_barra === true,
    preorder: o.encargo === true,
    place: o.espacio ? { type: nonBlank(o.espacio.tipo) ?? 'mesa', name: nonBlank(o.espacio.nombre) ?? 'Tu lugar' } : null,
    readyAt: String(o.listo_en),
  };
}

export function boardOf(d: RawBoard): TvBoard {
  return {
    screen: {
      id: String(d.pantalla.id),
      name: nonBlank(d.pantalla.nombre) ?? 'Pantalla',
      platform: platformOf(d.pantalla.plataforma),
      settings: settingsOf(d.pantalla.ajustes),
      testRequestedAt: nonBlank(d.pantalla.prueba_solicitada_en),
    },
    store: {
      name: nonBlank(d.negocio.nombre) ?? 'Vaiinilla',
      logoUrl: nonBlank(d.negocio.logo_url),
      timeZone: nonBlank(d.negocio.zona_horaria) ?? 'America/Mexico_City',
    },
    cashOpen: d.caja_abierta === true,
    orders: Array.isArray(d.pedidos) ? d.pedidos.map(orderOf) : [],
    generatedAt: String(d.generado_en),
  };
}

export interface TvRepository {
  requestCode(platform: ScreenPlatform): Promise<PairingRequest>;
  pairingStatus(secret: string): Promise<PairingStatus>;
  board(token: string): Promise<TvBoard>;
}

export const tvRepository: TvRepository = {
  async requestCode(platform: ScreenPlatform): Promise<PairingRequest> {
    const res = await request<RawPairingRequest>('/pantalla/solicitudes', {
      method: 'POST',
      body: { plataforma: platform },
      notifyOnUnauthorized: false,
    });
    return {
      code: res.data.codigo,
      secret: res.data.secreto,
      expiresAt: res.data.expira_en,
    };
  },
  async pairingStatus(secret: string): Promise<PairingStatus> {
    const res = await request<RawPairingStatus>('/pantalla/solicitudes/estado', {
      method: 'POST',
      token: secret,
      notifyOnUnauthorized: false,
    });
    const d = res.data;
    if (d.estado === 'vinculada' && d.token) {
      return {
        state: 'vinculada',
        token: d.token,
        name: nonBlank(d.nombre),
        store: nonBlank(d.negocio),
      };
    }
    if (d.estado === 'reclamada') {
      return {
        state: 'reclamada',
        expiresAt: nonBlank(d.expira_en),
        claimedBy: nonBlank(d.reclamada_por),
        store: nonBlank(d.negocio),
      };
    }
    return { state: 'pendiente', expiresAt: nonBlank(d.expira_en) };
  },
  async board(token: string): Promise<TvBoard> {
    const res = await request<RawBoard>('/pantalla/tablero', {
      token,
      notifyOnUnauthorized: false,
    });
    return boardOf(res.data);
  },
};
