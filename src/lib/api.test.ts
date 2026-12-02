import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, onUnauthorizedSession } from './api';
import { canAcceptOrders, toCreateOrderInput } from './cart';

const baseUrl = api.apiUrl;
const server = setupServer();

const establishment = {
  id: '8246ff44-aad0-4e49-9268-b71c997893fe',
  nombre: 'Cafetería Centro',
  slug: 'cafeteria-centro',
  identificador_cliente_etiqueta: 'Matrícula',
  identificador_cliente_obligatorio: true,
};

const order = {
  id: '3d196e4d-9082-4b5d-aa7a-65f0e21ac654',
  folio: 42,
  fecha_operativa: '2026-08-11',
  estado: 'por_cobrar' as const,
  metodo_pago: 'efectivo' as const,
  destino: 'para_llevar' as const,
  espacio: null,
  subtotal: '26.00',
  ahorro_combinado: '0.00',
  cashback_otorgado: '0.00',
  total: '26.00',
  version: 1,
  creado_en: '2026-08-11T12:00:00Z',
  actualizado_en: '2026-08-11T12:00:00Z',
  notas_cocina: null,
  usuario: { nombre: 'Ana Pérez', matricula: 'A01234' },
  items: [],
};

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('buyer API client', () => {
  it('lista establecimientos y catálogo públicos', async () => {
    server.use(
      http.get(`${baseUrl}/publico/establecimientos`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('query')).toBe('centro');
        return HttpResponse.json({ data: [establishment], meta: { cursor: null }, error: null });
      }),
      http.get(`${baseUrl}/publico/establecimientos/cafeteria-centro/catalogo`, () =>
        HttpResponse.json({
          data: { categorias: [{ id: 10, nombre: 'Bebidas', orden: 1 }], productos: [] },
          meta: {},
          error: null,
        }),
      ),
    );
    await expect(api.listEstablishments('centro')).resolves.toMatchObject({
      establishments: [{ slug: 'cafeteria-centro' }],
    });
    await expect(api.getGuestCatalog('cafeteria-centro')).resolves.toMatchObject({
      categorias: [{ nombre: 'Bebidas' }],
    });
  });

  it('abre contexto-cliente, crea pedido con Idempotency-Key y consulta wallet', async () => {
    server.use(
      http.post(`${baseUrl}/sesiones/contexto-cliente`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer firebase-token');
        expect(request.headers.get('Idempotency-Key')).toBeTruthy();
        await expect(request.json()).resolves.toEqual({
          establecimiento_slug: 'cafeteria-centro',
          identificador_cliente: 'A01234',
        });
        return HttpResponse.json({
          data: {
            access_token: 'jwt-client',
            token_type: 'Bearer',
            expires_in: 3600,
            contexto: {
              usuario_id: 'u1',
              membresia_id: 'm1',
              establecimiento_id: establishment.id,
              rol: 'cliente',
              modo_restringido: null,
            },
          },
          meta: {},
          error: null,
        });
      }),
      http.post(`${baseUrl}/pedidos`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer jwt-client');
        expect(request.headers.get('Idempotency-Key')).toBe('550e8400-e29b-41d4-a716-446655440000');
        await expect(request.json()).resolves.toMatchObject({
          metodo_pago: 'saldo',
          destino: 'para_llevar',
          espacio_id: null,
          pago_diferido: false,
        });
        return HttpResponse.json({ data: { ...order, metodo_pago: 'saldo' }, meta: {}, error: null }, { status: 201 });
      }),
      http.get(`${baseUrl}/wallets/me`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer jwt-client');
        return HttpResponse.json({
          data: {
            cliente: { usuario_id: 'u1', nombre: 'Ana Pérez', identificador_cliente: 'A01234' },
            wallet: {
              id: 'w1',
              usuario_id: 'u1',
              establecimiento_id: establishment.id,
              saldo: '125.00',
              actualizado_en: '2026-08-12T12:00:00Z',
            },
            movimientos: [],
          },
          meta: {},
          error: null,
        });
      }),
    );

    const context = await api.createClientContext('firebase-token', 'cafeteria-centro', 'A01234');
    expect(context.access_token).toBe('jwt-client');
    const created = await api.createOrder(
      'jwt-client',
      toCreateOrderInput(
        [{ productId: 101, quantity: 1, optionIds: [], productName: 'Agua', unitPreview: '26.00', imageUrl: null }],
        'saldo',
        '',
      ),
      '550e8400-e29b-41d4-a716-446655440000',
    );
    expect(created.metodo_pago).toBe('saldo');
    await expect(api.getMyWallet('jwt-client')).resolves.toMatchObject({
      wallet: { saldo: '125.00' },
    });
  });

  it('permite checkout cuando el establecimiento recibe pedidos aunque Caja esté fuera de línea', () => {
    expect(canAcceptOrders({ recibiendo_pedidos: true })).toBe(true);
    expect(canAcceptOrders({ recibiendo_pedidos: false })).toBe(false);
  });

  it('envía pago_diferido false en para llevar y el POST responde 201 (sin 422)', async () => {
    server.use(
      http.post(`${baseUrl}/pedidos`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        expect(body.destino).toBe('para_llevar');
        expect(body.pago_diferido).toBe(false);
        return HttpResponse.json({ data: order, meta: {}, error: null }, { status: 201 });
      }),
    );
    const payload = toCreateOrderInput(
      [{ productId: 101, quantity: 1, optionIds: [], productName: 'Agua', unitPreview: '26.00', imageUrl: null }],
      'efectivo',
      '',
      'para_llevar',
      null,
      false,
    );
    await expect(api.createOrder('jwt-client', payload, 'idem-false-tab')).resolves.toMatchObject({ id: order.id });
  });

  it('crea un pedido Stripe sin montos y no abre un segundo PaymentIntent', async () => {
    const stripeOrder = {
      ...order,
      metodo_pago: 'stripe' as const,
      total: '123.60',
      pago: {
        payment_attempt_id: 'attempt-1',
        payment_intent_id: 'pi_test_001',
        stripe_account_id: 'acct_test_001',
        payment_status: 'pendiente_pago',
        client_secret: 'pi_test_001_secret_test',
        publishable_key: 'pk_test_51Vaiinilla',
      },
    };
    let pedidoPosts = 0;
    let stripeRetryPosts = 0;
    server.use(
      http.post(`${baseUrl}/pedidos`, async ({ request }) => {
        pedidoPosts += 1;
        expect(request.headers.get('Idempotency-Key')).toBe('create-key-1');
        const body = (await request.json()) as Record<string, unknown>;
        expect(body).toEqual({
          metodo_pago: 'stripe',
          destino: 'para_llevar',
          espacio_id: null,
          notas_cocina: null,
          items: [{ producto_id: 101, cantidad: 1, opcion_ids: [] }],
        });
        expect(JSON.stringify(body)).not.toContain('"total"');
        expect(JSON.stringify(body)).not.toContain('application_fee');
        return HttpResponse.json({ data: stripeOrder, meta: {}, error: null }, { status: 201 });
      }),
      http.post(`${baseUrl}/pedidos/3d196e4d-9082-4b5d-aa7a-65f0e21ac654/pago/stripe`, async ({ request }) => {
        stripeRetryPosts += 1;
        expect(request.headers.get('Idempotency-Key')).toBe('retry-key-1');
        expect(request.headers.get('Content-Type')).toBeNull();
        expect(await request.text()).toBe('');
        return HttpResponse.json({
          data: { pago: stripeOrder.pago },
          meta: {},
          error: null,
        });
      }),
      http.get(`${baseUrl}/pedidos/3d196e4d-9082-4b5d-aa7a-65f0e21ac654`, ({ request }) => {
        expect(request.cache).toBe('no-store');
        return HttpResponse.json({
          data: {
            ...stripeOrder,
            pago: {
              payment_attempt_id: 'attempt-1',
              payment_intent_id: 'pi_test_001',
              stripe_account_id: 'acct_test_001',
              payment_status: 'pendiente_pago',
            },
          },
          meta: {},
          error: null,
        });
      }),
    );

    const created = await api.createOrder(
      'jwt-client',
      {
        metodo_pago: 'stripe',
        destino: 'para_llevar',
        espacio_id: null,
        notas_cocina: null,
        items: [{ producto_id: 101, cantidad: 1, opcion_ids: [] }],
      },
      'create-key-1',
    );
    expect(created.total).toBe('123.60');
    expect(created.pago?.client_secret).toBe('pi_test_001_secret_test');
    expect(pedidoPosts).toBe(1);
    expect(stripeRetryPosts).toBe(0);

    const fetched = await api.getOrder('jwt-client', created.id);
    expect(fetched.pago?.payment_status).toBe('pendiente_pago');
    expect(fetched.pago?.client_secret).toBeUndefined();

    const retried = await api.retryStripePayment('jwt-client', created.id, 'retry-key-1');
    expect(retried.payment_intent_id).toBe('pi_test_001');
    expect(stripeRetryPosts).toBe(1);
    expect(pedidoPosts).toBe(1);
  });

  it('resuelve mesa con el token en el body, no en la URL', async () => {
    server.use(
      http.post(`${baseUrl}/publico/espacios/resolver`, async ({ request }) => {
        const url = new URL(request.url);
        expect(url.search).toBe('');
        const body = (await request.json()) as { token: string };
        expect(body.token).toBe('opaque-space-token');
        return HttpResponse.json({
          data: {
            espacio: { id: 12, nombre: 'Mesa 4' },
            establecimiento: { slug: 'cafeteria-centro', nombre: 'Cafetería Centro' },
          },
          meta: {},
          error: null,
        });
      }),
    );
    await expect(api.resolveSpace('opaque-space-token', 'cafeteria-centro')).resolves.toMatchObject({
      espacio_id: 12,
      espacio_nombre: 'Mesa 4',
      establecimiento_slug: 'cafeteria-centro',
    });
  });

  it('pide el correo de verificación con el ID token de Firebase', async () => {
    server.use(
      http.post(`${baseUrl}/publico/correos/verificacion`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer firebase-token');
        await expect(request.json()).resolves.toEqual({
          continue_url: `${window.location.origin}/cuenta`,
          idioma: 'es',
        });
        return HttpResponse.json({ data: { aceptado: true }, meta: {}, error: null }, { status: 202 });
      }),
    );
    await expect(api.sendVerificationEmail('firebase-token')).resolves.toEqual({ aceptado: true });
  });

  it('reintenta sin la URL de retorno si el backend rechaza el campo', async () => {
    const bodies: string[] = [];
    server.use(
      http.post(`${baseUrl}/publico/correos/verificacion`, async ({ request }) => {
        const text = await request.text();
        bodies.push(text);
        if (text) {
          return HttpResponse.json(
            { data: null, meta: {}, error: { code: 'VALIDATION_ERROR', message: 'x' } },
            { status: 422 },
          );
        }
        return HttpResponse.json({ data: { aceptado: true }, meta: {}, error: null }, { status: 202 });
      }),
    );
    await expect(api.sendVerificationEmail('firebase-token')).resolves.toEqual({ aceptado: true });
    expect(bodies).toHaveLength(3);
    expect(JSON.parse(bodies[1] ?? '')).toEqual({ continue_url: `${window.location.origin}/cuenta` });
    expect(bodies[2]).toBe('');
  });

  it('pide la recuperación con la URL de retorno de esta web para que el enlace no vaya al panel (QA-043)', async () => {
    server.use(
      http.post(`${baseUrl}/publico/correos/recuperacion`, async ({ request }) => {
        await expect(request.json()).resolves.toEqual({
          email: 'persona@example.test',
          continue_url: `${window.location.origin}/cuenta`,
        });
        return HttpResponse.json({ data: { aceptado: true }, meta: {}, error: null }, { status: 202 });
      }),
    );
    await expect(api.sendPasswordRecoveryEmail(' Persona@Example.test ')).resolves.toBeUndefined();
  });

  it('elimina la cuenta con Idempotency-Key UUID y la confirmación que exige el backend', async () => {
    server.use(
      http.delete(`${baseUrl}/identidad/cuenta`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer fresh-token');
        expect(request.headers.get('Idempotency-Key')).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        );
        await expect(request.json()).resolves.toEqual({ confirmacion: 'ELIMINAR' });
        return HttpResponse.json({ data: { estado: 'eliminada' }, meta: {}, error: null });
      }),
    );
    await expect(api.deleteIdentity('fresh-token')).resolves.toBeUndefined();
  });
  it('recarga con tarjeta: POST con monto e Idempotency-Key y GET del estado', async () => {
    server.use(
      http.post(`${baseUrl}/wallets/me/recargas-stripe`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer jwt-client');
        expect(request.headers.get('Idempotency-Key')).toBe('key-1');
        expect(await request.json()).toEqual({ monto: '200.00' });
        return HttpResponse.json(
          {
            data: {
              recarga: { id: 'r1', usuario_id: 'u1', monto: '200.00', total_cobrado_cents: 21050, estado: 'pendiente_pago', creado_en: 'x' },
              pago: { payment_intent_id: 'pi_1', stripe_account_id: 'acct_1', payment_status: 'pendiente_pago', currency: 'mxn', amount_cents: 21050, application_fee_cents: 600, client_secret: 'pi_1_secret', publishable_key: 'pk_test_1' },
            },
            meta: {},
            error: null,
          },
          { status: 201 },
        );
      }),
      http.get(`${baseUrl}/wallets/me/recargas-stripe/r1`, () =>
        HttpResponse.json({
          data: { recarga: { id: 'r1', usuario_id: 'u1', monto: '200.00', total_cobrado_cents: 21050, estado: 'acreditada', creado_en: 'x' } },
          meta: {},
          error: null,
        }),
      ),
    );
    await expect(api.startCardReload('jwt-client', '200.00', 'key-1')).resolves.toMatchObject({
      recarga: { id: 'r1', total_cobrado_cents: 21050 },
      pago: { client_secret: 'pi_1_secret' },
    });
    await expect(api.getCardReload('jwt-client', 'r1')).resolves.toMatchObject({ estado: 'acreditada' });
  });

  it('recarga fuera de rango devuelve el mensaje del backend', async () => {
    server.use(
      http.post(`${baseUrl}/wallets/me/recargas-stripe`, () =>
        HttpResponse.json(
          { data: null, error: { code: 'WALLET_RECHARGE_OUT_OF_RANGE', message: 'La recarga debe ser de $50.00 a $2000.00.' } },
          { status: 422 },
        ),
      ),
    );
    await expect(api.startCardReload('jwt-client', '10.00', 'key-2')).rejects.toMatchObject({
      status: 422,
      code: 'WALLET_RECHARGE_OUT_OF_RANGE',
    });
  });
});

