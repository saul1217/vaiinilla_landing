import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/auth-context';
import type { LegalVersions } from '../types/api';
import { LegalToggle } from './signup-steps';

/**
 * A quien ya tenía cuenta se le pide aceptar la versión vigente de los términos cuando cambia.
 * Cubre toda la web: sin aceptar no se navega (y puede cerrar sesión y seguir como invitado). Si no se pudo
 * comprobar el consentimiento, tampoco se navega: se ofrece reintentar o cerrar sesión.
 */
export function ReconsentGate({ children }: { children: React.ReactNode }) {
  const { ready, user, legal, retryLegal, acceptReconsent, signOut } = useAuth();
  const [docs, setDocs] = useState<LegalVersions | null>(null);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const required = legal.status === 'requerido';

  useEffect(() => {
    if (!required) return;
    void api
      .getLegalVersions()
      .then(setDocs)
      .catch(() => setDocs(null));
  }, [required]);

  if (!ready || !user) return <>{children}</>;

  if (legal.status === 'comprobando') {
    return (
      <main id="main-content" className="alumno-signup">
        <section className="alumno-signup__page" role="status">
          <p className="alumno-muted">Validando tu cuenta…</p>
        </section>
      </main>
    );
  }

  if (legal.status === 'sin-comprobar') {
    return (
      <main id="main-content" className="alumno-signup">
        <section className="alumno-signup__page">
          <h1>No pudimos comprobar tu cuenta</h1>
          <p className="alumno-signup__lead">
            Revisa tu conexión y vuelve a intentarlo. Mientras tanto no seguimos navegando.
          </p>
          <button className="alumno-btn alumno-btn--lime" type="button" onClick={retryLegal}>
            Reintentar
          </button>
          <button className="alumno-link" type="button" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </section>
      </main>
    );
  }

  if (legal.status !== 'requerido') return <>{children}</>;

  async function accept(event: FormEvent) {
    event.preventDefault();
    if (!terms || !privacy || busy) return;
    setBusy(true);
    setError(null);
    try {
      await acceptReconsent();
    } catch {
      setError('No pudimos guardar tu aceptación. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="alumno-signup">
      <form className="alumno-signup__form" onSubmit={(event) => void accept(event)}>
        <section className="alumno-signup__page">
          <h1>Términos y privacidad</h1>
          <p className="alumno-signup__lead">
            Actualizamos los términos y el aviso de privacidad. Acepta las versiones nuevas para seguir
            usando tu cuenta.
          </p>
          <div className="alumno-signup__legal">
            <LegalToggle
              checked={terms}
              onChange={setTerms}
              label="Acepto los términos y condiciones"
              href={docs?.terminos_url}
              linkLabel={docs ? `Leer términos ${docs.terminos_version}` : null}
            />
            <LegalToggle
              checked={privacy}
              onChange={setPrivacy}
              label="Acepto el aviso de privacidad"
              href={docs?.privacidad_url}
              linkLabel={docs ? `Leer privacidad ${docs.privacidad_version}` : null}
            />
            {docs ? null : <p className="alumno-muted">Cargando los documentos legales…</p>}
          </div>
          {error ? (
            <p className="alumno-error" role="alert">
              {error}
            </p>
          ) : null}
          <p className="alumno-muted">Versión vigente: {legal.reconsent.terminos_version}</p>
          <button
            className="alumno-btn alumno-btn--lime"
            type="submit"
            disabled={!terms || !privacy || busy}
          >
            Aceptar y continuar
          </button>
          <button className="alumno-link" type="button" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </section>
      </form>
    </main>
  );
}
