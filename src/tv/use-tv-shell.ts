import { useEffect, useState } from 'react';

/** La hora que avanza sola, cada 15 s (alcanza para «Hace N min» y el reloj). */
export function useNow(stepMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(timer);
  }, [stepMs]);
  return now;
}

/**
 * En web, la tele se puede anclar a la pantalla de inicio del iPad y abre sin barras (`/tv.webmanifest`),
 * y la pantalla no se duerme: pide Screen Wake Lock y lo renueva al regresar a la pestaña.
 */
export function useTvWebShell() {
  useEffect(() => {
    const head = document.head;
    const prevManifest = head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prevManifestHref = prevManifest?.getAttribute('href') ?? null;
    const added: Element[] = [];

    if (prevManifest) {
      prevManifest.setAttribute('href', '/tv.webmanifest');
    } else {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/tv.webmanifest';
      head.appendChild(link);
      added.push(link);
    }

    const ensure = (tag: 'meta' | 'link', key: 'name' | 'rel', value: string, attrs: Record<string, string>) => {
      if (head.querySelector(`${tag}[${key}="${value}"]`)) return;
      const el = document.createElement(tag);
      el.setAttribute(key, value);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      head.appendChild(el);
      added.push(el);
    };

    ensure('link', 'rel', 'apple-touch-icon', { href: '/tv-icon.png' });
    ensure('meta', 'name', 'apple-mobile-web-app-capable', { content: 'yes' });
    ensure('meta', 'name', 'mobile-web-app-capable', { content: 'yes' });
    ensure('meta', 'name', 'apple-mobile-web-app-status-bar-style', { content: 'black-translucent' });
    ensure('meta', 'name', 'apple-mobile-web-app-title', { content: 'Vaiinilla TV' });

    type Sentinel = { released: boolean; release: () => Promise<void> };
    const wakeLock = (navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } }).wakeLock;
    let sentinel: Sentinel | null = null;
    const keepAwake = () => {
      if (!wakeLock || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
      wakeLock.request('screen').then(
        (s) => {
          sentinel = s;
        },
        () => undefined,
      );
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);

    return () => {
      document.removeEventListener('visibilitychange', keepAwake);
      sentinel?.release().catch(() => undefined);
      if (prevManifest && prevManifestHref) prevManifest.setAttribute('href', prevManifestHref);
      for (const el of added) el.remove();
    };
  }, []);
}
