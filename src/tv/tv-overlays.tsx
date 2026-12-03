import { useEffect } from 'react';
import { announcesLabel, CALL_MS, nameVisibilityLabel, platformLabel, type TvBoard, type TvCall } from './screens';
import { TvIcon } from './tv-icons';
import { TvButton } from './tv-parts';

/** El llamado a pantalla completa (Doop TV11): seis segundos, con la onda que sale de la tarjeta y su barra. */
export function TvCallOverlay({ call, waiting }: { call: TvCall; waiting: number }) {
  return (
    <div className="tv-call-overlay" role="alert" aria-live="assertive">
      <div className="tv-call-wrap">
        <div className="tv-call-wave" aria-hidden="true" />
        <div key={call.key} className={`tv-call-card ${call.test ? 'is-test' : ''}`}>
          <div className="tv-call-card__eyebrow">
            <TvIcon name="bell" className="tv-call-card__bell" />
            <span>{call.test ? 'LLAMADO DE PRUEBA' : 'TU PEDIDO ESTÁ LISTO'}</span>
          </div>
          <div className="tv-call-card__folio">{call.folio}</div>
          {call.name ? <div className="tv-call-card__name">{call.name}</div> : null}
          <div className="tv-call-card__place">{call.place}</div>
          <div className="tv-call-card__track">
            <div
              key={`bar-${call.key}`}
              className="tv-call-card__bar"
              style={{ animationDuration: `${CALL_MS}ms` }}
            />
          </div>
        </div>
      </div>
      {waiting > 0 ? (
        <div className="tv-call-overlay__waiting">
          {waiting === 1 ? 'Después sigue 1 llamado más' : `Después siguen ${waiting} llamados`}
        </div>
      ) : null}
    </div>
  );
}

/** Pantalla de un solo mensaje: arranque, vinculada y desvinculada (Doop TV01, TV04 y TV16). */
export function TvMessage({
  kind,
  title,
  body,
  progressMs,
}: {
  kind: 'starting' | 'linked' | 'revoked';
  title: string;
  body?: string;
  progressMs?: number;
}) {
  return (
    <div className="tv-screen tv-message">
      <div className={`tv-message__badge tv-message__badge--${kind}`} aria-hidden="true">
        {kind === 'linked' ? (
          <TvIcon name="check" className="tv-message__icon" />
        ) : kind === 'revoked' ? (
          <TvIcon name="link-2" className="tv-message__icon" />
        ) : (
          <span className="tv-message__v">V</span>
        )}
      </div>
      <h1 className={`tv-message__title ${kind === 'starting' ? 'is-starting' : ''}`}>{title}</h1>
      {body ? <p className="tv-message__body">{body}</p> : null}
      {progressMs ? (
        <div className="tv-message__track">
          <div
            className={`tv-message__bar ${kind === 'revoked' ? 'is-revoked' : ''}`}
            style={{ animationDuration: `${progressMs}ms` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Ajustes en pantalla (Doop TV17). Lo que cambia la pantalla se hace desde el teléfono del gerente. */
export function TvSettingsPanel({
  board,
  onTest,
  onClose,
}: {
  board: TvBoard;
  onTest: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const s = board.screen.settings;
  const rows: [string, string][] = [
    ['Anuncia', announcesLabel(s)],
    ['Cliente', nameVisibilityLabel(s.nameVisibility)],
    ['Sale de la lista', `A los ${s.removeAfterMinutes} min sin recoger`],
    ['Equipo', platformLabel(board.screen.platform)],
  ];

  return (
    <div className="tv-settings-backdrop" onClick={onClose}>
      <aside
        className="tv-settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Ajustes de la pantalla"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tv-settings__eyebrow">AJUSTES DE LA PANTALLA</div>
        <h2 className="tv-settings__title">{board.screen.name}</h2>
        <div className="tv-settings__store">{board.store.name}</div>

        <div className="tv-settings__actions">
          <TvButton label="Probar llamado" icon="bell" autoFocus onPress={onTest} />
          <TvButton label="Cerrar" icon="x" onPress={onClose} />
        </div>

        <p className="tv-settings__note">
          El nombre, qué pedidos anuncia y la privacidad se cambian en Vaiinilla, en el teléfono del gerente:
          Negocio → Pantallas. Desde ahí también se desvincula.
        </p>

        <dl className="tv-settings__rows">
          {rows.map(([label, value]) => (
            <div key={label} className="tv-settings__row">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        <div className="tv-settings__back">Esc para cerrar</div>
      </aside>
    </div>
  );
}
