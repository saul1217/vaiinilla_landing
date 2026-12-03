import { useCallback, useEffect, useRef, useState } from 'react';
import { VaiinillaApiError } from '../lib/api-error';
import { CALL_MS, newCalls, testCall, type TvBoard, type TvCall } from './screens';
import type { PairingRequest, TvRepository } from './tv-api';
import { tvPlatform, type TvTokenStore } from './tv-storage';

/**
 * El ciclo de vida de la tele (Doop TV01 a TV17):
 * arranque → con token, tablero; sin token, código QR → apartada por un gerente → vinculada → tablero.
 * Si la desvinculan, lo dice unos segundos y vuelve a pedir código. Sin internet sigue en su fase y lo avisa.
 */
export type TvPhase =
  | { kind: 'starting' }
  | {
      kind: 'pairing';
      request: PairingRequest | null;
      claimedBy: string | null;
      store: string | null;
      offline: boolean;
      /** El código anterior venció y ya hay otro: se avisa un momento. */
      renewed: boolean;
    }
  | { kind: 'linked'; token: string; name: string | null; store: string | null }
  | { kind: 'board'; board: TvBoard | null; offline: boolean; failedSince: number | null }
  | { kind: 'revoked' };

export const PAIRING_POLL_MS = 2500;
export const BOARD_POLL_MS = 5000;
const RETRY_MS = 5000;
const LINKED_MS = 2600;
const REVOKED_MS = 9000;
const MAX_QUEUE = 6;

function isOfflineError(e: unknown): boolean {
  return e instanceof VaiinillaApiError && (e.status === 0 || e.status >= 500 || e.status === 429);
}

