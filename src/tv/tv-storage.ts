import type { ScreenPlatform } from './screens';

const TV_TOKEN_KEY = 'vaiinilla.tv.token';

export interface TvTokenStore {
  read(): Promise<string | null>;
  save(token: string): Promise<void>;
  forget(): Promise<void>;
}

export const tvTokenStore: TvTokenStore = {
  read() {
    try {
      return Promise.resolve(window.localStorage.getItem(TV_TOKEN_KEY));
    } catch {
      return Promise.resolve(null);
    }
  },
  save(token: string) {
    try {
      window.localStorage.setItem(TV_TOKEN_KEY, token);
    } catch {
      // Sin almacenamiento disponible (modo privado estricto): la tele sigue funcionando en memoria.
    }
    return Promise.resolve();
  },
  forget() {
    try {
      window.localStorage.removeItem(TV_TOKEN_KEY);
    } catch {
      // Sin almacenamiento disponible.
    }
    return Promise.resolve();
  },
};

export function tvPlatform(): ScreenPlatform {
  return 'otra';
}