describe('modo papás', () => {
  const unauthorized = { data: null, meta: {}, error: { code: 'UNAUTHENTICATED', message: 'Token vencido.' } };

  it('lista a los hijos con el token del tutor y pide el contexto del hijo con Idempotency-Key', async () => {
    server.use(
      http.get(`${baseUrl}/tutelas`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer tutor');
        return HttpResponse.json({
          data: [{ usuario_id: 'u1', nombre: 'Tilin', estado: 'aprobada', saldo: '80.00', controles: null }],
          meta: {},
          error: null,
        });
      }),
      http.post(`${baseUrl}/tutelas/u1/contexto`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer tutor');
        expect(request.headers.get('Idempotency-Key')).toBeTruthy();
        return HttpResponse.json({ data: { access_token: 'hijo', expires_in: 900 }, meta: {}, error: null });
      }),
    );
    await expect(api.listDependents('tutor')).resolves.toMatchObject([{ userId: 'u1', balance: '80.00' }]);
    await expect(api.issueDependentContext('tutor', 'u1')).resolves.toMatchObject({ access_token: 'hijo' });
  });

  it('lee la cartera y los pedidos del hijo con su token', async () => {
    server.use(
      http.get(`${baseUrl}/wallets/me`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer hijo');
        return HttpResponse.json({
          data: { cliente: { usuario_id: 'u1' }, wallet: { saldo: '80.00' }, movimientos: [] },
          meta: {},
          error: null,
        });
      }),
      http.get(`${baseUrl}/pedidos`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe('Bearer hijo');
        return HttpResponse.json({ data: [order], meta: {}, error: null });
      }),
    );
    await expect(api.getDependentWallet('hijo')).resolves.toMatchObject({ wallet: { saldo: '80.00' } });
    await expect(api.listDependentOrders('hijo')).resolves.toMatchObject([{ folio: 42 }]);
  });

  it('trae todas las páginas de pedidos y deja primero el más nuevo', async () => {
    const viejo = { ...order, id: 'a', folio: 1, creado_en: '2026-08-01T12:00:00Z' };
    const nuevo = { ...order, id: 'b', folio: 2, creado_en: '2026-08-12T12:00:00Z' };
    const pedidas: Array<string | null> = [];
    server.use(
      http.get(`${baseUrl}/pedidos`, ({ request }) => {
        const url = new URL(request.url);
        pedidas.push(url.searchParams.get('cursor'));
        expect(url.searchParams.get('limit')).toBe('100');
        return url.searchParams.get('cursor') === 'pagina-2'
          ? HttpResponse.json({ data: [nuevo], meta: { cursor: null }, error: null })
          : HttpResponse.json({ data: [viejo], meta: { cursor: 'pagina-2' }, error: null });
      }),
    );
    await expect(api.listOrders('jwt')).resolves.toMatchObject({ orders: [{ folio: 2 }, { folio: 1 }] });
    expect(pedidas).toEqual([null, 'pagina-2']);
    pedidas.length = 0;
    await expect(api.listDependentOrders('hijo')).resolves.toMatchObject([{ folio: 2 }, { folio: 1 }]);
    expect(pedidas).toEqual([null, 'pagina-2']);
  });

  it('un pedido que cambió entre páginas sale una vez, con su versión más reciente', async () => {
    const antes = { ...order, id: 'a', estado: 'por_cobrar' as const, actualizado_en: '2026-08-11T12:00:00Z' };
    const despues = { ...antes, estado: 'preparando' as const, actualizado_en: '2026-08-11T12:05:00Z' };
    const pedidas: Array<string | null> = [];
    server.use(
      http.get(`${baseUrl}/pedidos`, ({ request }) => {
        const url = new URL(request.url);
        pedidas.push(url.searchParams.get('cursor'));
        return url.searchParams.get('cursor') === 'pagina-2'
          ? HttpResponse.json({ data: [despues], meta: { cursor: null }, error: null })
          : HttpResponse.json({ data: [antes], meta: { cursor: 'pagina-2' }, error: null });
      }),
    );
    const { orders } = await api.listOrders('jwt');
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ id: 'a', estado: 'preparando' });
    expect(pedidas).toEqual([null, 'pagina-2']);
  });

  it('un 401 con el token del hijo no cierra la sesión del tutor; con el del tutor sí', async () => {
    const listener = vi.fn();
    const stop = onUnauthorizedSession(listener);
    server.use(
      http.get(`${baseUrl}/wallets/me`, () => HttpResponse.json(unauthorized, { status: 401 })),
      http.get(`${baseUrl}/tutelas`, () => HttpResponse.json(unauthorized, { status: 401 })),
    );
    await expect(api.getDependentWallet('hijo')).rejects.toMatchObject({ status: 401 });
    expect(listener).not.toHaveBeenCalled();
    await expect(api.listDependents('tutor')).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('acepta el aviso vigente y devuelve la lista actualizada', async () => {
    server.use(
      http.post(`${baseUrl}/tutelas/consentimiento`, async ({ request }) => {
        expect(request.headers.get('Idempotency-Key')).toBe('llave-1');
        await expect(request.json()).resolves.toEqual({ consentimiento_version: '2026-10-21' });
        return HttpResponse.json({
          data: [{ usuario_id: 'u1', nombre: 'Tilin', estado: 'aprobada', requiere_consentimiento: false }],
          meta: {},
          error: null,
        });
      }),
    );
    await expect(api.acceptGuardianPrivacyNotice('tutor', '2026-10-21', 'llave-1')).resolves.toMatchObject([
      { userId: 'u1', needsConsent: false },
    ]);
  });
});

