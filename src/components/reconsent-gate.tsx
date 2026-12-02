import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/auth-context';
import type { LegalVersions } from '../types/api';
import { LegalToggle } from './signup-steps';

/**
 * A quien ya tenía cuenta se le pide aceptar la versión vigente de los términos cuando cambia.
 * Cubre toda la web: sin aceptar no se navega (y puede cerrar sesión y seguir como invitado).
 */
export function ReconsentGate() {
  const { reconsent, acceptReconsent, signOut } = useAuth();
  const [legal, setLegal] = useState<LegalVersions | null>(null);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getLegalVersions()
      .then(setLegal)
      .catch(() => setLegal(null));
  }, []);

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
              href={legal?.terminos_url}
              linkLabel={legal ? `Leer términos ${legal.terminos_version}` : null}
            />
            <LegalToggle
              checked={privacy}
              onChange={setPrivacy}
              label="Acepto el aviso de privacidad"
              href={legal?.privacidad_url}
              linkLabel={legal ? `Leer privacidad ${legal.privacidad_version}` : null}
            />
            {legal ? null : <p className="alumno-muted">Cargando los documentos legales…</p>}
          </div>
          {error ? (
            <p className="alumno-error" role="alert">
              {error}
            </p>
          ) : null}
          {reconsent ? (
            <p className="alumno-muted">
              Versión vigente: {reconsent.terminos_version}
            </p>
          ) : null}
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
