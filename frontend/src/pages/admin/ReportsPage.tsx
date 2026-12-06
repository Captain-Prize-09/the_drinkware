import { useEffect, useState } from 'react';
import { adminApi } from '../../services/admin';
import { errorMessage } from '../../services/api';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Spinner } from '../../components/ui/Feedback';
import { Table } from '../../components/ui/Table';
import { Input, Select } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { ORDER_STATUS_LABEL, formatDate, naira } from '../../utils/format';

const TYPES = [
  { value: 'sales', label: 'Sales', perm: 'reports.sales' },
  { value: 'orders', label: 'Orders', perm: 'reports.sales' },
  { value: 'products', label: 'Products', perm: 'reports.sales' },
  { value: 'inventory', label: 'Inventory', perm: 'reports.inventory' },
  { value: 'customers', label: 'Customers', perm: 'reports.customers' },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    // Neutralise spreadsheet formulas and quote everything.
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
}
function download(name: string, rows: Record<string, unknown>[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { can } = useAuth();
  const types = TYPES.filter((t) => can(t.perm));
  const [type, setType] = useState(types[0]?.value ?? 'inventory');
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [groupBy, setGroupBy] = useState('day');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    adminApi.report<any>(type, { from, to: `${to}T23:59:59`, groupBy }).then(setData).catch((e) => setError(errorMessage(e)));
  }, [type, from, to, groupBy]);

  const exportRows: Record<string, unknown>[] = data ? data.rows ?? data.top ?? data.byStatus ?? [] : [];
  return (
    <div>
      <AdminHeader title="Reports" actions={exportRows.length > 0 && <Button variant="secondary" size="sm" onClick={() => download(`${type}-${from}-to-${to}.csv`, exportRows)}>Export CSV</Button>} />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-md border border-line bg-white p-1" role="tablist">
          {types.map((t) => (
            <button key={t.value} role="tab" aria-selected={type === t.value} onClick={() => setType(t.value)}
              className={`rounded-sm px-3 py-1.5 text-sm ${type === t.value ? 'bg-ink font-semibold text-rice' : 'text-ink-soft'}`}>{t.label}</button>
          ))}
        </div>
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        {type === 'sales' && (
          <Select label="Group by" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
            <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option>
          </Select>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && type === 'sales' && (
        <>
          <p className="mb-3 text-sm text-ink-soft">
            Net {naira(data.rows.reduce((s: number, r: any) => s + r.netKobo, 0))} from {data.rows.reduce((s: number, r: any) => s + r.orders, 0)} paid orders.
            Refunds: {data.refunds.count} ({naira(data.refunds.totalKobo)}).
          </p>
          <Table rows={data.rows} rowKey={(r: any) => r.period} empty="No paid orders in this period."
            columns={[
              { key: 'p', header: 'Period', render: (r: any) => formatDate(r.period) },
              { key: 'o', header: 'Orders', align: 'right', render: (r: any) => r.orders },
              { key: 'g', header: 'Products', align: 'right', render: (r: any) => naira(r.grossKobo) },
              { key: 'd', header: 'Discounts', align: 'right', render: (r: any) => naira(r.discountsKobo) },
              { key: 'f', header: 'Delivery fees', align: 'right', render: (r: any) => naira(r.deliveryKobo) },
              { key: 'n', header: 'Net', align: 'right', render: (r: any) => <strong>{naira(r.netKobo)}</strong> },
            ]} />
        </>
      )}
      {data && type === 'orders' && (
        <div className="grid gap-6 xl:grid-cols-3">
          <section><h2 className="mb-2 font-semibold">By status</h2>
            <Table rows={data.byStatus} rowKey={(r: any) => r.status} columns={[
              { key: 's', header: 'Status', render: (r: any) => ORDER_STATUS_LABEL[r.status] ?? r.status },
              { key: 'c', header: 'Orders', align: 'right', render: (r: any) => r.count },
              { key: 't', header: 'Value', align: 'right', render: (r: any) => naira(r.totalKobo) },
            ]} /></section>
          <section><h2 className="mb-2 font-semibold">By university (paid)</h2>
            <Table rows={data.byUniversity} rowKey={(r: any) => r.university} columns={[
              { key: 'u', header: 'University', render: (r: any) => r.university },
              { key: 'c', header: 'Orders', align: 'right', render: (r: any) => r.count },
              { key: 't', header: 'Value', align: 'right', render: (r: any) => naira(r.totalKobo) },
            ]} /></section>
          <section><h2 className="mb-2 font-semibold">By delivery zone (paid)</h2>
            <Table rows={data.byZone} rowKey={(r: any) => r.zone} columns={[
              { key: 'z', header: 'Zone', render: (r: any) => r.zone },
              { key: 'c', header: 'Orders', align: 'right', render: (r: any) => r.count },
            ]} /></section>
        </div>
      )}
      {data && type === 'products' && (
        <Table rows={data.rows} rowKey={(r: any) => r.productId ?? r.name} empty="No sales in this period." columns={[
          { key: 'n', header: 'Product', render: (r: any) => r.name },
          { key: 'u', header: 'Units sold', align: 'right', render: (r: any) => r.units },
          { key: 'r', header: 'Revenue', align: 'right', render: (r: any) => naira(r.revenueKobo) },
        ]} />
      )}
      {data && type === 'inventory' && (
        <>
          <p className="mb-3 text-sm text-ink-soft">Stock value at current prices: <strong>{naira(data.stockValueKobo)}</strong>.
            {' '}Movements in period: {data.movements.map((m: any) => `${m.type.toLowerCase()} ${m.quantity}`).join(', ') || 'none'}.</p>
          <Table rows={data.rows} rowKey={(r: any) => r.sku} columns={[
            { key: 'p', header: 'Product', render: (r: any) => r.product },
            { key: 's', header: 'SKU', render: (r: any) => r.sku },
            { key: 'o', header: 'On hand', align: 'right', render: (r: any) => r.onHand },
            { key: 'r', header: 'Reserved', align: 'right', render: (r: any) => r.reserved },
            { key: 'a', header: 'Available', align: 'right', render: (r: any) => <span className={r.available <= r.threshold ? 'font-semibold text-warn' : ''}>{r.available}</span> },
            { key: 'v', header: 'Value', align: 'right', render: (r: any) => naira(r.stockValueKobo) },
          ]} />
        </>
      )}
      {data && type === 'customers' && (
        <>
          <p className="mb-3 text-sm text-ink-soft">{data.newCustomers} new accounts in this period. {data.repeatCustomers} of {data.payingCustomers} paying customers have ordered more than once.</p>
          <Table rows={data.top} rowKey={(r: any) => r.email} empty="No paid orders in this period." columns={[
            { key: 'e', header: 'Customer email', render: (r: any) => r.email },
            { key: 'o', header: 'Orders', align: 'right', render: (r: any) => r.orders },
            { key: 't', header: 'Spent', align: 'right', render: (r: any) => naira(r.totalKobo) },
          ]} />
        </>
      )}
    </div>
  );
}
