import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { adminApi, fromLocalInput, toLocalInput, type AdminBanner, type AdminBundle, type AdminReview, type AdminTestimonial, type Coupon, type InventoryRow } from '../../services/admin';
import { errorMessage } from '../../services/api';
import type { Paged } from '../../types';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner } from '../../components/ui/Feedback';
import { Pagination, Table } from '../../components/ui/Table';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Stars } from '../../components/ui/Bits';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDate, naira } from '../../utils/format';

const TABS = [
  { key: 'coupons', label: 'Discount codes', perm: 'marketing.manage' },
  { key: 'bundles', label: 'Bundles', perm: 'marketing.manage' },
  { key: 'banners', label: 'Banners', perm: 'marketing.manage' },
  { key: 'testimonials', label: 'Testimonials', perm: 'marketing.manage' },
  { key: 'reviews', label: 'Reviews', perm: 'reviews.moderate' },
  { key: 'newsletter', label: 'Newsletter', perm: 'marketing.manage' },
];

export default function MarketingPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter((t) => can(t.perm));
  const tab = params.get('tab') ?? tabs[0]?.key;
  return (
    <div>
      <AdminHeader title="Marketing" intro="Featured, best-seller, deal and trending flags are set on each product." />
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setParams({ tab: t.key })}
            className={`shrink-0 border-b-2 px-3 py-2 text-sm ${tab === t.key ? 'border-zobo font-semibold' : 'border-transparent text-ink-soft hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      {tab === 'coupons' && <Coupons />}
      {tab === 'bundles' && <Bundles />}
      {tab === 'banners' && <Banners />}
      {tab === 'testimonials' && <Testimonials />}
      {tab === 'reviews' && <Reviews />}
      {tab === 'newsletter' && <Newsletter />}
    </div>
  );
}

// ── Coupons ──
const couponTypeLabel = { PERCENT: 'Percent off', FIXED: 'Naira off', FREE_DELIVERY: 'Free delivery' };
const describeCoupon = (c: Coupon) => (c.type === 'PERCENT' ? `${c.value}% off` : c.type === 'FIXED' ? `${naira(c.value)} off` : 'Free delivery');
const emptyCoupon = { code: '', description: '', type: 'PERCENT' as Coupon['type'], value: '10', minSubtotal: '0', maxDiscount: '', startsAt: '', endsAt: '', usageLimit: '', perUserLimit: '1', firstOrderOnly: false, requiresAccount: false, isActive: true };

function Coupons() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<Coupon> | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; f: typeof emptyCoupon } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => adminApi.coupons({ page, pageSize: 25 }).then(setData);
  useEffect(() => { void load(); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (c: Coupon) => setEditing({ id: c.id, f: {
    code: c.code, description: c.description ?? '', type: c.type, value: String(c.type === 'FIXED' ? c.value / 100 : c.value), minSubtotal: String(c.minSubtotalKobo / 100),
    maxDiscount: c.maxDiscountKobo ? String(c.maxDiscountKobo / 100) : '', startsAt: toLocalInput(c.startsAt), endsAt: toLocalInput(c.endsAt),
    usageLimit: c.usageLimit?.toString() ?? '', perUserLimit: c.perUserLimit?.toString() ?? '', firstOrderOnly: c.firstOrderOnly, requiresAccount: c.requiresAccount, isActive: c.isActive,
  } });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const f = editing.f;
    setError(null);
    const body = {
      code: f.code, description: f.description || null, type: f.type, value: f.type === 'FREE_DELIVERY' ? 0 : Number(f.value), minSubtotal: Number(f.minSubtotal || 0),
      maxDiscount: f.maxDiscount ? Number(f.maxDiscount) : null, startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt),
      usageLimit: f.usageLimit ? Number(f.usageLimit) : null, perUserLimit: f.perUserLimit ? Number(f.perUserLimit) : null,
      firstOrderOnly: f.firstOrderOnly, requiresAccount: f.requiresAccount, isActive: f.isActive,
    };
    try {
      if (editing.id) await adminApi.updateCoupon(editing.id, body);
      else await adminApi.createCoupon(body);
      toast('Discount code saved.');
      setEditing(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const f = editing?.f;
  const setF = (patch: Partial<typeof emptyCoupon>) => editing && setEditing({ ...editing, f: { ...editing.f, ...patch } });

  return (
    <div>
      <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => { setError(null); setEditing({ id: null, f: { ...emptyCoupon } }); }}>New code</Button></div>
      {!data ? <Spinner /> : (
        <>
          <Table rows={data.data} rowKey={(c) => c.id} onRowClick={edit} empty="No discount codes yet." columns={[
            { key: 'c', header: 'Code', render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
            { key: 'd', header: 'Discount', render: (c) => describeCoupon(c) },
            { key: 'r', header: 'Rules', render: (c) => <span className="text-ink-soft">{[c.minSubtotalKobo ? `min ${naira(c.minSubtotalKobo)}` : null, c.firstOrderOnly && 'first order', c.requiresAccount && 'account only'].filter(Boolean).join(', ') || '—'}</span> },
            { key: 'u', header: 'Used', align: 'right', render: (c) => `${c.timesUsed}${c.usageLimit ? ` / ${c.usageLimit}` : ''}` },
            { key: 'e', header: 'Ends', render: (c) => (c.endsAt ? formatDate(c.endsAt) : 'No end') },
            { key: 's', header: 'Status', render: (c) => c.isActive ? <Badge tone="sage">Active</Badge> : <Badge>Off</Badge> },
          ]} />
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit discount code' : 'New discount code'} wide
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" form="coupon-form">Save code</Button></>}>
        {f && (
          <form id="coupon-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
            <Input label="Code" required value={f.code} onChange={(e) => setF({ code: e.target.value.toUpperCase() })} hint="Customers type this at checkout" />
            <Select label="Type" value={f.type} onChange={(e) => setF({ type: e.target.value as Coupon['type'] })} disabled={!!editing?.id}>
              {Object.entries(couponTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {f.type !== 'FREE_DELIVERY' && <Input label={f.type === 'PERCENT' ? 'Percent off' : 'Naira off (₦)'} type="number" required value={f.value} onChange={(e) => setF({ value: e.target.value })} />}
            {f.type === 'PERCENT' && <Input label="Maximum discount (₦)" type="number" optional value={f.maxDiscount} onChange={(e) => setF({ maxDiscount: e.target.value })} />}
            <Input label="Minimum order (₦)" type="number" value={f.minSubtotal} onChange={(e) => setF({ minSubtotal: e.target.value })} />
            <Input label="Description" optional value={f.description} onChange={(e) => setF({ description: e.target.value })} hint="Shown to the customer when applied" />
            <Input label="Starts" type="datetime-local" optional value={f.startsAt} onChange={(e) => setF({ startsAt: e.target.value })} />
            <Input label="Ends" type="datetime-local" optional value={f.endsAt} onChange={(e) => setF({ endsAt: e.target.value })} />
            <Input label="Total uses allowed" type="number" optional value={f.usageLimit} onChange={(e) => setF({ usageLimit: e.target.value })} />
            <Input label="Uses per customer" type="number" optional value={f.perUserLimit} onChange={(e) => setF({ perUserLimit: e.target.value })} />
            <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2">
              <Checkbox label="First order only" checked={f.firstOrderOnly} onChange={(e) => setF({ firstOrderOnly: e.target.checked })} />
              <Checkbox label="Requires an account" checked={f.requiresAccount} onChange={(e) => setF({ requiresAccount: e.target.checked })} />
              <Checkbox label="Active" checked={f.isActive} onChange={(e) => setF({ isActive: e.target.checked })} />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ── Bundles ──
type BundleForm = { name: string; description: string; price: string; compareAtPrice: string; isActive: boolean; startsAt: string; endsAt: string; sortOrder: string; items: { variantId: string; quantity: number; label: string }[] };
const emptyBundle: BundleForm = { name: '', description: '', price: '', compareAtPrice: '', isActive: true, startsAt: '', endsAt: '', sortOrder: '0', items: [] };

function VariantPicker({ onPick }: { onPick: (r: InventoryRow) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<InventoryRow[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setRows([]); return; }
    const t = window.setTimeout(() => adminApi.inventory({ q, pageSize: 8 }).then((r) => setRows(r.data)).catch(() => undefined), 250);
    return () => window.clearTimeout(t);
  }, [q]);
  return (
    <div>
      <Input label="Add an item" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product or SKU" />
      {rows.length > 0 && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-xs border border-line bg-white text-sm">
          {rows.map((r) => (
            <li key={r.variantId}><button type="button" className="w-full px-3 py-2 text-left hover:bg-cream" onClick={() => { onPick(r); setQ(''); }}>
              {r.productName} <span className="text-ink-mute">{r.label ?? ''} · {r.sku}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Bundles() {
  const toast = useToast();
  const [bundles, setBundles] = useState<AdminBundle[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; f: BundleForm } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => adminApi.bundles().then(setBundles);
  useEffect(() => { void load(); }, []);

  const edit = (b: AdminBundle) => setEditing({ id: b.id, f: {
    name: b.name, description: b.description, price: String(b.priceKobo / 100), compareAtPrice: b.compareAtKobo ? String(b.compareAtKobo / 100) : '', isActive: b.isActive,
    startsAt: toLocalInput(b.startsAt), endsAt: toLocalInput(b.endsAt), sortOrder: String(b.sortOrder),
    items: b.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity, label: `${i.variant.product.name} · ${i.variant.sku}` })),
  } });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const f = editing.f;
    setError(null);
    const body = {
      name: f.name, description: f.description, price: Number(f.price), compareAtPrice: f.compareAtPrice ? Number(f.compareAtPrice) : null, isActive: f.isActive,
      startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt), sortOrder: Number(f.sortOrder || 0), items: f.items.map(({ variantId, quantity }) => ({ variantId, quantity })),
    };
    try {
      if (editing.id) await adminApi.updateBundle(editing.id, body);
      else await adminApi.createBundle(body);
      toast('Bundle saved.');
      setEditing(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const f = editing?.f;
  const setF = (patch: Partial<BundleForm>) => editing && setEditing({ ...editing, f: { ...editing.f, ...patch } });

  return (
    <div>
      <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => { setError(null); setEditing({ id: null, f: { ...emptyBundle } }); }}>New bundle</Button></div>
      {!bundles ? <Spinner /> : (
        <Table rows={bundles} rowKey={(b) => b.id} onRowClick={edit} empty="No bundles yet." columns={[
          { key: 'n', header: 'Bundle', render: (b) => <span className="flex items-center gap-3">{b.imageUrl && <img src={b.imageUrl} alt="" className="h-10 w-14 rounded-xs object-cover" />}<span className="font-medium">{b.name}</span></span> },
          { key: 'i', header: 'Items', render: (b) => <span className="text-ink-soft">{b.items.map((i) => `${i.quantity}× ${i.variant.product.name}`).join(', ')}</span> },
          { key: 'p', header: 'Price', align: 'right', render: (b) => naira(b.priceKobo) },
          { key: 'v', header: 'Parts cost', align: 'right', render: (b) => naira(b.items.reduce((s, i) => s + i.quantity * i.variant.priceKobo, 0)) },
          { key: 's', header: 'Status', render: (b) => b.isActive ? <Badge tone="sage">Live</Badge> : <Badge>Hidden</Badge> },
        ]} />
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit bundle' : 'New bundle'} wide
        footer={<>
          {editing?.id && <Button variant="danger" className="mr-auto" onClick={async () => {
            if (!window.confirm('Remove this bundle? If it has been ordered it will be hidden instead.')) return;
            await adminApi.deleteBundle(editing.id!);
            setEditing(null);
            void load();
          }}>Remove</Button>}
          <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" form="bundle-form">Save bundle</Button>
        </>}>
        {f && (
          <form id="bundle-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
            <Input label="Name" required value={f.name} onChange={(e) => setF({ name: e.target.value })} className="sm:col-span-2" />
            <Textarea label="Description" required value={f.description} onChange={(e) => setF({ description: e.target.value })} className="sm:col-span-2" rows={2} />
            <Input label="Bundle price (₦)" type="number" required value={f.price} onChange={(e) => setF({ price: e.target.value })} />
            <Input label="Separate price (₦)" type="number" optional value={f.compareAtPrice} onChange={(e) => setF({ compareAtPrice: e.target.value })} hint="Shows the saving" />
            <Input label="Starts" type="datetime-local" optional value={f.startsAt} onChange={(e) => setF({ startsAt: e.target.value })} />
            <Input label="Ends" type="datetime-local" optional value={f.endsAt} onChange={(e) => setF({ endsAt: e.target.value })} />
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-medium">Items (at least two)</p>
              <ul className="mb-3 space-y-2">
                {f.items.map((it, k) => (
                  <li key={k} className="flex items-center gap-3 text-sm">
                    <input type="number" min={1} max={10} value={it.quantity} aria-label="Quantity" className="h-9 w-16 rounded-xs border border-line px-2"
                      onChange={(e) => setF({ items: f.items.map((x, j) => (j === k ? { ...x, quantity: Number(e.target.value) } : x)) })} />
                    <span className="flex-1">{it.label}</span>
                    <button type="button" className="text-bad" onClick={() => setF({ items: f.items.filter((_, j) => j !== k) })}>Remove</button>
                  </li>
                ))}
              </ul>
              <VariantPicker onPick={(r) => setF({ items: [...f.items, { variantId: r.variantId, quantity: 1, label: `${r.productName}${r.label ? ` (${r.label})` : ''} · ${r.sku}` }] })} />
            </div>
            <Checkbox label="Live in the store" checked={f.isActive} onChange={(e) => setF({ isActive: e.target.checked })} />
            {editing?.id && (
              <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Image</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try { await adminApi.bundleImage(editing.id!, file); toast('Image updated.'); void load(); } catch (err) { toast(errorMessage(err), 'error'); }
                }} />
              </label>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}

// ── Banners ──
const PLACEMENTS = { announcement: 'Announcement bar', home_hero: 'Homepage hero', home_mid: 'Homepage middle' };
const TONES = ['cream', 'coral', 'sage', 'lilac', 'butter', 'sky', 'charcoal'];
const emptyBanner = { title: '', subtitle: '', ctaLabel: '', ctaHref: '', placement: 'announcement', tone: 'cream', isActive: true, startsAt: '', endsAt: '', sortOrder: '0' };

function Banners() {
  const toast = useToast();
  const [banners, setBanners] = useState<AdminBanner[] | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; f: typeof emptyBanner } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => adminApi.banners().then(setBanners);
  useEffect(() => { void load(); }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const f = editing.f;
    setError(null);
    const body = { title: f.title, subtitle: f.subtitle || null, ctaLabel: f.ctaLabel || null, ctaHref: f.ctaHref || null, placement: f.placement, tone: f.tone, isActive: f.isActive, startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt), sortOrder: Number(f.sortOrder || 0) };
    try {
      if (editing.id) await adminApi.updateBanner(editing.id, body);
      else await adminApi.createBanner(body);
      toast('Banner saved.');
      setEditing(null);
      void load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const f = editing?.f;
  const setF = (patch: Partial<typeof emptyBanner>) => editing && setEditing({ ...editing, f: { ...editing.f, ...patch } });
  return (
    <div>
      <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => { setError(null); setEditing({ id: null, f: { ...emptyBanner } }); }}>New banner</Button></div>
      {!banners ? <Spinner /> : (
        <Table rows={banners} rowKey={(b) => b.id} empty="No banners."
          onRowClick={(b) => setEditing({ id: b.id, f: { title: b.title, subtitle: b.subtitle ?? '', ctaLabel: b.ctaLabel ?? '', ctaHref: b.ctaHref ?? '', placement: b.placement, tone: b.tone, isActive: b.isActive, startsAt: toLocalInput(b.startsAt), endsAt: toLocalInput(b.endsAt), sortOrder: String(b.sortOrder) } })}
          columns={[
            { key: 'p', header: 'Where', render: (b) => PLACEMENTS[b.placement as keyof typeof PLACEMENTS] ?? b.placement },
            { key: 't', header: 'Text', render: (b) => <span className="font-medium">{b.title}</span> },
            { key: 'w', header: 'Runs', render: (b) => `${b.startsAt ? formatDate(b.startsAt) : 'Now'} – ${b.endsAt ? formatDate(b.endsAt) : 'no end'}` },
            { key: 's', header: 'Status', render: (b) => b.isActive ? <Badge tone="sage">Live</Badge> : <Badge>Off</Badge> },
          ]} />
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit banner' : 'New banner'} wide
        footer={<>
          {editing?.id && <Button variant="danger" className="mr-auto" onClick={async () => { if (window.confirm('Delete this banner?')) { await adminApi.deleteBanner(editing.id!); setEditing(null); void load(); } }}>Delete</Button>}
          <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" form="banner-form">Save banner</Button>
        </>}>
        {f && (
          <form id="banner-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
            <Select label="Placement" value={f.placement} onChange={(e) => setF({ placement: e.target.value })}>
              {Object.entries(PLACEMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Background" value={f.tone} onChange={(e) => setF({ tone: e.target.value })}>
              {TONES.map((t) => <option key={t} value={t}>{t === 'coral' ? 'Hibiscus tint' : t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
            </Select>
            <Input label="Headline" required value={f.title} onChange={(e) => setF({ title: e.target.value })} className="sm:col-span-2" />
            {f.placement !== 'announcement' && <Textarea label="Supporting text" optional value={f.subtitle} onChange={(e) => setF({ subtitle: e.target.value })} className="sm:col-span-2" rows={2} />}
            <Input label="Button text" optional value={f.ctaLabel} onChange={(e) => setF({ ctaLabel: e.target.value })} />
            <Input label="Button link" optional value={f.ctaHref} onChange={(e) => setF({ ctaHref: e.target.value })} placeholder="/deals" hint="A page on this site, starting with /" />
            <Input label="Starts" type="datetime-local" optional value={f.startsAt} onChange={(e) => setF({ startsAt: e.target.value })} />
            <Input label="Ends" type="datetime-local" optional value={f.endsAt} onChange={(e) => setF({ endsAt: e.target.value })} />
            <Checkbox label="Live" checked={f.isActive} onChange={(e) => setF({ isActive: e.target.checked })} />
            {editing?.id && f.placement !== 'announcement' && (
              <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Image</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try { await adminApi.bannerImage(editing.id!, file); toast('Image updated.'); void load(); } catch (err) { toast(errorMessage(err), 'error'); }
                }} />
              </label>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}

// ── Testimonials ──
function Testimonials() {
  const toast = useToast();
  const [rows, setRows] = useState<AdminTestimonial[] | null>(null);
  const [editing, setEditing] = useState<(Omit<AdminTestimonial, 'id'> & { id: string | null }) | null>(null);
  const load = () => adminApi.testimonials().then(setRows);
  useEffect(() => { void load(); }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const { id, ...body } = editing;
    try {
      if (id) await adminApi.updateTestimonial(id, { ...body, university: body.university || null });
      else await adminApi.createTestimonial({ ...body, university: body.university || null });
      toast('Testimonial saved.');
      setEditing(null);
      void load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <div>
      <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => setEditing({ id: null, name: '', university: '', quote: '', rating: 5, isActive: true, sortOrder: 0 })}>New testimonial</Button></div>
      {!rows ? <Spinner /> : (
        <Table rows={rows} rowKey={(t) => t.id} onRowClick={(t) => setEditing({ ...t })} empty="No testimonials." columns={[
          { key: 'n', header: 'Name', render: (t) => <span className="font-medium">{t.name}<span className="block text-xs text-ink-mute">{t.university}</span></span> },
          { key: 'q', header: 'Quote', render: (t) => <span className="line-clamp-2 text-ink-soft">{t.quote}</span> },
          { key: 'r', header: 'Rating', render: (t) => <Stars value={t.rating} /> },
          { key: 's', header: 'Status', render: (t) => t.isActive ? <Badge tone="sage">Shown</Badge> : <Badge>Hidden</Badge> },
        ]} />
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Testimonial"
        footer={<>
          {editing?.id && <Button variant="danger" className="mr-auto" onClick={async () => { if (window.confirm('Delete?')) { await adminApi.deleteTestimonial(editing.id!); setEditing(null); void load(); } }}>Delete</Button>}
          <Button type="submit" form="t-form">Save</Button>
        </>}>
        {editing && (
          <form id="t-form" onSubmit={save} className="space-y-4">
            <Input label="Name" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <Input label="University" optional value={editing.university ?? ''} onChange={(e) => setEditing({ ...editing, university: e.target.value })} />
            <Textarea label="Quote" required value={editing.quote} onChange={(e) => setEditing({ ...editing, quote: e.target.value })} />
            <Select label="Rating" value={editing.rating} onChange={(e) => setEditing({ ...editing, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</Select>
            <Checkbox label="Show on the homepage" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
          </form>
        )}
      </Modal>
    </div>
  );
}

// ── Reviews ──
function Reviews() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminReview> | null>(null);
  const load = () => adminApi.reviews({ page, pageSize: 25, status: status || undefined }).then(setData);
  useEffect(() => { void load(); }, [page, status]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = async (r: AdminReview) => {
    await adminApi.moderateReview(r.id, r.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED');
    toast(r.status === 'PUBLISHED' ? 'Review hidden.' : 'Review published.');
    void load();
  };
  return (
    <div>
      <div className="mb-4"><Select label="Show" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All reviews</option><option value="PUBLISHED">Published</option><option value="HIDDEN">Hidden</option></Select></div>
      {!data ? <Spinner /> : data.data.length === 0 ? <p className="text-sm text-ink-mute">No reviews.</p> : (
        <ul className="space-y-3">
          {data.data.map((r) => (
            <li key={r.id} className="rounded-sm border border-line bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2"><Stars value={r.rating} /> <span className="font-medium">{r.product.name}</span> {r.isVerifiedPurchase && <Badge tone="sage">Verified purchase</Badge>} {r.status === 'HIDDEN' && <Badge>Hidden</Badge>}</span>
                <Button size="sm" variant="secondary" onClick={() => toggle(r)}>{r.status === 'PUBLISHED' ? 'Hide' : 'Publish'}</Button>
              </div>
              {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
              <p className="mt-1 text-ink-soft">{r.body}</p>
              {r.images.length > 0 && <div className="mt-2 flex gap-2">{r.images.map((i) => <img key={i.url} src={i.url} alt="" className="h-16 w-16 rounded-xs object-cover" />)}</div>}
              <p className="mt-2 text-xs text-ink-mute">{r.user.firstName} ({r.user.email}) · {formatDate(r.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />}
    </div>
  );
}

function Newsletter() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.newsletter>> | null>(null);
  useEffect(() => { adminApi.newsletter({ page, pageSize: 50 }).then(setData); }, [page]);
  if (!data) return <Spinner />;
  return (
    <>
      <p className="mb-3 text-sm text-ink-soft">{data.meta.total} subscribers. Send campaigns from your email provider.</p>
      <Table rows={data.data} rowKey={(s) => s.id} empty="No subscribers yet." columns={[
        { key: 'e', header: 'Email', render: (s) => s.email },
        { key: 's', header: 'Source', render: (s) => s.source ?? '—' },
        { key: 'd', header: 'Joined', render: (s) => formatDate(s.createdAt) },
      ]} />
      <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
    </>
  );
}
