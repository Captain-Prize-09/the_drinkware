import { useEffect, useState, type FormEvent } from 'react';
import { adminApi, type InventoryRow, type Movement } from '../../services/admin';
import { errorMessage } from '../../services/api';
import type { Paged } from '../../types';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner } from '../../components/ui/Feedback';
import { Pagination, Table } from '../../components/ui/Table';
import { Input, Select, Checkbox } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/format';
import { SearchBox, useQueryState } from './OrdersPage';

const MOVE_LABEL: Record<string, string> = {
  INITIAL: 'Opening stock', RESTOCK: 'Restock', ADJUSTMENT: 'Adjustment', RESERVATION: 'Reserved', RESERVATION_RELEASE: 'Released', SALE: 'Sold', RETURN: 'Returned',
};

export default function InventoryPage() {
  const toast = useToast();
  const { params, set, page } = useQueryState();
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [data, setData] = useState<Paged<InventoryRow> | null>(null);
  const [moves, setMoves] = useState<Paged<Movement> | null>(null);
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const [form, setForm] = useState({ mode: 'RESTOCK', amount: '', reason: '', threshold: '' });
  const [error, setError] = useState<string | null>(null);

  const load = () => adminApi.inventory({ page, pageSize: 50, q: params.get('q') || undefined, lowStock: params.get('low') === 'true' ? 'true' : undefined }).then(setData);
  useEffect(() => { if (tab === 'stock') void load(); }, [params, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab === 'history') adminApi.movements({ page, pageSize: 50 }).then(setMoves); }, [tab, page]);

  const open = (r: InventoryRow) => {
    setAdjusting(r);
    setError(null);
    setForm({ mode: 'RESTOCK', amount: '', reason: '', threshold: String(r.lowStockThreshold) });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    setError(null);
    try {
      const n = Number(form.amount);
      if (form.amount) {
        // RESTOCK adds; REMOVE subtracts (damage, loss); SET counts the shelf and records the difference.
        const delta = form.mode === 'RESTOCK' ? n : form.mode === 'REMOVE' ? -n : n - adjusting.onHand;
        if (delta !== 0) await adminApi.adjustStock(adjusting.variantId, { delta, type: form.mode === 'RESTOCK' ? 'RESTOCK' : 'ADJUSTMENT', reason: form.reason || (form.mode === 'RESTOCK' ? 'Restock' : '') });
      }
      if (Number(form.threshold) !== adjusting.lowStockThreshold) await adminApi.setThreshold(adjusting.variantId, Number(form.threshold));
      toast('Stock updated.');
      setAdjusting(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div>
      <AdminHeader title="Inventory" intro="Available = on hand minus items reserved for unpaid orders." />
      <div className="mb-4 inline-flex rounded-md border border-line bg-white p-1" role="tablist">
        {(['stock', 'history'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-sm px-3 py-1.5 text-sm ${tab === t ? 'bg-ink font-semibold text-rice' : 'text-ink-soft'}`}>
            {t === 'stock' ? 'Stock levels' : 'Movement history'}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <SearchBox value={params.get('q') ?? ''} onSearch={(v) => set('q', v)} placeholder="Product or SKU" />
            <Checkbox label="Low stock only" checked={params.get('low') === 'true'} onChange={(e) => set('low', e.target.checked ? 'true' : '')} />
          </div>
          {!data ? <Spinner /> : (
            <>
              <Table rows={data.data} rowKey={(r) => r.variantId} onRowClick={open} empty="No variants match." columns={[
                { key: 'p', header: 'Product', render: (r) => <span><span className="font-medium">{r.productName}</span>{r.label && <span className="block text-xs text-ink-mute">{r.label}</span>}</span> },
                { key: 's', header: 'SKU', render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
                { key: 'o', header: 'On hand', align: 'right', render: (r) => r.onHand },
                { key: 'r', header: 'Reserved', align: 'right', render: (r) => r.reserved },
                { key: 'a', header: 'Available', align: 'right', render: (r) => <span className={`font-semibold ${r.available <= 0 ? 'text-bad' : r.isLow ? 'text-warn' : ''}`}>{r.available}</span> },
                { key: 'st', header: '', render: (r) => (!r.isActive ? <Badge>Off sale</Badge> : r.available <= 0 ? <Badge tone="bad">Out</Badge> : r.isLow ? <Badge tone="butter">Low</Badge> : null) },
              ]} />
              <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={(p) => set('page', String(p))} />
            </>
          )}
        </>
      )}

      {tab === 'history' && (!moves ? <Spinner /> : (
        <>
          <Table rows={moves.data} rowKey={(m) => m.id} empty="No stock movements yet." columns={[
            { key: 'd', header: 'When', render: (m) => formatDate(m.createdAt, true) },
            { key: 'p', header: 'Item', render: (m) => <span>{m.productName}<span className="block text-xs text-ink-mute">{m.sku}{m.label ? ` · ${m.label}` : ''}</span></span> },
            { key: 't', header: 'Type', render: (m) => MOVE_LABEL[m.type] ?? m.type },
            { key: 'q', header: 'Change', align: 'right', render: (m) => <span className={m.quantity < 0 ? 'text-bad' : 'text-ok'}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</span> },
            { key: 'a', header: 'On hand after', align: 'right', render: (m) => m.onHandAfter },
            { key: 'w', header: 'By / reason', render: (m) => <span className="text-ink-soft">{[m.actor ?? (m.orderNumber ? `Order ${m.orderNumber}` : 'System'), m.reason].filter(Boolean).join(' · ')}</span> },
          ]} />
          <Pagination page={moves.meta.page} totalPages={moves.meta.totalPages} onChange={(p) => set('page', String(p))} />
        </>
      ))}

      <Modal open={!!adjusting} onClose={() => setAdjusting(null)} title={adjusting ? `${adjusting.productName}${adjusting.label ? ` — ${adjusting.label}` : ''}` : ''}
        footer={<><Button variant="ghost" onClick={() => setAdjusting(null)}>Cancel</Button><Button type="submit" form="adjust-form">Save</Button></>}>
        {adjusting && (
          <form id="adjust-form" onSubmit={submit} className="space-y-4">
            <p className="text-sm text-ink-soft">On hand {adjusting.onHand} · reserved {adjusting.reserved} · available {adjusting.available}</p>
            {error && <Alert tone="error">{error}</Alert>}
            <Select label="What happened?" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="RESTOCK">New stock arrived</option>
              <option value="REMOVE">Remove damaged or lost items</option>
              <option value="SET">Shelf count (set on-hand to)</option>
            </Select>
            <Input label={form.mode === 'SET' ? 'Counted on hand' : 'Quantity'} type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <Input label="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required={form.mode !== 'RESTOCK' && !!form.amount}
              placeholder={form.mode === 'RESTOCK' ? 'Supplier delivery' : 'e.g. Cracked in transit'} />
            <Input label="Low-stock alert at" type="number" min={0} value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} />
          </form>
        )}
      </Modal>
    </div>
  );
}
