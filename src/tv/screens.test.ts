import { describe, expect, it, vi } from 'vitest';
import { enterFullscreen, fullscreenSupported, isFullscreen, type FullscreenDocument } from './fullscreen';
import {
  boardLayout,
  cardTone,
  countdownLabel,
  folioLabel,
  newCalls,
  pairingCodeLabel,
  pairingQrValue,
  parsePairingCode,
  placeLabel,
  testCall,
  waitLabel,
  waitingLong,
  WAITING_LONG_MIN,
  type TvOrder,
} from './screens';

function order(id: string, folio: number, readyAt: string): TvOrder {
  return {
    id,
    folio,
    name: `Cliente ${folio}`,
    destination: 'para_llevar',
    pickupAtBar: false,
    preorder: false,
    place: null,
    readyAt,
  };
}

describe('tv screens domain', () => {
  it('formatea folio, código y QR de vinculación', () => {
    expect(folioLabel(7)).toBe('007');
    expect(folioLabel(47)).toBe('047');
    expect(pairingCodeLabel('K7P4QX')).toBe('K7P · 4QX');
    expect(parsePairingCode('K7P · 4QX')).toBe('K7P4QX');
    expect(parsePairingCode('invalid')).toBeNull();
  });

  it('arma la liga del QR con el origen del ambiente, sin respaldo fijo a producción', () => {
    for (const origin of ['https://vaiinilla.app', 'https://sand-user.vaiinilla.app']) {
      const url = pairingQrValue('K7P4QX', origin);
      expect(url).toBe(`${origin}/tv/K7P4QX`);
      expect(pairingQrValue('K7P4QX', `${origin}/`)).toBe(url);
      expect(parsePairingCode(url)).toBe('K7P4QX');
      expect(parsePairingCode(`${origin}/tv/k7p-4qx`)).toBe('K7P4QX');
    }
    expect(pairingQrValue('K7P4QX', 'http://127.0.0.1:4173')).toBe('http://127.0.0.1:4173/tv/K7P4QX');
  });

  it('calcula el reparto del tablero (vacío, hero y páginas)', () => {
    expect(boardLayout([])).toEqual({ kind: 'empty' });

    const two = [
      order('a', 1, '2026-12-01T10:00:00Z'),
      order('b', 2, '2026-12-01T10:02:00Z'),
    ];
    const hero = boardLayout(two);
    expect(hero.kind).toBe('hero');
    if (hero.kind === 'hero') {
      expect(hero.hero.id).toBe('b');
      expect(hero.rest.map((o) => o.id)).toEqual(['a']);
    }

    const thirteen = Array.from({ length: 13 }, (_, i) =>
      order(`o${i}`, i + 1, new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString()),
    );
    const paged = boardLayout(thirteen);
    expect(paged.kind).toBe('pages');
    if (paged.kind === 'pages') {
      expect(paged.pages).toHaveLength(2);
      expect(paged.pages[0]).toHaveLength(12);
      expect(paged.pages[1]).toHaveLength(1);
      expect(paged.pages[0]?.[0]?.id).toBe('o0');
    }
  });

  it('detecta llamados nuevos y llamados de prueba solo cuando cambian', () => {
    const list = [order('a', 1, '2026-12-01T10:00:00Z'), order('b', 2, '2026-12-01T10:01:00Z')];
    expect(newCalls(null, list)).toEqual([]);
    expect(newCalls(new Set(['a']), list).map((c) => c.key)).toEqual(['b']);

    expect(testCall(undefined, '2026-12-01T10:00:00Z')).toBeNull();
    expect(testCall('2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z')).toBeNull();
    expect(testCall(null, '2026-12-01T10:01:00Z')?.test).toBe(true);
  });

  it('calcula lugares, espera y cuenta regresiva', () => {
    expect(placeLabel({ destination: 'para_llevar', pickupAtBar: false, preorder: false, place: null })).toBe(
      'Para llevar · Caja',
    );
    expect(
      placeLabel({ destination: 'en_espacio', pickupAtBar: true, preorder: false, place: { type: 'mesa', name: 'Mesa 4' } }),
    ).toBe('Mesa 4 · Pasa a la barra');

    const now = Date.parse('2026-12-01T10:15:00Z');
    expect(waitLabel('2026-12-01T10:14:40Z', now)).toBe('Ahora');
    expect(waitLabel('2026-12-01T10:05:00Z', now)).toBe('Hace 10 min');
    expect(waitingLong('2026-12-01T10:05:00Z', now)).toBe(true);
    expect(countdownLabel('2026-12-01T10:18:05Z', now)).toBe('3:05');
  });

  it('marca en ámbar a los 5 min de listo, ni un minuto antes', () => {
    const now = Date.parse('2026-12-01T10:15:00Z');
    const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

    expect(WAITING_LONG_MIN).toBe(5);
    expect(waitingLong(ago(4), now)).toBe(false);
    expect(waitingLong(new Date(now - 4 * 60_000 - 59_000).toISOString(), now)).toBe(false);
    expect(waitingLong(ago(5), now)).toBe(true);

    expect(cardTone(order('a', 1, ago(4)), now, false)).toBe('normal');
    expect(cardTone(order('a', 1, ago(5)), now, false)).toBe('espera');
    expect(cardTone(order('a', 1, ago(5)), now, true)).toBe('nuevo');
  });
});

describe('tv fullscreen helpers', () => {
  it('detecta soporte estándar y webkit y llama a requestFullscreen', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const doc: FullscreenDocument = {
      fullscreenEnabled: true,
      fullscreenElement: null,
      documentElement: { requestFullscreen },
    };
    expect(fullscreenSupported(doc)).toBe(true);
    expect(isFullscreen(doc)).toBe(false);
    enterFullscreen(doc);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);

    const unsupported: FullscreenDocument = {
      fullscreenEnabled: false,
      documentElement: {},
    };
    expect(fullscreenSupported(unsupported)).toBe(false);
  });
});
