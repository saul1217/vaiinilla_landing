const EXPLORE_KEY = 'vaiinilla.buyer.guest-explore.v1';
const BUY_KEY = 'vaiinilla.buyer.guest-buy.v1';

export function isGuestExplore(): boolean {
  try {
    return sessionStorage.getItem(EXPLORE_KEY) === '1';
  } catch {
    // Sin sessionStorage (prerender en Node) no hay modo invitado.
    return false;
  }
}

export function enableGuestExplore(): void {
  sessionStorage.setItem(EXPLORE_KEY, '1');
}

export function disableGuestExplore(): void {
  sessionStorage.removeItem(EXPLORE_KEY);
}

export function isGuestBuy(): boolean {
  try {
    return sessionStorage.getItem(BUY_KEY) === '1';
  } catch {
    // Sin sessionStorage (prerender en Node) no hay modo invitado.
    return false;
  }
}

export function enableGuestBuy(): void {
  sessionStorage.setItem(BUY_KEY, '1');
  enableGuestExplore();
}

export function disableGuestBuy(): void {
  sessionStorage.removeItem(BUY_KEY);
}
