import { useEffect, useState, type FormEvent } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { accountApi, checkoutApi } from '../services/store';
import { errorMessage } from '../services/api';
import type { OrderDetail } from '../types';
import { OrderView } from '../components/order/OrderView';
import { Alert, Spinner } from '../components/ui/Feedback';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Form';
import { formatDate } from '../utils/format';
import { GUEST_ORDERS_KEY } from './CheckoutPage';

export const guestTokenFor = (orderNumber: string): string | undefined => {
  try {
    return JSON.parse(localStorage.getItem(GUEST_ORDERS_KEY) ?? '{}')[orderNumber];
  } catch {
    return undefined;
  }
};

/** Pay again for an unpaid order: opens a fresh Paystack session for the same order and amount. */
export function RetryPayment({ order }: { order: OrderDetail }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (order.status !== 'PENDING_PAYMENT') return null;
  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const { authorizationUrl } = await checkoutApi.retryPayment(order.orderNumber, guestTokenFor(order.orderNumber));
      window.location.assign(authorizationUrl);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xs bg-butter px-4 py-4 text-sm">
      <p className="font-semibold">This order hasn't been paid yet.</p>
      {order.expiresAt && <p className="mt-1">Your items are held until {formatDate(order.expiresAt, true)}. After that the order is cancelled.</p>}
      {error && <p className="mt-2 text-bad">{error}</p>}
      <Button className="mt-3" onClick={pay} loading={busy}>Pay now</Button>
    </div>
  );
}

/** Public order page: the link in every order email. Works for account holders, and for guests with the checkout token or order email. */
export default function OrderPage() {
  const { orderNumber = '' } = useParams();
  const [params] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [needsEmail, setNeedsEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    const token = guestTokenFor(orderNumber);
    const load = async () => {
      try {
        if (user) {
          try {
            setOrder(await accountApi.order(orderNumber));
            return;
          } catch { /* fall through to guest lookup: the order may have been placed signed-out */ }
        }
        if (token) setOrder(await checkoutApi.track({ orderNumber, token }));
        else setNeedsEmail(true);
      } catch {
        setNeedsEmail(true);
      }
    };
    void load();
  }, [orderNumber, user, authLoading]);

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setOrder(await checkoutApi.track({ orderNumber, email }));
      setNeedsEmail(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const failed = params.get('payment') === 'failed';
  return (
    <div className="container-page pt-8">
      {failed && <Alert tone="warning" title="We couldn't start your payment" className="mb-6">{params.get('message') || 'Please try again in a moment.'}</Alert>}
      {order ? (
        <OrderView order={order} actions={<RetryPayment order={order} />} />
      ) : needsEmail ? (
        <form onSubmit={lookup} className="mx-auto max-w-md py-10">
          <h1 className="text-display-md">Find order {orderNumber}</h1>
          <p className="mt-2 text-sm text-ink-soft">Enter the email address you used at checkout.</p>
          {error && <Alert tone="error" className="mt-4">{error}</Alert>}
          <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-5" />
          <Button type="submit" className="mt-4 w-full">View order</Button>
        </form>
      ) : (
        <Spinner />
      )}
    </div>
  );
}
