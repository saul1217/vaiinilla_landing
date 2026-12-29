/** Lo que Stripe agrega a la URL al volver del 3D Secure; el client secret no debe quedarse a la vista. */
export const STRIPE_RETURN_PARAMS = ['payment_intent', 'payment_intent_client_secret', 'redirect_status'] as const;
