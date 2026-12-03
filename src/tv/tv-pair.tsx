import { countdownLabel, pairingCodeLabel, pairingQrValue } from './screens';
import type { PairingRequest } from './tv-api';
import { TvIcon } from './tv-icons';
import { TvHeader } from './tv-parts';
import { TvQrCode } from './tv-qr';

const STEPS = [
  'Abre Vaiinilla con tu cuenta de gerente',
  'Negocio → Pantallas → Vincular pantalla',
  'Escanea el código de la derecha',
];

/**
 * Vincular la tele (Doop TV02, TV03 y TV05): el QR con el código para teclearlo si la cámara no lo lee,
 * la cuenta regresiva y, cuando un gerente lo escanea, quién la está vinculando.
 */
export function TvPairScreen({
  request,
  claimedBy,
  store,
  offline,
  renewed,
  now,
  clock,
}: {
  request: PairingRequest | null;
  claimedBy: string | null;
  store: string | null;
  offline: boolean;
  renewed: boolean;
  now: number;
  clock: string;
}) {
  const status = offline ? 'Sin conexión' : claimedBy ? 'Esperando confirmación' : 'Esperando vínculo';

  return (
    <div className="tv-screen">
      <TvHeader store="Vaiinilla TV" screen="Pantalla sin vincular" status={status} offline={offline} clock={clock} />

      {claimedBy || store ? (
        <main className="tv-pair-claimed">
          <div className="tv-pair-claimed__badge">
            <TvIcon name="smartphone" className="tv-pair-claimed__icon" />
          </div>
          <h1 className="tv-pair-claimed__title">Código escaneado</h1>
          <p className="tv-pair-claimed__who">
            <strong>{claimedBy ?? 'Un gerente'}</strong> está vinculando esta pantalla
            {store ? (
              <>
                {' a '}
                <strong>{store}</strong>
              </>
            ) : null}
          </p>
          <p className="tv-pair-claimed__hint">
            Termina en el teléfono: elige el nombre y qué pedidos anuncia
          </p>
        </main>
      ) : (
        <main className="tv-pair">
          <section className="tv-pair__left">
            <div className="tv-pair__eyebrow">PASO ÚNICO</div>
            <h1 className="tv-pair__title">
              Vincula esta pantalla
              <br />
              con tu tienda
            </h1>
            <ol className="tv-pair__steps">
              {STEPS.map((step, i) => (
                <li key={step} className={`tv-pair__step ${i === 2 ? 'is-last' : ''}`}>
                  <span className="tv-pair__step-num">{i + 1}</span>
                  <span className="tv-pair__step-text">{step}</span>
                </li>
              ))}
            </ol>
            <div className="tv-pair__code-box">
              <div className="tv-pair__code-label">¿La cámara no lo lee? Escribe este código en la app</div>
              <div className="tv-pair__code-value">
                {request ? pairingCodeLabel(request.code) : '··· · ···'}
              </div>
            </div>
          </section>

          <section className="tv-pair__right">
            <div className={`tv-qr-frame ${offline ? 'is-offline' : ''}`}>
              <div className="tv-qr-card">
                {request ? (
                  <TvQrCode
                    key={request.code}
                    value={pairingQrValue(request.code, window.location.origin)}
                    label="Código para vincular la pantalla"
                  />
                ) : (
                  <div className="tv-qr-card__empty">
                    <TvIcon
                      name={offline ? 'wifi-off' : 'loader'}
                      className={`tv-qr-card__icon ${offline ? '' : 'is-spin'}`}
                    />
                  </div>
                )}
              </div>
            </div>

            {offline ? (
              <div className="tv-pair__offline">
                <TvIcon name="wifi-off" className="tv-pair__offline-icon" />
                <span>Sin internet · revisa el wifi de la tele</span>
              </div>
            ) : renewed ? (
              <div className="tv-pair__renewed">El código anterior venció: este es nuevo</div>
            ) : (
              <div className="tv-pair__countdown">
                El código se renueva en{' '}
                <span className="tv-pair__countdown-num">
                  {request ? countdownLabel(request.expiresAt, now) : '—'}
                </span>
              </div>
            )}

            <div className="tv-pair__sub">Solo sirve una vez y solo para esta pantalla</div>
          </section>
        </main>
      )}

      <footer className="tv-pair__footer">Solo anuncia pedidos listos</footer>
    </div>
  );
}
