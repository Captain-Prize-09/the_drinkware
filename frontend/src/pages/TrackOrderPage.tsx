import { useState, type FormEvent } from 'react';
import { checkoutApi } from '../services/store';
import { errorMessage } from '../services/api';
import type { OrderDetail } from '../types';
import { OrderView } from '../components/order/OrderView';
import { Input } from '../components/ui/Form';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Feedback';
import { RetryPayment } from './OrderPage';

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setOrder(await checkoutApi.track({ orderNumber: orderNumber.trim(), email: email.trim() }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (order) return <div className="container-page pt-8"><OrderView order={order} actions={<RetryPayment order={order} />} /></div>;
  return (
    <div className="container-page py-10">
      <form onSubmit={submit} className="mx-auto max-w-md">
        <h1 className="text-display-lg">Track your order</h1>
        <p className="mt-2 text-ink-soft">Your order number starts with DW- and is in your confirmation email.</p>
        {error && <Alert tone="error" className="mt-5">{error}</Alert>}
        <div className="mt-6 space-y-4">
          <Input label="Order number" required value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="DW-7K3P9QX" className="uppercase" />
          <Input label="Email used at checkout" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" className="mt-6 w-full" loading={busy}>Track order</Button>
      </form>
    </div>
  );
}
