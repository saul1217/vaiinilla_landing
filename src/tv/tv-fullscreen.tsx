import { useEffect, useState } from 'react';
import { enterFullscreen, fullscreenSupported, isFullscreen, type FullscreenDocument } from './fullscreen';
import { TvIcon } from './tv-icons';

const HIDE_AFTER_MS = 5000;
const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const;

function fsDocument(): FullscreenDocument {
  return document;
}

function useFullscreenState() {
  const [state, setState] = useState(() => ({
    supported: typeof document !== 'undefined' && fullscreenSupported(fsDocument()),
    active: typeof document !== 'undefined' && isFullscreen(fsDocument()),
  }));

  useEffect(() => {
    const sync = () => setState({ supported: fullscreenSupported(fsDocument()), active: isFullscreen(fsDocument()) });
    for (const e of FULLSCREEN_EVENTS) document.addEventListener(e, sync);
    window.addEventListener('resize', sync);
    return () => {
      for (const e of FULLSCREEN_EVENTS) document.removeEventListener(e, sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  return state;
}

/** En el tablero el botón no estorba: aparece al tocar la pantalla y se esconde solo. */
function useRevealOnTouch(enabled: boolean) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reveal = () => {
      setShown(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShown(false), HIDE_AFTER_MS);
    };
    document.addEventListener('pointerdown', reveal);
    return () => {
      document.removeEventListener('pointerdown', reveal);
      clearTimeout(timer);
    };
  }, [enabled]);

  return shown;
}

/**
 * Botón de pantalla completa de la tele en web, para que el iPad girado no enseñe las barras del navegador.
 * `persistent` lo deja fijo (vinculación); sin él aparece al tocar y se esconde a los 5 s (tablero).
 */
export function TvFullscreenButton({ persistent }: { persistent: boolean }) {
  const { supported, active } = useFullscreenState();
  const touched = useRevealOnTouch(!persistent);
  if (!supported || active || !(persistent || touched)) return null;

  return (
    <div className={`tv-fs-dock ${persistent ? 'tv-fs-dock--pair' : 'tv-fs-dock--board'}`}>
      <button
        type="button"
        className="tv-fs-btn"
        aria-label="Pantalla completa"
        onClick={() => enterFullscreen(fsDocument())}
      >
        <span className="tv-fs-btn__halo" aria-hidden="true" />
        <span className="tv-fs-btn__pill">
          <span className="tv-fs-btn__sheen" aria-hidden="true" />
          <TvIcon name="maximize" className="tv-fs-btn__icon" />
          <span>Pantalla completa</span>
        </span>
      </button>
    </div>
  );
}
