import { Link, useParams } from 'react-router-dom';
import { PageShell } from '../components/shell';
import { pairingCodeLabel, parsePairingCode } from '../tv/screens';

const STEPS = [
  'Abre Vaiinilla y entra con tu cuenta de gerente',
  'Ve a Negocio → Pantallas → Vincular pantalla',
  'Escanea el código de la tele desde ahí o escribe el de arriba',
  'Revisa que sea tu negocio, ponle nombre a la pantalla y confirma',
];

/**
 * A dónde lleva el QR de la tele (`/tv/:código`) si se abre con la cámara del teléfono. Solo explica cómo terminar en
 * la app del gerente: aquí no se llama a ningún servicio de pantallas, así que abrir la liga nunca vincula la tele.
 * La vinculación pide la sesión de gerente y se confirma en la app, con el negocio y el nombre de la pantalla.
 */
export function TvLinkPage() {
  const { code: raw = '' } = useParams<{ code: string }>();
  const code = parsePairingCode(raw);

  return (
    <PageShell>
      <main id="main-content" className="app-page">
        <div className="container">
          <p className="eyebrow">Vaiinilla TV</p>
          {code ? (
            <>
              <h1>Vincula esta pantalla desde la app</h1>
              <p className="app-lead">
                Abrir esta liga no vincula nada. Para que la tele anuncie los pedidos de tu negocio, termina en la app de
                Vaiinilla con tu cuenta de gerente.
              </p>
              <div className="panel-card tv-link-code">
                <p>Código de la pantalla</p>
                <strong data-testid="tv-link-code">{pairingCodeLabel(code)}</strong>
              </div>
              <ol className="tv-link-steps">
                {STEPS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="muted">El código vence en unos minutos. Si ya venció, la tele muestra uno nuevo.</p>
            </>
          ) : (
            <>
              <h1>Ese no es el código de una pantalla</h1>
              <p className="app-lead">Revisa el código de 6 letras que muestra la tele.</p>
              <Link className="btn btn--primary" to="/">
                Ir al inicio
              </Link>
            </>
          )}
        </div>
      </main>
    </PageShell>
  );
}
