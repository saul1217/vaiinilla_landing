import type { ReactNode } from 'react';
import { folioLabel, placeLabel, waitLabel, type CardTone, type TvOrder } from './screens';
import { TvIcon, type TvIconName } from './tv-icons';

export function TvHeader({
  store,
  screen,
  status,
  offline = false,
  clock,
  right,
}: {
  store: string;
  screen: string;
  status: string;
  offline?: boolean;
  clock: string;
  right?: ReactNode;
}) {
  return (
    <header className="tv-header">
      <div className="tv-header__brand">
        <div className="tv-badge" aria-hidden="true">
          V
        </div>
        <div>
          <div className="tv-header__store">{store}</div>
          <div className="tv-header__screen">{screen}</div>
        </div>
      </div>
      <div className="tv-header__right">
        {right}
        <div className={`tv-status ${offline ? 'is-offline' : ''}`}>
          <span className="tv-status__dot" aria-hidden="true" />
          <span>{status}</span>
        </div>
        <time className="tv-clock">{clock}</time>
      </div>
    </header>
  );
}

/** Un pedido listo: el folio enorme, el nombre según la privacidad y dónde se recoge. */
export function ReadyCard({ order, now, tone }: { order: TvOrder; now: number; tone: CardTone }) {
  const folio = folioLabel(order.folio);
  const place = placeLabel(order);
  return (
    <article
      className={`tv-card tv-card--${tone}`}
      aria-label={`Pedido ${folio}${order.name ? `, ${order.name}` : ''}. ${place}`}
    >
      <div className="tv-card__top">
        <span className="tv-card__eyebrow">PEDIDO</span>
        <span className="tv-card__wait">{waitLabel(order.readyAt, now)}</span>
      </div>
      <div className="tv-card__folio">{folio}</div>
      <div className="tv-card__bottom">
        <div className="tv-card__name">{order.name ?? 'Pedido sin nombre'}</div>
        <div className="tv-card__place">{place}</div>
      </div>
    </article>
  );
}

export function TvButton({
  label,
  onPress,
  tone = 'normal',
  autoFocus = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  tone?: 'normal' | 'peligro';
  autoFocus?: boolean;
  icon?: TvIconName;
}) {
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      onClick={onPress}
      className={`tv-btn ${tone === 'peligro' ? 'tv-btn--danger' : ''}`}
    >
      {icon ? <TvIcon name={icon} className="tv-btn__icon" /> : null}
      <span>{label}</span>
    </button>
  );
}
