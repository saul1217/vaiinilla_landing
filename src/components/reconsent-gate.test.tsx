import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReconsentGate } from './reconsent-gate';

const mocks = vi.hoisted(() => ({
  acceptReconsent: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../lib/api', () => ({
  api: {
    getLegalVersions: vi.fn().mockResolvedValue({
      terminos_version: '2026-10',
      privacidad_version: '2026-10',
      terminos_url: 'https://example.test/terminos/2026-10',
      privacidad_url: 'https://example.test/privacidad/2026-10',
    }),
  },
}));

vi.mock('../context/auth-context', () => ({
  useAuth: () => ({
    user: { displayName: 'Ana' },
    ready: true,
    configured: true,
    signOut: mocks.signOut,
    reconsent: { requerido: true, terminos_version: '2026-10', privacidad_version: '2026-10' },
    acceptReconsent: mocks.acceptReconsent,
  }),
}));

describe('revalidación de términos a una cuenta existente', () => {
  it('no deja continuar hasta aceptar los dos documentos', async () => {
    render(<ReconsentGate />);

    expect(screen.getByText(/Actualizamos los términos/)).toBeTruthy();
    const continuar = screen.getByRole('button', { name: 'Aceptar y continuar' });
    expect(continuar).toHaveProperty('disabled', true);

    const [terminos, privacidad] = screen.getAllByRole('switch') as [HTMLElement, HTMLElement];
    await userEvent.click(terminos);
    expect(continuar).toHaveProperty('disabled', true);
    await userEvent.click(privacidad);
    expect(continuar).toHaveProperty('disabled', false);

    await userEvent.click(continuar);
    expect(mocks.acceptReconsent).toHaveBeenCalledTimes(1);
  });

  it('ofrece cerrar sesión a quien no quiere aceptar', async () => {
    render(<ReconsentGate />);

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
});