describe('consentimiento legal de la cuenta', () => {
  const acceso = {
    membresia_id: '9c3334d4-1ed6-4cc2-a4a8-785a6afd03f3',
    establecimiento: { id: establishment.id, nombre: 'Cafetería Centro', slug: 'cafeteria-centro' },
    rol: 'cliente',
    identificador_cliente: null,
    estado_establecimiento: 'activo',
    cierre_operativo_disponible: false,
  };

  it('dice que hay que aceptar otra vez cuando la cuenta solo tiene la versión anterior', async () => {
    server.use(
      http.get(`${baseUrl}/sesiones/accesos`, () =>
        HttpResponse.json({
          data: [acceso],
          meta: {
            page: null,
            total_pages: null,
            total_items: null,
            cursor: null,
            reconsentimiento: {
              requerido: true,
              terminos_version: '2026-10',
              privacidad_version: '2026-10',
            },
          },
          error: null,
        }),
      ),
    );

    await expect(api.accessStatus('firebase-token')).resolves.toEqual({
      accesses: [acceso],
      reconsentimiento: {
        requerido: true,
        terminos_version: '2026-10',
        privacidad_version: '2026-10',
      },
    });
  });

  it('no pide nada cuando la cuenta ya aceptó la versión vigente', async () => {
    server.use(
      http.get(`${baseUrl}/sesiones/accesos`, () =>
        HttpResponse.json({
          data: [acceso],
          meta: {
            page: null,
            total_pages: null,
            total_items: null,
            cursor: null,
            reconsentimiento: {
              requerido: false,
              terminos_version: '2026-10',
              privacidad_version: '2026-10',
            },
          },
          error: null,
        }),
      ),
    );

    const { reconsentimiento } = await api.accessStatus('firebase-token');
    expect(reconsentimiento.requerido).toBe(false);
  });
});
