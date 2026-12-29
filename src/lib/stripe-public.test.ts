import { describe, expect, it } from 'vitest';
import {
  assertStripeKeyMatchesApi,
  expectedStripeKeyMode,
  isProductionApiUrl,
  isSecretStripeMaterial,
  isStripeCheckoutEnabled,
  resolveStripePublishableKey,
  StripeKeyMismatchError,
} from './stripe-public';

const productionApiUrl = 'https://vaiinillaback.up.railway.app/api/v1';
const newProductionApiUrl = 'https://api.vaiinilla.app/api/v1';
const developmentApiUrl = 'https://vaiinillaback-development.up.railway.app/api/v1';

describe('isProductionApiUrl', () => {
  it('reconoce el dominio nuevo y el viejo de la API de producción', () => {
    expect(isProductionApiUrl(newProductionApiUrl)).toBe(true);
    expect(isProductionApiUrl('https://api.vaiinilla.app')).toBe(true);
    expect(isProductionApiUrl('https://API.Vaiinilla.app/api/v1')).toBe(true);
    expect(isProductionApiUrl(productionApiUrl)).toBe(true);
    expect(isProductionApiUrl('https://vaiinillaback.up.railway.app')).toBe(true);
  });

  it('no cuenta development, rutas relativas ni local como producción', () => {
    expect(isProductionApiUrl(developmentApiUrl)).toBe(false);
    expect(isProductionApiUrl('/api/v1')).toBe(false);
    expect(isProductionApiUrl('http://localhost:3000/api/v1')).toBe(false);
    expect(isProductionApiUrl('http://127.0.0.1:3000/api/v1')).toBe(false);
    expect(isProductionApiUrl('')).toBe(false);
  });

  it('compara el host exacto y no un pedazo del texto', () => {
    expect(isProductionApiUrl('https://api.vaiinilla.app.ejemplo.com/api/v1')).toBe(false);
    expect(isProductionApiUrl('https://otra-api.vaiinilla.app/api/v1')).toBe(false);
    expect(isProductionApiUrl('https://ejemplo.com/api.vaiinilla.app/api/v1')).toBe(false);
    expect(isProductionApiUrl('https://ejemplo.com/?api=vaiinillaback.up.railway.app')).toBe(false);
  });
});

describe('stripe public key resolver', () => {
  it('exige pk_test en development y pk_live en production', () => {
    expect(expectedStripeKeyMode('development')).toBe('test');
    expect(expectedStripeKeyMode('production')).toBe('live');

    expect(
      resolveStripePublishableKey({
        received: 'pk_test_51Vaiinilla',
        environment: 'development',
        apiUrl: '/api/v1',
      }),
    ).toBe('pk_test_51Vaiinilla');
    expect(
      resolveStripePublishableKey({
        received: 'pk_live_51Vaiinilla',
        environment: 'production',
        apiUrl: productionApiUrl,
      }),
    ).toBe('pk_live_51Vaiinilla');
  });

  it('usa VITE_APP_ENV si no se indica el ambiente', () => {
    // vite.config.ts fija VITE_APP_ENV=development para las pruebas.
    expect(resolveStripePublishableKey({ received: 'pk_test_51Vaiinilla' })).toBe('pk_test_51Vaiinilla');
    expect(isStripeCheckoutEnabled()).toBe(true);
  });

  it('falla si una clave live llega a development o una de test a production', () => {
    expect(() =>
      resolveStripePublishableKey({ received: 'pk_live_51Vaiinilla', environment: 'development' }),
    ).toThrow(StripeKeyMismatchError);
    expect(() =>
      resolveStripePublishableKey({ received: 'pk_test_51Vaiinilla', environment: 'production' }),
    ).toThrow(StripeKeyMismatchError);
    expect(() => assertStripeKeyMatchesApi('pk_live_51Vaiinilla', '/api/v1')).toThrow(
      /live contra la API de development/i,
    );
    expect(() => assertStripeKeyMatchesApi('pk_test_51Vaiinilla', productionApiUrl)).toThrow(
      /test contra la API de production/i,
    );
    expect(() => assertStripeKeyMatchesApi('pk_test_51Vaiinilla', newProductionApiUrl)).toThrow(
      /test contra la API de production/i,
    );
    expect(() =>
      resolveStripePublishableKey({
        received: 'pk_test_51Vaiinilla',
        environment: 'development',
        apiUrl: newProductionApiUrl,
      }),
    ).toThrow(/test contra la API de production/i);
    expect(() => assertStripeKeyMatchesApi('pk_live_51Vaiinilla', newProductionApiUrl)).not.toThrow();
  });

  it('rechaza secretos sk_ y whsec_', () => {
    expect(isSecretStripeMaterial('sk_test_secret')).toBe(true);
    expect(isSecretStripeMaterial('whsec_secret')).toBe(true);
    expect(() =>
      resolveStripePublishableKey({ received: 'sk_test_secret', environment: 'development' }),
    ).toThrow(/no es pública/i);
  });
});
