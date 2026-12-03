import { useEffect, useState } from 'react';
import { boardLayout, cardTone, folioLabel, placeLabel, type TvBoard, type TvOrder } from './screens';
import { TvIcon } from './tv-icons';
import { ReadyCard, TvHeader } from './tv-parts';

const PAGE_MS = 8000;

function clockOf(ms: number) {
  return new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * El tablero de la tele (Doop TV10 a TV15): solo pedidos listos.
 * Con pocos, el más reciente en grande; con muchos, en páginas que avanzan solas;
 * sin pedidos, dónde va a aparecer el número; con la caja cerrada y nada listo, reposo;
 * sin internet, la lista atenuada y el aviso arriba.
 */
export function TvBoardScreen({
  board,
  offline,
  failedSince,
  now,
  clock,
  onOpenSettings,
}: {
  board: TvBoard;
  offline: boolean;
  failedSince: number | null;
  now: number;
  clock: string;
  onOpenSettings: () => void;
}) {
  const layout = boardLayout(board.orders);

  if (!board.cashOpen && board.orders.length === 0 && !offline) {
    return <TvClosed store={board.store.name} />;
  }

  return (
    <div className="tv-screen">
      <TvHeader
        store={board.store.name}
        screen={board.screen.name}
        status={offline ? 'Sin conexión' : 'En vivo'}
        offline={offline}
        clock={clock}
        right={
          <button
            type="button"
            className="tv-header__settings"
            onClick={onOpenSettings}
            aria-label="Ajustes de la pantalla"
          >
            Ajustes
          </button>
        }
      />

      {offline ? (
        <div className="tv-offline-bar" role="status">
          <TvIcon name="refresh-cw" className="tv-offline-bar__icon" />
          <span>
            {`Sin internet · reconectando${failedSince ? `. La lista puede estar desactualizada desde las ${clockOf(failedSince)}` : ''}`}
          </span>
        </div>
      ) : null}

      <main className={`tv-board-body ${offline ? 'is-offline' : ''}`}>
        {layout.kind === 'empty' ? <TvEmpty /> : null}
        {layout.kind === 'hero' ? <HeroBoard hero={layout.hero} rest={layout.rest} now={now} /> : null}
        {layout.kind === 'pages' ? <PagedBoard pages={layout.pages} now={now} total={board.orders.length} /> : null}
      </main>

      <footer className="tv-board-footer">
        <span className={offline ? 'tv-board-footer__warn' : ''}>
          {offline
            ? 'Mientras tanto no se anuncian llamados nuevos. Pregunta en Caja.'
            : '¿No ves tu número? Pregunta en Caja con tu folio'}
        </span>
        <div className="tv-board-footer__right">
          <span className="tv-board-footer__legend">
            <span className="tv-board-footer__swatch" aria-hidden="true" />
            Te esperamos hace rato
          </span>
          <span>
            Pide sin fila en <strong className="tv-board-footer__url">vaiinilla.app/pedir</strong>
          </span>
        </div>
      </footer>
    </div>
  );
}

function HeroBoard({ hero, rest, now }: { hero: TvOrder; rest: TvOrder[]; now: number }) {
  const total = rest.length + 1;
  return (
    <div className="tv-hero-layout">
      <section className="tv-hero-col">
        <div className="tv-hero-ring" aria-hidden="true" />
        <article key={hero.id} className="tv-hero-card">
          <div className="tv-hero-card__eyebrow">
            <TvIcon name="bell" className="tv-hero-card__bell" />
            <span>RECIÉN LISTO</span>
          </div>
          <div className="tv-hero-card__folio">{folioLabel(hero.folio)}</div>
          <div className="tv-hero-card__name">{hero.name ?? 'Pedido sin nombre'}</div>
          <div className="tv-hero-card__place">{placeLabel(hero)}</div>
          <div className="tv-hero-card__pill">
            <TvIcon name="smartphone" className="tv-hero-card__phone" />
            <span>También te avisamos en tu teléfono</span>
          </div>
        </article>
      </section>

      <section className="tv-ready-col">
        <div className="tv-ready-col__head">
          <h2 className="tv-ready-col__title">Listos para recoger</h2>
          <span className="tv-ready-col__count">{total === 1 ? '1 pedido' : `${total} pedidos`}</span>
        </div>
        {rest.length === 0 ? (
          <div className="tv-ready-col__only">Por ahora es el único listo</div>
        ) : (
          <div className="tv-ready-grid">
            {rest.slice(0, 9).map((order) => (
              <ReadyCard key={order.id} order={order} now={now} tone={cardTone(order, now, false)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PagedBoard({ pages, now, total }: { pages: TvOrder[][]; now: number; total: number }) {
  const [page, setPage] = useState(0);
  const count = pages.length;

  useEffect(() => {
    const timer = setInterval(() => setPage((p) => (p + 1) % Math.max(1, count)), PAGE_MS);
    return () => clearInterval(timer);
  }, [count]);

  const current = Math.min(page, count - 1);
  const shown = pages[current] ?? [];

  return (
    <div className="tv-paged">
      <div className="tv-paged__head">
        <h2 className="tv-ready-col__title">
          Listos para recoger <span className="tv-paged__total">· {total}</span>
        </h2>
        <div className="tv-paged__meta">
          <span className="tv-paged__counter">{`Página ${current + 1} de ${count}`}</span>
          <div className="tv-paged__bars">
            {pages.map((_, i) => (
              <div key={i} className="tv-paged__bar">
                {i === current ? (
                  <div key={`p-${current}`} className="tv-paged__bar-fill is-active" />
                ) : i < current ? (
                  <div className="tv-paged__bar-fill is-done" />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div key={current} className="tv-paged__grid">
        {shown.map((order) => (
          <ReadyCard key={order.id} order={order} now={now} tone={cardTone(order, now, false)} />
        ))}
      </div>
    </div>
  );
}

function TvEmpty() {
  return (
    <div className="tv-empty">
      <div className="tv-empty__eyebrow">LISTOS PARA RECOGER · 0</div>
      <h1 className="tv-empty__title">
        Aquí aparece tu número
        <br />
        <span className="tv-empty__accent">cuando tu pedido esté listo</span>
      </h1>
      <p className="tv-empty__sub">
        Busca el folio de tu ticket o de la app. Te llamamos aquí y en tu teléfono.
      </p>
    </div>
  );
}

/** Reposo con la caja cerrada (Doop TV15): brillo bajo y el contenido se mueve despacio para cuidar la pantalla. */
function TvClosed({ store }: { store: string }) {
  return (
    <div className="tv-screen tv-closed">
      <div className="tv-closed__drift">
        <div className="tv-closed__badge" aria-hidden="true">
          V
        </div>
        <div className="tv-closed__store">{store}</div>
        <h1 className="tv-closed__title">Cerrado por ahora</h1>
        <p className="tv-closed__sub">La pantalla se enciende sola al abrir caja</p>
      </div>
    </div>
  );
}
