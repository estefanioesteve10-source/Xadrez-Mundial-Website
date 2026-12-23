import { useEffect, useRef, useState } from 'react';
import { loadStripe, StripeEmbeddedCheckout } from '@stripe/stripe-js';
import { getStripePublishableKey } from '../payment/paymentProvider';

let cachedStripePromise: ReturnType<typeof loadStripe> | null = null;
let cachedKey = '';

function getStripeInstance() {
  const pk = getStripePublishableKey();
  if (!pk) return null;
  if (!cachedStripePromise || cachedKey !== pk) {
    cachedKey = pk;
    cachedStripePromise = loadStripe(pk);
  }
  return cachedStripePromise;
}

export function StripeEmbeddedForm({
  clientSecret,
  onComplete,
}: {
  clientSecret: string;
  onComplete?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let embedded: StripeEmbeddedCheckout | null = null;

    async function mountCheckout() {
      setLoading(true);
      setError('');
      try {
        const stripePromise = getStripeInstance();
        if (!stripePromise) {
          throw new Error(
            'Chave publicável Stripe (VITE_STRIPE_PUBLISHABLE_KEY) não configurada.'
          );
        }
        const stripe = await stripePromise;
        if (!stripe) {
          throw new Error('Não foi possível inicializar a biblioteca Stripe.js.');
        }
        if (!active || !mountRef.current) return;

        const created = await stripe.createEmbeddedCheckoutPage({
          fetchClientSecret: async () => clientSecret,
          onComplete: () => {
            onCompleteRef.current?.();
          },
        });
        embedded = created;
        if (!active || !mountRef.current) {
          created.destroy();
          return;
        }
        created.mount(mountRef.current);
      } catch (e) {
        if (active) {
          setError((e as Error)?.message || 'Erro ao carregar o formulário Stripe.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    mountCheckout();

    return () => {
      active = false;
      try {
        embedded?.destroy();
      } catch {
        // ignore cleanup errors
      }
    };
  }, [clientSecret]);

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--danger-accent)]/50 bg-[var(--danger-accent)]/15 p-3 text-xs text-[var(--danger-accent)]">
        {error}
      </div>
    );
  }

  return (
    <div className="rounded-2xl overflow-hidden bg-white border border-[var(--border-subtle)] min-h-[340px]">
      {loading && (
        <div className="p-8 text-center text-xs font-semibold text-slate-600">
          Carregando formulário seguro de pagamento Stripe...
        </div>
      )}
      <div ref={mountRef} />
    </div>
  );
}
