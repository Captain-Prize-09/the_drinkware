import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CircleCheck, Clock, CircleX } from 'lucide-react';
import { checkoutApi } from '../services/store';
import { errorMessage } from '../services/api';
import { useCart } from '../context/CartContext';
import { ButtonLink } from '../components/ui/Button';
import { Spinner } from '../components/ui/Feedback';
import { naira } from '../utils/format';
import { Animation } from '../components/ui/Animation';

type Result = Awaited<ReturnType<typeof checkoutApi.verify>>;

/**
 * Paystack sends the customer back here with ?reference=. This page only ASKS the server to verify;
 * the server confirms with Paystack directly and is the only thing that can mark an order paid.
 */
export default function CheckoutCompletePage() {
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? params.get('trxref') ?? '';
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tries = useRef(0);
  const { reload } = useCart();

  useEffect(() => {
    if (!reference) {
      setError('This link is missing a payment reference.');
      return;
    }
    let timer: number | undefined;
    const check = async () => {
      try {
        const r = await checkoutApi.verify(reference);
        setResult(r);
        // Bank transfers and USSD can take a little while to settle.
        if (r.outcome === 'pending' && tries.current++ < 6) timer = window.setTimeout(check, 5000);
      } catch (e) {
        setError(errorMessage(e));
      }
    };
    void check();
    void reload();
    return () => window.clearTimeout(timer);
  }, [reference]); // eslint-disable-line react-hooks/exhaustive-deps

  const orderLink = result ? `/order/${result.order.orderNumber}` : '/track-order';
  const view = (() => {
    if (error) return { icon: CircleX, tone: 'text-bad', title: 'We couldn’t check this payment', body: error };
    if (!result) return null;
    switch (result.outcome) {
      case 'paid':
      case 'already_paid':
        return { icon: CircleCheck, animation: 'order-paid' as const, tone: 'text-ok', title: 'Payment received. Thank you!', body: `We've emailed your receipt for ${naira(result.order.totalKobo)}. We'll let you know when your order is on its way.` };
      case 'pending':
        return { icon: Clock, animation: 'payment-pending' as const, tone: 'text-warn', title: 'Waiting for your bank', body: 'Your payment is still processing. This page checks again automatically, and we’ll email you as soon as it’s confirmed.' };
      case 'paid_after_expiry':
        return { icon: Clock, tone: 'text-warn', title: 'Payment received after your hold expired', body: 'Some items were no longer reserved. Our team will confirm your order or refund you in full within one working day.' };
      case 'mismatch':
        return { icon: CircleX, tone: 'text-bad', title: 'We need to check this payment', body: 'The amount paid didn’t match the order. Your order is on hold and our team will contact you.' };
      default:
        return { icon: CircleX, tone: 'text-bad', title: 'Payment didn’t go through', body: 'No money was taken for this order. You can try again from your order page.' };
    }
  })();

  return (
    <div className="container-page flex min-h-[50vh] items-center justify-center py-16">
      {!view ? (
        <Spinner label="Confirming your payment" />
      ) : (
        <div className="max-w-lg text-center">
          {'animation' in view && view.animation
            ? <Animation name={view.animation} loop={view.animation === 'payment-pending'} className="h-32 w-32" />
            : <view.icon className={`mx-auto h-12 w-12 ${view.tone}`} aria-hidden />}
          <h1 className="text-display-lg mt-5">{view.title}</h1>
          {result && <p className="mt-2 font-semibold">Order {result.order.orderNumber}</p>}
          <p className="mt-3 text-ink-soft">{view.body}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink to={orderLink}>View order</ButtonLink>
            <ButtonLink to="/shop" variant="secondary">Keep shopping</ButtonLink>
          </div>
          <p className="mt-6 text-sm text-ink-mute">Payment reference: {reference || '—'}. <Link to="/contact" className="link">Need help?</Link></p>
        </div>
      )}
    </div>
  );
}
