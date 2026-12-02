import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './auth-context';

const mocks = vi.hoisted(() => ({
  accessStatus: vi.fn(),
  registerIdentity: vi.fn(),
  observe: null as null | ((user: unknown) => void),
}));

vi.mock('../lib/api', () => ({
  api: {
    accessStatus: (...args: unknown[]) => mocks.accessStatus(...args),
    registerIdentity: (...args: unknown[]) => mocks.registerIdentity(...args),
  },
}));

vi.mock('../lib/firebase', () => ({
  firebaseConfigured: true,
  firebaseIdToken: async () => 'token',
  firebaseSignOut: async () => undefined,
  observeAuth: (callback: (user: unknown) => void) => {
    mocks.observe = callback;
    setTimeout(() => callback({ uid: 'ana', displayName: 'Ana', getIdToken: async () => 'token' }), 0);
    return () => undefined;
  },
}));

vi.mock('../lib/browser-session', () => ({
  hasBrowserSession: () => true,
  touchBrowserSession: () => undefined,
}));

vi.mock('../lib/resource-cache', () => ({ clearResourceCache: () => undefined }));

function Probe() {
  const { legal } = useAuth();
  return <p>{`estado:${legal.status}`}</p>;
}

const montar = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );

describe('consentimiento al restaurar la cuenta', () => {
  beforeEach(() => {
    mocks.accessStatus.mockReset();
    mocks.registerIdentity.mockReset().mockResolvedValue(undefined);
  });

  it('una consulta fallida queda sin comprobar, nunca al día', async () => {
    mocks.accessStatus.mockRejectedValue(new Error('sin red'));
    montar();
    expect(await screen.findByText('estado:sin-comprobar')).toBeTruthy();
  });

  it('con la respuesta del servidor deja pasar o pide aceptar', async () => {
    mocks.accessStatus.mockResolvedValue({
      reconsentimiento: { requerido: false, terminos_version: '2026-10', privacidad_version: '2026-10' },
    });
    montar();
    expect(await screen.findByText('estado:al-dia')).toBeTruthy();
  });
});