export function useTv(repo: TvRepository, store: TvTokenStore) {
  const [phase, setPhase] = useState<TvPhase>({ kind: 'starting' });
  const [calls, setCalls] = useState<TvCall[]>([]);
  const token = useRef<string | null>(null);
  const seenIds = useRef<Set<string> | null>(null);
  const seenTest = useRef<string | null | undefined>(undefined);

  const startPairing = useCallback((renewed = false) => {
    token.current = null;
    setPhase({ kind: 'pairing', request: null, claimedBy: null, store: null, offline: false, renewed });
  }, []);

  const openBoard = useCallback((value: string) => {
    token.current = value;
    seenIds.current = null;
    seenTest.current = undefined;
    setPhase({ kind: 'board', board: null, offline: false, failedSince: null });
  }, []);

  // Arranque: con token guardado va directo al tablero.
  useEffect(() => {
    let alive = true;
    void store.read().then((saved) => {
      if (!alive) return;
      if (saved) openBoard(saved);
      else startPairing();
    });
    return () => {
      alive = false;
    };
  }, [store, openBoard, startPairing]);

  const pairingRequest = phase.kind === 'pairing' ? phase.request : null;
  const pairing = phase.kind === 'pairing';

  // Sin código: pedir uno (y reintentar si no hay red).
  useEffect(() => {
    if (!pairing || pairingRequest) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      try {
        const req = await repo.requestCode(tvPlatform());
        if (alive) setPhase((p) => (p.kind === 'pairing' ? { ...p, request: req, offline: false } : p));
      } catch {
        if (!alive) return;
        setPhase((p) => (p.kind === 'pairing' ? { ...p, offline: true } : p));
        timer = setTimeout(ask, RETRY_MS);
      }
    };
    void ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [repo, pairing, pairingRequest]);

  // Con código: preguntar si ya la vincularon.
  useEffect(() => {
    if (!pairingRequest) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (Date.parse(pairingRequest.expiresAt) <= Date.now()) {
        startPairing(true);
        return;
      }
      try {
        const status = await repo.pairingStatus(pairingRequest.secret);
        if (!alive) return;
        if (status.state === 'vinculada') {
          await store.save(status.token);
          if (!alive) return;
          setPhase({ kind: 'linked', token: status.token, name: status.name, store: status.store });
          return;
        }
        setPhase((p) =>
          p.kind === 'pairing'
            ? {
                ...p,
                offline: false,
                claimedBy: status.state === 'reclamada' ? status.claimedBy : null,
                store: status.state === 'reclamada' ? status.store : null,
              }
            : p,
        );
      } catch (e) {
        if (!alive) return;
        if (isOfflineError(e)) {
          setPhase((p) => (p.kind === 'pairing' ? { ...p, offline: true } : p));
        } else {
          // Vencido (410), usado o inválido (401): otro código.
          startPairing(true);
          return;
        }
      }
      timer = setTimeout(poll, PAIRING_POLL_MS);
    };
    timer = setTimeout(poll, PAIRING_POLL_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [repo, store, pairingRequest, startPairing]);

  // «Pantalla vinculada» se queda un momento y abre el tablero.
  const linkedToken = phase.kind === 'linked' ? phase.token : null;
  useEffect(() => {
    if (!linkedToken) return;
    const timer = setTimeout(() => openBoard(linkedToken), LINKED_MS);
    return () => clearTimeout(timer);
  }, [linkedToken, openBoard]);

  // El aviso «ya hay código nuevo» dura unos segundos.
  const renewed = phase.kind === 'pairing' && phase.renewed && phase.request != null;
  useEffect(() => {
    if (!renewed) return;
    const timer = setTimeout(() => setPhase((p) => (p.kind === 'pairing' ? { ...p, renewed: false } : p)), 6000);
    return () => clearTimeout(timer);
  }, [renewed]);

  // Tablero: consultar cada pocos segundos; los pedidos nuevos se llaman a pantalla completa.
  const onBoard = phase.kind === 'board';
  useEffect(() => {
    if (!onBoard || !token.current) return;
    const current = token.current;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const board = await repo.board(current);
        if (!alive) return;
        const fresh = [
          ...newCalls(seenIds.current, board.orders),
          ...[testCall(seenTest.current, board.screen.testRequestedAt)].filter((c): c is TvCall => c != null),
        ];
        seenIds.current = new Set(board.orders.map((o) => o.id));
        seenTest.current = board.screen.testRequestedAt;
        if (fresh.length > 0) setCalls((queue) => [...queue, ...fresh].slice(-MAX_QUEUE));
        setPhase({ kind: 'board', board, offline: false, failedSince: null });
      } catch (e) {
        if (!alive) return;
        if (e instanceof VaiinillaApiError && (e.code === 'SCREEN_REVOKED' || e.code === 'SCREEN_TOKEN_INVALID')) {
          await store.forget();
          if (!alive) return;
          setCalls([]);
          setPhase({ kind: 'revoked' });
          return;
        }
        setPhase((p) =>
          p.kind === 'board' ? { ...p, offline: true, failedSince: p.failedSince ?? Date.now() } : p,
        );
      }
      timer = setTimeout(poll, BOARD_POLL_MS);
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [repo, store, onBoard]);

  // Desvinculada: lo dice y vuelve a pedir código.
  const revoked = phase.kind === 'revoked';
  useEffect(() => {
    if (!revoked) return;
    const timer = setTimeout(() => startPairing(), REVOKED_MS);
    return () => clearTimeout(timer);
  }, [revoked, startPairing]);

  // Cada llamado se queda CALL_MS y da paso al siguiente.
  const current = calls[0] ?? null;
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCalls((queue) => queue.slice(1)), CALL_MS);
    return () => clearTimeout(timer);
  }, [current]);

  /** Desde los ajustes de la tele: un llamado de prueba sin pasar por el servidor. */
  const localTest = useCallback(() => {
    const call = testCall(null, `local-${Date.now()}`);
    if (call) setCalls((queue) => [...queue, call].slice(-MAX_QUEUE));
  }, []);

  return { phase, call: current, pendingCalls: Math.max(0, calls.length - 1), localTest };
}
