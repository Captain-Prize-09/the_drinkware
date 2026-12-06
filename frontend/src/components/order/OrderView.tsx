import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { OrderDetail } from '../../types';
import { StatusBadge } from '../ui/Feedback';
import { naira, formatDate, PAYMENT_STATUS_LABEL } from '../../utils/format';
import { OrderSummaryRows } from '../../pages/CartPage';

/** The customer-facing progress line. Cancelled and refunded orders show their history instead. */
const STEPS: { status: string[]; label: string }[] = [
  { status: ['PAID', 'CONFIRMED'], label: 'Paid' },
  { status: ['PROCESSING', 'READY_FOR_DISPATCH'], label: 'Packing' },
  { status: ['SHIPPED', 'OUT_FOR_DELIVERY'], label: 'On the way' },
  { status: ['DELIVERED'], label: 'Delivered' },
];

function Progress({ status }: { status: string }) {
  const current = STEPS.findIndex((s) => s.status.includes(status));
  if (current < 0) return null;
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
      {STEPS.map((s, i) => (
        <li key={s.label} aria-current={i === current ? 'step' : undefined}>
          <div className={`h-1.5 rounded-full ${i <= current ? 'bg-zobo' : 'bg-cream'}`} />
          <p className={`mt-2 text-xs sm:text-sm ${i <= current ? 'font-semibold' : 'text-ink-mute'}`}>{s.label}</p>
        </li>
      ))}
    </ol>
  );
}

export function OrderView({ order, actions }: { order: OrderDetail; actions?: ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-display-lg">Order {order.orderNumber}</h1>
        <StatusBadge status={order.status} label={order.statusLabel} />
      </div>
      <p className="mt-2 text-sm text-ink-soft">Placed {formatDate(order.createdAt, true)} · Payment: {PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus}</p>
      {actions && <div className="mt-5">{actions}</div>}

      <div className="mt-8"><Progress status={order.status} /></div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div>
          <h2 className="font-display text-lg font-semibold">Items</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex gap-4 py-4">
                <span className="h-20 w-16 shrink-0 overflow-hidden rounded-xs bg-cream">{i.imageUrl && <img src={i.imageUrl} alt="" className="h-full w-full object-cover" />}</span>
                <div className="flex-1 text-sm">
                  <p className="font-medium">{i.productName}</p>
                  {i.variantLabel && <p className="text-ink-soft">{i.variantLabel}</p>}
                  <p className="mt-1 text-ink-soft">{i.quantity} × {naira(i.unitPriceKobo)}</p>
                </div>
                <p className="text-sm font-semibold tabular-nums">{naira(i.lineTotalKobo)}</p>
              </li>
            ))}
          </ul>

          <h2 className="mt-10 font-display text-lg font-semibold">History</h2>
          <ol className="mt-3 space-y-3 border-l-2 border-cream pl-4">
            {[...order.history].reverse().map((h, k) => (
              <li key={k} className="text-sm">
                <p className="font-medium">{h.label ?? h.to}</p>
                <p className="text-ink-mute">{formatDate(h.at, true)}</p>
                {h.note && <p className="mt-0.5 text-ink-soft">{h.note}</p>}
              </li>
            ))}
          </ol>
        </div>

        <aside className="space-y-6">
          <div className="rounded-xs bg-cream/60 p-5">
            <OrderSummaryRows subtotal={order.subtotalKobo} discount={order.discountKobo} delivery={order.deliveryFeeKobo} total={order.totalKobo} />
            {order.couponCode && <p className="mt-3 text-xs text-ink-soft">Code used: {order.couponCode}</p>}
          </div>
          <div className="text-sm">
            <h2 className="font-display text-base font-semibold">Delivery</h2>
            <p className="mt-2">{order.fullName} · {order.phone}</p>
            {order.universityName && <p>{order.universityName}{order.campusName ? `, ${order.campusName}` : ''}</p>}
            {order.address.hostel && <p>{order.address.hostel}</p>}
            <p>{order.address.line1}{order.address.line2 ? `, ${order.address.line2}` : ''}</p>
            <p>{order.address.city}, {order.address.state}</p>
            <p className="mt-2 text-ink-soft">{order.deliveryZoneName}{order.estimatedDelivery ? ` · ${order.estimatedDelivery}` : ''}</p>
            {order.delivery?.courier && <p className="mt-2">Courier: {order.delivery.courier}{order.delivery.riderPhone ? ` · ${order.delivery.riderPhone}` : ''}</p>}
            {order.delivery?.trackingNote && <p className="mt-1 text-ink-soft">{order.delivery.trackingNote}</p>}
          </div>
          <p className="text-sm text-ink-soft">Questions about this order? <Link to="/contact" className="link">Contact us</Link> and quote {order.orderNumber}.</p>
        </aside>
      </div>
    </div>
  );
}
