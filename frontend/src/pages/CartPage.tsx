import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { ButtonLink, Button } from '../components/ui/Button';
import { EmptyState, Spinner, Alert } from '../components/ui/Feedback';
import { Price, QuantityStepper } from '../components/ui/Bits';
import { naira, plural } from '../utils/format';

export function OrderSummaryRows({ subtotal, discount, delivery, total, deliveryLabel }: { subtotal: number; discount: number; delivery: number | null; total: number; deliveryLabel?: string }) {
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between"><dt className="text-ink-soft">Subtotal</dt><dd className="tabular-nums">{naira(subtotal)}</dd></div>
      {discount > 0 && <div className="flex justify-between text-zobo"><dt>Discount</dt><dd className="tabular-nums">−{naira(discount)}</dd></div>}
      <div className="flex justify-between"><dt className="text-ink-soft">Delivery</dt><dd className="tabular-nums">{delivery === null ? deliveryLabel ?? 'Calculated at checkout' : delivery === 0 ? 'Free' : naira(delivery)}</dd></div>
      <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total</dt><dd className="font-display tabular-nums">{naira(total)}</dd></div>
    </dl>
  );
}

export default function CartPage() {
  const { cart, loading, busy, update, remove, applyCoupon, removeCoupon } = useCart();
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    setCodeError(await applyCoupon(code.trim()));
    setCode('');
  };

  if (loading) return <Spinner />;
  const blocked = cart.items.filter((i) => !i.purchasable);

  return (
    <div className="container-page pt-8">
      <h1 className="text-display-lg">Your bag</h1>
      {cart.items.length === 0 ? (
        <div className="mt-8"><EmptyState animation="empty-bag" title="Your bag is empty" body="Find a bottle or cup you love and it will show up here." action={<ButtonLink to="/shop">Start shopping</ButtonLink>} /></div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
          <div>
            <p className="mb-3 text-sm text-ink-soft">{plural(cart.itemCount, 'item')}</p>
            {blocked.length > 0 && <Alert tone="warning" className="mb-4">Some items need your attention before checkout.</Alert>}
            <ul className="divide-y divide-line border-y border-line">
              {cart.items.map((item) => (
                <li key={item.id} className="flex gap-4 py-5">
                  <Link to={item.productSlug ? `/product/${item.productSlug}` : '/bundles'} className="h-24 w-20 shrink-0 overflow-hidden rounded-xs bg-cream sm:h-28 sm:w-24">
                    {item.imageUrl && <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="font-medium">{item.name}</p>
                        {item.variantLabel && <p className="text-sm text-ink-soft">{item.variantLabel}</p>}
                      </div>
                      <p className="font-semibold tabular-nums">{naira(item.lineTotalKobo)}</p>
                    </div>
                    <div className="mt-1 text-sm"><Price kobo={item.unitPriceKobo} compareAt={item.compareAtKobo} /> <span className="text-ink-mute">each</span></div>
                    {item.issue && <p className="mt-1 text-sm font-medium text-bad">{item.issue}</p>}
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <QuantityStepper value={item.quantity} max={Math.max(item.quantity, Math.min(50, item.available))} disabled={busy} onChange={(n) => update(item.id, n)} />
                      <button onClick={() => remove(item.id)} disabled={busy} className="flex items-center gap-1 text-sm text-ink-soft hover:text-bad" aria-label={`Remove ${item.name}`}>
                        <Trash2 className="h-4 w-4" /> Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <aside className="h-fit rounded-xs bg-cream/60 p-5 lg:sticky lg:top-32">
            <h2 className="font-display text-lg font-semibold">Summary</h2>
            <div className="mt-4">
              {cart.totals.coupon ? (
                <div className={`flex items-start justify-between gap-2 rounded-xs px-3 py-2 text-sm ${cart.totals.coupon.applied ? 'bg-ok-tint text-ok' : 'bg-warn-tint text-warn'}`}>
                  <span><span className="font-semibold">{cart.totals.coupon.code}</span> {cart.totals.coupon.applied ? `— ${cart.totals.coupon.description ?? 'applied'}` : `— ${cart.totals.coupon.message}`}</span>
                  <button onClick={removeCoupon} aria-label="Remove code"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <form onSubmit={submitCode} className="flex gap-2">
                  <label htmlFor="coupon" className="sr-only">Discount code</label>
                  <input id="coupon" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Discount code"
                    className="h-10 min-w-0 flex-1 rounded-xs border border-line bg-white px-3 text-sm uppercase placeholder:normal-case focus:border-ink focus:outline-none" />
                  <Button type="submit" variant="secondary" size="sm" className="h-10" disabled={!code.trim() || busy}>Apply</Button>
                </form>
              )}
              {codeError && <p className="mt-2 text-sm text-bad" role="alert">{codeError}</p>}
            </div>
            <div className="mt-5">
              <OrderSummaryRows subtotal={cart.totals.subtotalKobo} discount={cart.totals.discountKobo} delivery={null} total={cart.totals.subtotalKobo - cart.totals.discountKobo} />
            </div>
            <ButtonLink to="/checkout" size="lg" className={`mt-5 w-full ${blocked.length ? 'pointer-events-none opacity-50' : ''}`} aria-disabled={blocked.length > 0}>Checkout</ButtonLink>
            <p className="mt-3 text-center text-xs text-ink-mute">Secure payment with Paystack. Card, bank transfer or USSD.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
