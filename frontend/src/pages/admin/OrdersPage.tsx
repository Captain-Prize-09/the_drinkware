import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { adminApi, type AdminOrder, type AdminOrderRow, type CustomerRow } from '../../services/admin';
import { errorMessage } from '../../services/api';
import type { Paged } from '../../types';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner, StatusBadge } from '../../components/ui/Feedback';
import { Pagination, Table } from '../../components/ui/Table';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, formatDate, naira } from '../../utils/format';

const DELIVERY_STATUSES = ['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED'];
const ACTION_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirm', PROCESSING: 'Start packing', READY_FOR_DISPATCH: 'Ready for dispatch', SHIPPED: 'Mark shipped',
  OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Mark delivered', CANCELLED: 'Cancel order', REFUNDED: 'Record refund',
};
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

export function useQueryState() {
  const [params, setParams] = useSearchParams();
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    if (k !== 'page') p.delete('page');
    setParams(p);
  };
  return { params, set, page: Number(params.get('page') ?? 1) };
}

export function SearchBox({ value, onSearch, placeholder }: { value: string; onSearch: (v: string) => void; placeholder: string }) {
  const [q, setQ] = useState(value);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); }} className="flex gap-2" role="search">
      <label htmlFor="admin-search" className="sr-only">Search</label>
      <input id="admin-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
        className="h-10 w-64 max-w-full rounded-xs border border-line bg-white px-3 text-sm focus:border-ink focus:outline-none" />
      <Button type="submit" variant="secondary" size="sm" className="h-10">Search</Button>
    </form>
  );
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const { params, set } = useQueryState();
  const [data, setData] = useState<Paged<AdminOrderRow> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    const query = Object.fromEntries([...params.entries()].filter(([, v]) => v));
    adminApi.orders({ pageSize: 25, ...query }).then(setData).catch((e) => setError(errorMessage(e)));
  }, [params]);

  return (
    <div>
      <AdminHeader title="Orders" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SearchBox value={params.get('q') ?? ''} onSearch={(v) => set('q', v)} placeholder="Order no., name, email, phone" />
        <Select label="Status" value={params.get('status') ?? ''} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="Payment" value={params.get('paymentStatus') ?? ''} onChange={(e) => set('paymentStatus', e.target.value)}>
          <option value="">Any</option>
          {Object.entries(PAYMENT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="Delivery" value={params.get('deliveryStatus') ?? ''} onChange={(e) => set('deliveryStatus', e.target.value)}>
          <option value="">Any</option>
          {DELIVERY_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select>
        <Input label="From" type="date" value={params.get('from') ?? ''} onChange={(e) => set('from', e.target.value)} />
        <Input label="To" type="date" value={params.get('to') ?? ''} onChange={(e) => set('to', e.target.value)} />
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!data ? <Spinner /> : (
        <>
          <p className="mb-2 text-sm text-ink-soft">{data.meta.total} orders</p>
          <Table rows={data.data} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/admin/orders/${r.id}`)} empty="No orders match these filters."
            columns={[
              { key: 'o', header: 'Order', render: (r) => <span className="font-medium">{r.orderNumber}</span> },
              { key: 'c', header: 'Customer', render: (r) => <span>{r.fullName}<span className="block text-xs text-ink-mute">{r.phone}</span></span> },
              { key: 'w', header: 'Where', render: (r) => <span className="text-ink-soft">{r.universityName ?? r.deliveryZoneName}</span> },
              { key: 's', header: 'Status', render: (r) => <StatusBadge status={r.status} label={ORDER_STATUS_LABEL[r.status] ?? r.status} /> },
              { key: 'p', header: 'Payment', render: (r) => <StatusBadge status={r.paymentStatus} label={PAYMENT_STATUS_LABEL[r.paymentStatus] ?? r.paymentStatus} /> },
              { key: 'd', header: 'Placed', render: (r) => formatDate(r.createdAt, true) },
              { key: 't', header: 'Total', align: 'right', render: (r) => <span className="font-semibold tabular-nums">{naira(r.totalKobo)}</span> },
            ]} />
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={(p) => set('page', String(p))} />
        </>
      )}
    </div>
  );
}

export function OrderDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [form, setForm] = useState({ note: '', restock: true, courier: '', riderPhone: '', trackingNote: '' });
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const load = () => adminApi.order(id).then((o) => {
    setOrder(o);
    setForm((f) => ({ ...f, courier: o.delivery?.courier ?? '', riderPhone: o.delivery?.riderPhone ?? '', trackingNote: o.delivery?.trackingNote ?? '' }));
  }).catch((e) => setError(errorMessage(e)));
  useEffect(() => { void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!next) return;
    setBusy(true);
    setModalError(null);
    try {
      const shipping = ['SHIPPED', 'OUT_FOR_DELIVERY'].includes(next);
      await adminApi.setStatus(id, {
        status: next, note: form.note || undefined,
        restock: ['CANCELLED', 'REFUNDED'].includes(next) ? form.restock : undefined,
        ...(shipping ? { courier: form.courier || undefined, riderPhone: form.riderPhone || undefined, trackingNote: form.trackingNote || undefined } : {}),
      });
      toast(`Order marked ${ORDER_STATUS_LABEL[next]?.toLowerCase() ?? next}.`);
      setNext(null);
      setForm((f) => ({ ...f, note: '' }));
      await load();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const saveDelivery = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.updateDelivery(id, { courier: form.courier || null, riderPhone: form.riderPhone || null, trackingNote: form.trackingNote || null });
      toast('Delivery details saved.');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const reverify = async () => {
    try {
      const { results } = await adminApi.reverify(id);
      toast(results.length ? results.map((r) => `${r.reference}: ${r.outcome.replace(/_/g, ' ')}`).join(' · ') : 'No payment attempts on this order.');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!order) return <Spinner />;
  const manage = can('orders.manage');
  const terminal = ['CANCELLED', 'REFUNDED'];

  return (
    <div>
      <Link to="/admin/orders" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" /> Orders</Link>
      <AdminHeader title={`Order ${order.orderNumber}`} intro={`Placed ${formatDate(order.createdAt, true)}${order.paidAt ? ` · paid ${formatDate(order.paidAt, true)}` : ''}`}
        actions={manage && order.paymentStatus !== 'PAID' && <Button variant="secondary" size="sm" onClick={reverify}>Re-check payment with Paystack</Button>} />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <StatusBadge status={order.status} label={order.statusLabel} />
        <StatusBadge status={order.paymentStatus} label={`Payment: ${PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus}`} />
        {order.delivery && <Badge>Delivery: {label(order.delivery.status)}</Badge>}
      </div>

      {manage && order.allowedTransitions.length > 0 && (
        <div className="mb-8 rounded-sm border border-line bg-white p-4">
          <p className="mb-3 text-sm font-semibold">Move this order to</p>
          <div className="flex flex-wrap gap-2">
            {order.allowedTransitions.filter((s) => s !== 'PAID').map((s) => (
              <Button key={s} size="sm" variant={terminal.includes(s) ? 'danger' : 'secondary'} onClick={() => setNext(s)}>{ACTION_LABEL[s] ?? ORDER_STATUS_LABEL[s] ?? s}</Button>
            ))}
          </div>
          {order.status === 'PENDING_PAYMENT' && <p className="mt-3 text-xs text-ink-mute">Orders become paid only when Paystack confirms the payment. Use “Re-check payment” if a customer says they've paid.</p>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-sm border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">Items</h2>
            <ul className="divide-y divide-line">
              {order.items.map((i) => (
                <li key={i.id} className="flex gap-3 px-4 py-3 text-sm">
                  <span className="h-14 w-12 shrink-0 overflow-hidden rounded-xs bg-cream">{i.imageUrl && <img src={i.imageUrl} alt="" className="h-full w-full object-cover" />}</span>
                  <div className="flex-1">
                    <p className="font-medium">{i.productName}</p>
                    <p className="text-ink-soft">{[i.variantLabel, i.sku].filter(Boolean).join(' · ')}</p>
                    {Array.isArray(i.bundleContents) && (
                      <ul className="mt-1 text-xs text-ink-mute">{(i.bundleContents as { name: string; label?: string; sku?: string; quantity: number }[]).map((b, k) => <li key={k}>{b.quantity} × {b.name}{b.label ? ` (${b.label})` : ''}{b.sku ? ` · ${b.sku}` : ''}</li>)}</ul>
                    )}
                  </div>
                  <p className="text-right tabular-nums">{i.quantity} × {naira(i.unitPriceKobo)}<span className="block font-semibold">{naira(i.lineTotalKobo)}</span></p>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{naira(order.subtotalKobo)}</dd></div>
              {order.discountKobo > 0 && <div className="flex justify-between"><dt>Discount {order.couponCode && `(${order.couponCode})`}</dt><dd>−{naira(order.discountKobo)}</dd></div>}
              <div className="flex justify-between"><dt>Delivery</dt><dd>{naira(order.deliveryFeeKobo)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{naira(order.totalKobo)}</dd></div>
            </dl>
          </section>

          <section className="rounded-sm border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">Payments</h2>
            <Table rows={order.payments} rowKey={(p) => p.reference} empty="No payment attempts yet." columns={[
              { key: 'r', header: 'Reference', render: (p) => <span className="font-mono text-xs">{p.reference}</span> },
              { key: 's', header: 'Status', render: (p) => p.status },
              { key: 'c', header: 'Channel', render: (p) => p.channel ?? '—' },
              { key: 'a', header: 'Amount', align: 'right', render: (p) => naira(p.amountKobo) },
              { key: 'd', header: 'Date', render: (p) => formatDate(p.paidAt ?? p.createdAt, true) },
            ]} />
          </section>

          <section className="rounded-sm border border-line bg-white p-4">
            <h2 className="mb-3 font-semibold">History</h2>
            <ol className="space-y-3 border-l-2 border-cream pl-4 text-sm">
              {[...order.history].reverse().map((h, k) => (
                <li key={k}>
                  <p className="font-medium">{h.from ? `${ORDER_STATUS_LABEL[h.from] ?? h.from} → ` : ''}{ORDER_STATUS_LABEL[h.to] ?? h.to}</p>
                  <p className="text-xs text-ink-mute">{formatDate(h.at, true)}{h.actor ? ` · ${h.actor}` : ' · system'}</p>
                  {h.note && <p className="text-ink-soft">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-sm border border-line bg-white p-4 text-sm">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <p>{order.fullName}</p>
            <p><a href={`mailto:${order.email}`} className="link">{order.email}</a></p>
            <p><a href={`tel:${order.phone}`} className="link">{order.phone}</a></p>
            <p className="mt-1 text-xs text-ink-mute">{order.customer ? 'Registered customer' : 'Guest checkout'}</p>
          </section>
          <section className="rounded-sm border border-line bg-white p-4 text-sm">
            <h2 className="mb-2 font-semibold">Deliver to</h2>
            {order.universityName && <p className="font-medium">{order.universityName}{order.campusName ? `, ${order.campusName}` : ''}</p>}
            {order.address.hostel && <p>{order.address.hostel}</p>}
            <p>{order.address.line1}{order.address.line2 ? `, ${order.address.line2}` : ''}</p>
            <p>{order.address.city}, {order.address.state}</p>
            {order.address.instructions && <p className="mt-2 rounded-xs bg-butter px-2 py-1">{order.address.instructions}</p>}
            <p className="mt-2 text-ink-soft">{order.deliveryZoneName} · {naira(order.deliveryFeeKobo)}</p>
          </section>
          {manage && (
            <form onSubmit={saveDelivery} className="space-y-3 rounded-sm border border-line bg-white p-4">
              <h2 className="font-semibold">Rider / courier</h2>
              <Input label="Courier or rider" value={form.courier} onChange={(e) => setForm({ ...form, courier: e.target.value })} />
              <Input label="Rider phone" value={form.riderPhone} onChange={(e) => setForm({ ...form, riderPhone: e.target.value })} />
              <Textarea label="Tracking note (customer can see this)" value={form.trackingNote} onChange={(e) => setForm({ ...form, trackingNote: e.target.value })} rows={2} />
              <Button type="submit" variant="secondary" size="sm">Save delivery details</Button>
            </form>
          )}
        </aside>
      </div>

      <Modal open={!!next} onClose={() => setNext(null)} title={`Mark as ${next ? ORDER_STATUS_LABEL[next]?.toLowerCase() : ''}`}
        footer={<><Button variant="ghost" onClick={() => setNext(null)}>Cancel</Button><Button form="status-form" type="submit" loading={busy} variant={next && terminal.includes(next) ? 'danger' : 'primary'}>Confirm</Button></>}>
        <form id="status-form" onSubmit={changeStatus} className="space-y-4">
          {modalError && <Alert tone="error">{modalError}</Alert>}
          {next === 'REFUNDED' && <Alert tone="warning">This records the refund in the store. Send the money back from your Paystack dashboard first.</Alert>}
          {next && terminal.includes(next) && order.stockState === 'DEDUCTED' && (
            <Checkbox label="Put the items back into stock" checked={form.restock} onChange={(e) => setForm({ ...form, restock: e.target.checked })} />
          )}
          {next && ['SHIPPED', 'OUT_FOR_DELIVERY'].includes(next) && (
            <>
              <Input label="Courier or rider" value={form.courier} onChange={(e) => setForm({ ...form, courier: e.target.value })} />
              <Input label="Rider phone" value={form.riderPhone} onChange={(e) => setForm({ ...form, riderPhone: e.target.value })} />
            </>
          )}
          <Textarea label="Note" optional value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={2} hint="Saved in the order history. The customer gets an email about the new status." />
        </form>
      </Modal>
    </div>
  );
}

export function CustomersPage() {
  const { params, set, page } = useQueryState();
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<Paged<CustomerRow> | null>(null);
  const [selected, setSelected] = useState<Awaited<ReturnType<typeof adminApi.customer>> | null>(null);
  const load = () => adminApi.customers({ page, pageSize: 25, q: params.get('q') || undefined }).then(setData).catch(() => undefined);
  useEffect(() => { void load(); }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleActive = async () => {
    if (!selected) return;
    const isActive = !selected.isActive;
    if (!isActive && !window.confirm('Deactivate this account? They will be signed out and unable to sign in.')) return;
    await adminApi.updateCustomer(selected.id as string, { isActive });
    toast(isActive ? 'Account reactivated.' : 'Account deactivated.');
    setSelected({ ...selected, isActive });
    void load();
  };

  return (
    <div>
      <AdminHeader title="Customers" />
      <div className="mb-4"><SearchBox value={params.get('q') ?? ''} onSearch={(v) => set('q', v)} placeholder="Name, email or phone" /></div>
      {!data ? <Spinner /> : (
        <>
          <Table rows={data.data} rowKey={(r) => r.id} onRowClick={(r) => adminApi.customer(r.id).then(setSelected)} empty="No customers found."
            columns={[
              { key: 'n', header: 'Name', render: (r) => <span className="font-medium">{r.firstName} {r.lastName}{!r.isActive && <Badge tone="bad" className="ml-2">Inactive</Badge>}</span> },
              { key: 'e', header: 'Email', render: (r) => r.email },
              { key: 'u', header: 'University', render: (r) => r.university ?? '—' },
              { key: 'o', header: 'Paid orders', align: 'right', render: (r) => r.orderCount },
              { key: 's', header: 'Spent', align: 'right', render: (r) => naira(r.totalSpentKobo) },
              { key: 'j', header: 'Joined', render: (r) => formatDate(r.createdAt) },
            ]} />
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={(p) => set('page', String(p))} />
        </>
      )}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `${selected.firstName} ${selected.lastName}` : ''} wide
        footer={selected && can('customers.manage') ? <Button variant={selected.isActive ? 'danger' : 'secondary'} onClick={toggleActive}>{selected.isActive ? 'Deactivate account' : 'Reactivate account'}</Button> : undefined}>
        {selected && (
          <div className="space-y-5 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-ink-mute">Email</dt><dd>{String(selected.email)} {selected.emailVerifiedAt ? '' : '(unverified)'}</dd></div>
              <div><dt className="text-ink-mute">Phone</dt><dd>{String(selected.phone ?? '—')}</dd></div>
              <div><dt className="text-ink-mute">Paid orders</dt><dd>{selected.paidOrderCount}</dd></div>
              <div><dt className="text-ink-mute">Total spent</dt><dd>{naira(selected.totalSpentKobo)}</dd></div>
              <div><dt className="text-ink-mute">Referral code</dt><dd>{String(selected.referralCode ?? '—')}</dd></div>
              <div><dt className="text-ink-mute">Marketing emails</dt><dd>{selected.marketingOptIn ? 'Yes' : 'No'}</dd></div>
            </dl>
            <Table rows={selected.orders} rowKey={(o) => o.id} empty="No orders." onRowClick={(o) => window.open(`/admin/orders/${o.id}`, '_self')} columns={[
              { key: 'o', header: 'Order', render: (o) => o.orderNumber },
              { key: 's', header: 'Status', render: (o) => <StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status] ?? o.status} /> },
              { key: 'd', header: 'Date', render: (o) => formatDate(o.createdAt) },
              { key: 't', header: 'Total', align: 'right', render: (o) => naira(o.totalKobo) },
            ]} />
          </div>
        )}
      </Modal>
    </div>
  );
}
