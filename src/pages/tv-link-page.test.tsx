import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TvLinkPage } from './tv-link-page';

vi.mock('../context/auth-context', () => ({
  useAuth: () => ({ user: null, ready: true, configured: false, signOut: vi.fn() }),
}));

vi.mock('../context/cart-context', () => ({
  useCart: () => ({ cart: null }),
}));

const request = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  request,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tv/:code" element={<TvLinkPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('TvLinkPage (/tv/:código)', () => {
  afterEach(() => request.mockReset());

  it('muestra el código y manda a terminar en la app del gerente, sin vincular nada', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      renderAt('/tv/k7p-4qx');
      expect(screen.getByRole('heading', { name: /vincula esta pantalla desde la app/i })).toBeInTheDocument();
      expect(screen.getByTestId('tv-link-code')).toHaveTextContent('K7P · 4QX');
      expect(screen.getByText(/abrir esta liga no vincula nada/i)).toBeInTheDocument();
      expect(screen.getByText(/cuenta de gerente/i, { selector: 'li' })).toBeInTheDocument();
      expect(screen.getByText(/revisa que sea tu negocio, ponle nombre a la pantalla y confirma/i)).toBeInTheDocument();
      expect(request).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('con un código que no es de pantalla lo dice y no lo muestra', () => {
    renderAt('/tv/hola');
    expect(screen.getByRole('heading', { name: /ese no es el código de una pantalla/i })).toBeInTheDocument();
    expect(screen.queryByTestId('tv-link-code')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
