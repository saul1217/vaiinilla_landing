/**
 * Pantalla completa del navegador para la tele en web (un iPad por HDMI, una laptop).
 * iPadOS Safari la permite sobre el documento; el iPhone solo sobre video, así que ahí
 * `fullscreenSupported` da false y el botón no sale.
 */
export type FullscreenDocument = {
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  fullscreenElement?: unknown;
  webkitFullscreenElement?: unknown;
  documentElement: {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => void;
  };
};

export function fullscreenSupported(doc: FullscreenDocument): boolean {
  const el = doc.documentElement;
  return (
    Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled) &&
    Boolean(el.requestFullscreen || el.webkitRequestFullscreen)
  );
}

export function isFullscreen(doc: FullscreenDocument): boolean {
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/** Tiene que llamarse dentro del toque: el navegador rechaza la pantalla completa fuera de un gesto. */
export function enterFullscreen(doc: FullscreenDocument): void {
  const el = doc.documentElement;
  if (el.requestFullscreen) {
    el.requestFullscreen().catch(() => undefined);
    return;
  }
  el.webkitRequestFullscreen?.();
}
