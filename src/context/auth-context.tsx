/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import { api } from '../lib/api';
import { firebaseConfigured, firebaseIdToken, firebaseSignOut, observeAuth } from '../lib/firebase';
import { hasBrowserSession, touchBrowserSession } from '../lib/browser-session';
import { clearResourceCache } from '../lib/resource-cache';
import type { Reconsentimiento } from '../types/api';

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
  /** La cuenta existe pero solo aceptó una versión legal anterior: hay que pedirla otra vez. */
  reconsent: Reconsentimiento | null;
  /** Registra la aceptación de las versiones vigentes y vuelve a preguntar al servidor. */
  acceptReconsent: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [reconsent, setReconsent] = useState<Reconsentimiento | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = observeAuth((nextUser) => {
      if (nextUser && !hasBrowserSession()) {
        setUser(null);
        void firebaseSignOut().finally(() => {
          if (active) setReady(true);
        });
        return;
      }
      if (nextUser) touchBrowserSession();
      setUser(nextUser);
      setReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut();
    clearResourceCache();
    setReconsent(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!user) return;
      try {
        const token = await firebaseIdToken(user);
        const { reconsentimiento } = await api.accessStatus(token);
        if (active) setReconsent(reconsentimiento.requerido ? reconsentimiento : null);
      } catch {
        // Sin respuesta del servidor no se bloquea la web: se vuelve a preguntar en la siguiente carga.
        if (active) setReconsent(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const acceptReconsent = useCallback(async () => {
    if (!user || !reconsent) return;
    const token = await firebaseIdToken(user);
    await api.registerIdentity(token, {
      nombre: user.displayName?.trim() || 'Cliente',
      terminos_version: reconsent.terminos_version,
      privacidad_version: reconsent.privacidad_version,
    });
    const { reconsentimiento } = await api.accessStatus(token);
    setReconsent(reconsentimiento.requerido ? reconsentimiento : null);
  }, [reconsent, user]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, configured: firebaseConfigured, signOut, reconsent, acceptReconsent }),
    [acceptReconsent, ready, reconsent, signOut, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return context;
}
