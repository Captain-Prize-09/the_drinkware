import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { adminApi, type Dashboard } from '../../services/admin';
import { errorMessage } from '../../services/api';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Spinner, StatusBadge } from '../../components/ui/Feedback';
import { Table } from '../../components/ui/Table';
import { useAuth } from '../../context/AuthContext';
import { ORDER_STATUS_LABEL, formatDate, naira } from '../../utils/format';

/** 30-day revenue bars. One series in the brand accent; hover or focus a bar for the exact figures. */
export function RevenueBars({ days }: { days: { day: string; revenueKobo: number; orders: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Fill missing days so gaps read as zero, not as compressed time.
  const map = new Map(days.map((d) => [d.day.slice(0, 10), d]));
  const series = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, revenueKobo: map.get(date)?.revenueKobo ?? 0, orders: map.get(date)?.orders ?? 0 };
  });
  const max = Math.max(1, ...series.map((s) => s.revenueKobo));
  const W = 600, H = 160, gap = 2, bw = W / series.length - gap;
  const active = hover !== null ? series[hover] : null;
  return (
    <figure>
      <div className="flex items-baseline justify-between">
        <figcaption className="text-sm font-semibold">Revenue, last 30 days</figcaption>
        <p className="text-sm text-ink-soft tabular-nums" aria-live="polite">
          {active ? `${formatDate(active.date)}: ${naira(active.revenueKobo)} · ${active.orders} orders` : `Peak day ${naira(max)}`}
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-3 w-full" role="img" aria-label="Daily revenue bar chart">
        <line x1="0" x2={W} y1={H} y2={H} stroke="#D9D0C1" strokeWidth="1" />
        {series.map((s, i) => {
          const h = s.revenueKobo ? Math.max(4, (s.revenueKobo / max) * (H - 8)) : 0;
          const x = i * (bw + gap);
          return (
            <g key={s.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
              <rect x={x} y={0} width={bw + gap} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} v${-(h - 4)} a4,4 0 0 1 4,-4 h${bw - 8} a4,4 0 0 1 4,4 v${h - 4} z`} fill={hover === i ? '#7E1146' : '#A3195B'} />}
            </g>
          );
        })}
        <text x="0" y={H + 14} fontSize="11" fill="#6F6860">{formatDate(series[0].date)}</text>
        <text x={W} y={H + 14} fontSize="11" fill="#6F6860" textAnchor="end">Today</text>
      </svg>
      <table className="sr-only">
        <caption>Daily revenue</caption>
        <thead><tr><th>Date</th><th>Revenue</th><th>Orders</th></tr></thead>
        <tbody>{series.map((s) => <tr key={s.date}><td>{s.date}</td><td>{naira(s.revenueKobo)}</td><td>{s.orders}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

function Stat({ label, value, sub, to }: { label: string; value: string; sub?: string; to?: string }) {
  const body = (
    <>
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-mute">{sub}</p>}
    </>
  );
  return to ? <Link to={to} className="block rounded-sm border border-line bg-white p-4 hover:border-ink/40">{body}</Link> : <div className="rounded-sm border border-line bg-white p-4">{body}</div>;
}

export default function DashboardPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.dashboard().then(setData).catch((e) => setError(errorMessage(e)));
  }, []);
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;
  const t = data.totals;
  return (
    <div>
      <AdminHeader title="Overview" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {t.revenueKobo !== null && <Stat label="Revenue (all time)" value={naira(t.revenueKobo)} sub={`${naira(t.revenue30dKobo)} in the last 30 days`} />}
        <Stat label="Paid orders" value={String(t.sales)} sub={`${t.sales30d} in the last 30 days`} />
        <Stat label="To fulfil" value={String(t.pendingOrders)} sub="Paid, not yet dispatched" to={can('orders.view') ? '/admin/orders?status=PAID' : undefined} />
        <Stat label="Delivered" value={String(t.completedOrders)} />
        <Stat label="All orders" value={String(t.orders)} sub="Including unpaid and cancelled" />
        <Stat label="Customers" value={String(t.customers)} />
      </div>

      {data.daily.length > 0 && <div className="mt-6 rounded-sm border border-line bg-white p-5"><RevenueBars days={data.daily} /></div>}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section>
          <h2 className="mb-3 font-semibold">Low stock</h2>
          <Table rows={data.lowStock} rowKey={(r) => r.variantId} empty="Nothing is running low."
            onRowClick={can('products.manage') ? (r) => r.productId && navigate(`/admin/products/${r.productId}`) : undefined}
            columns={[
              { key: 'p', header: 'Product', render: (r) => <span><span className="font-medium">{r.productName}</span>{r.label && <span className="block text-xs text-ink-mute">{r.label}</span>}</span> },
              { key: 'sku', header: 'SKU', render: (r) => r.sku },
              { key: 'a', header: 'Available', align: 'right', render: (r) => <span className={r.available <= 0 ? 'font-semibold text-bad' : 'font-semibold text-warn'}>{r.available}</span> },
            ]} />
        </section>
        <section>
          <h2 className="mb-3 font-semibold">Best sellers</h2>
          <Table rows={data.bestSellers} rowKey={(r) => r.productId} empty="No sales yet."
            columns={[
              { key: 'n', header: 'Product', render: (r) => r.name },
              { key: 'u', header: 'Units', align: 'right', render: (r) => r.units },
              ...(t.revenueKobo !== null ? [{ key: 'r', header: 'Revenue', align: 'right' as const, render: (r: Dashboard['bestSellers'][number]) => naira(r.revenueKobo) }] : []),
            ]} />
        </section>
      </div>

      {can('orders.view') && (
        <section className="mt-6">
          <div className="mb-3 flex items-baseline justify-between"><h2 className="font-semibold">Recent orders</h2><Link to="/admin/orders" className="link text-sm">All orders</Link></div>
          <Table rows={data.recentOrders} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/admin/orders/${r.id}`)}
            columns={[
              { key: 'o', header: 'Order', render: (r) => <span className="font-medium">{r.orderNumber}</span> },
              { key: 'c', header: 'Customer', render: (r) => r.fullName },
              { key: 's', header: 'Status', render: (r) => <StatusBadge status={r.status} label={ORDER_STATUS_LABEL[r.status] ?? r.status} /> },
              { key: 'd', header: 'Placed', render: (r) => formatDate(r.createdAt, true) },
              { key: 't', header: 'Total', align: 'right', render: (r) => naira(r.totalKobo) },
            ]} />
        </section>
      )}
    </div>
  );
}
