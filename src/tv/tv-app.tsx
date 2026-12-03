import { useState } from 'react';
import { clockLabel } from './screens';
import { tvRepository, type TvRepository } from './tv-api';
import { TvBoardScreen } from './tv-board';
import { TvFullscreenButton } from './tv-fullscreen';
import { TvCallOverlay, TvMessage, TvSettingsPanel } from './tv-overlays';
import { TvPairScreen } from './tv-pair';
import { tvTokenStore, type TvTokenStore } from './tv-storage';
import { useTv } from './use-tv';
import { useNow, useTvWebShell } from './use-tv-shell';
import './tv.css';

/**
 * La app de la tele: siempre de noche, sin dormirse, y siempre en una de sus fases (ver `useTv`).
 */
export function TvApp({
  repo = tvRepository,
  store = tvTokenStore,
}: {
  repo?: TvRepository;
  store?: TvTokenStore;
}) {
  useTvWebShell();
  const { phase, call, pendingCalls, localTest } = useTv(repo, store);
  const [settings, setSettings] = useState(false);
  const pairing = phase.kind === 'pairing';
  const now = useNow(pairing ? 1000 : 15_000);
  const zone = phase.kind === 'board' ? (phase.board?.store.timeZone ?? null) : null;
  const clock = clockLabel(now, zone);

  return (
    <div className="tv-root">
      {phase.kind === 'starting' ? (
        <TvMessage kind="starting" title="Vaiinilla TV" body="Revisando la vinculación…" />
      ) : null}

      {phase.kind === 'pairing' ? (
        <TvPairScreen
          request={phase.request}
          claimedBy={phase.claimedBy}
          store={phase.store}
          offline={phase.offline}
          renewed={phase.renewed}
          now={now}
          clock={clock}
        />
      ) : null}

      {phase.kind === 'linked' ? (
        <TvMessage
          kind="linked"
          title="Pantalla vinculada"
          body={[phase.name, phase.store].filter(Boolean).join(' · ') || undefined}
          progressMs={2600}
        />
      ) : null}

      {phase.kind === 'board' ? (
        phase.board ? (
          <TvBoardScreen
            board={phase.board}
            offline={phase.offline}
            failedSince={phase.failedSince}
            now={now}
            clock={clock}
            onOpenSettings={() => setSettings(true)}
          />
        ) : (
          <TvMessage
            kind="starting"
            title="Vaiinilla TV"
            body={phase.offline ? 'Sin internet · reintentando…' : 'Abriendo el tablero…'}
          />
        )
      ) : null}

      {phase.kind === 'revoked' ? (
        <TvMessage
          kind="revoked"
          title="Esta pantalla se desvinculó"
          body="La quitaron desde el teléfono del gerente. Ya no muestra pedidos. En unos segundos aparece un código nuevo para vincularla otra vez."
          progressMs={9000}
        />
      ) : null}

      {settings && phase.kind === 'board' && phase.board ? (
        <TvSettingsPanel
          board={phase.board}
          onTest={() => {
            setSettings(false);
            localTest();
          }}
          onClose={() => setSettings(false)}
        />
      ) : null}

      {(pairing || phase.kind === 'board') && !settings && !call ? (
        <TvFullscreenButton persistent={pairing} />
      ) : null}

      {call ? <TvCallOverlay call={call} waiting={pendingCalls} /> : null}
    </div>
  );
}
