import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LegalConsent } from '../context/auth-context';
import { ReconsentGate } from './reconsent-gate';

const mocks = vi.hoisted(() => ({
  acceptReconsent: vi.fn(),
  retryLegal: vi.fn(),
  signOut: vi.fn(),
  legal: { status: 'requerido' } as LegalConsent,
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
    legal: mocks.legal,
    retryLegal: mocks.retryLegal,
    acceptReconsent: mocks.acceptReconsent,
  }),
}));

const requerido: LegalConsent = {
  status: 'requerido',
  reconsent: { requerido: true, terminos_version: '2026-10', privacidad_version: '2026-10' },
};

const montar = () =>
  render(
    <ReconsentGate>
      <p>Sitio del cliente</p>
    </ReconsentGate>,
  );

describe('revalidación de términos a una cuenta existente', () => {
  beforeEach(() => {
    mocks.acceptReconsent.mockReset().mockResolvedValue(undefined);
    mocks.signOut.mockReset().mockResolvedValue(undefined);
    mocks.retryLegal.mockReset();
    mocks.legal = requerido;
  });

  it('no deja continuar hasta aceptar los dos documentos', async () => {
    montar();

    expect(screen.queryByText('Sitio del cliente')).toBeNull();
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
    montar();

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('con la cuenta al día navega con normalidad', () => {
    mocks.legal = { status: 'al-dia' };
    montar();
    expect(screen.getByText('Sitio del cliente')).toBeTruthy();
  });

  it('no deja navegar mientras se comprueba el consentimiento', () => {
    mocks.legal = { status: 'comprobando' };
    montar();
    expect(screen.queryByText('Sitio del cliente')).toBeNull();
    expect(screen.getByText('Validando tu cuenta…')).toBeTruthy();
  });

  it('si la consulta al servidor falló no deja entrar y ofrece reintentar o cerrar sesión', async () => {
    mocks.legal = { status: 'sin-comprobar' };
    montar();

    expect(screen.queryByText('Sitio del cliente')).toBeNull();
    expect(screen.getByText('No pudimos comprobar tu cuenta')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mocks.retryLegal).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
});
