import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Trash2, Upload } from 'lucide-react';
import { adminApi, fromLocalInput, toLocalInput, type AdminCategory, type AdminProduct, type AdminProductRow, type AdminVariant } from '../../services/admin';
import { errorMessage, fieldErrors } from '../../services/api';
import type { Paged } from '../../types';
import { AdminHeader } from '../../layouts/AdminLayout';
import { Alert, Badge, Spinner } from '../../components/ui/Feedback';
import { Pagination, Table } from '../../components/ui/Table';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ColorDot } from '../../components/ui/Bits';
import { useToast } from '../../context/ToastContext';
import { naira } from '../../utils/format';
import { SearchBox, useQueryState } from './OrdersPage';

const FLAGS = [
  { key: 'isFeatured', label: 'Featured' },
  { key: 'isBestSeller', label: 'Best seller' },
  { key: 'isStudentDeal', label: 'Student deal' },
  { key: 'isTrending', label: 'Trending' },
] as const;

export default function ProductsPage() {
  const navigate = useNavigate();
  const { params, set, page } = useQueryState();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [data, setData] = useState<Paged<AdminProductRow> | null>(null);
  useEffect(() => { adminApi.categories().then(setCategories).catch(() => undefined); }, []);
  useEffect(() => {
    setData(null);
    adminApi.products({ page, pageSize: 25, q: params.get('q') || undefined, category: params.get('category') || undefined, status: params.get('status') || 'all' })
      .then(setData).catch(() => undefined);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <AdminHeader title="Products" actions={<><ButtonLink to="/admin/categories" variant="secondary" size="sm">Categories</ButtonLink><ButtonLink to="/admin/products/new" size="sm">Add product</ButtonLink></>} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SearchBox value={params.get('q') ?? ''} onSearch={(v) => set('q', v)} placeholder="Name or SKU" />
        <Select label="Category" value={params.get('category') ?? ''} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select label="Status" value={params.get('status') ?? 'all'} onChange={(e) => set('status', e.target.value)}>
          <option value="all">All</option><option value="active">Live</option><option value="inactive">Hidden</option><option value="archived">Archived</option>
        </Select>
      </div>
      {!data ? <Spinner /> : (
        <>
          <Table rows={data.data} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/admin/products/${r.id}`)} empty="No products match."
            columns={[
              { key: 'n', header: 'Product', render: (r) => (
                <span className="flex items-center gap-3 text-left">
                  <span className="h-12 w-10 shrink-0 overflow-hidden rounded-xs bg-cream">{r.image && <img src={r.image} alt="" className="h-full w-full object-cover" />}</span>
                  <span><span className="font-medium">{r.name}</span><span className="block text-xs text-ink-mute">{r.category}</span></span>
                </span>
              ) },
              { key: 's', header: 'Status', render: (r) => r.archivedAt ? <Badge>Archived</Badge> : r.isActive ? <Badge tone="sage">Live</Badge> : <Badge tone="butter">Hidden</Badge> },
              { key: 'f', header: 'Merchandising', render: (r) => <span className="flex flex-wrap gap-1">{FLAGS.filter((f) => r[f.key]).map((f) => <Badge key={f.key} tone="tint">{f.label}</Badge>)}</span> },
              { key: 'p', header: 'From', align: 'right', render: (r) => naira(r.minPriceKobo) },
              { key: 'st', header: 'Available', align: 'right', render: (r) => <span className={r.lowStock ? 'font-semibold text-warn' : ''}>{r.stock}</span> },
              { key: 'so', header: 'Sold', align: 'right', render: (r) => r.soldCount },
            ]} />
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={(p) => set('page', String(p))} />
        </>
      )}
    </div>
  );
}

// ── Product editor ──
type ProductForm = {
  categoryId: string; name: string; shortDescription: string; description: string; productType: 'BOTTLE' | 'CUP' | 'ACCESSORY'; subType: string;
  material: string; insulation: string; lidType: string; strawType: string; hasHandle: '' | 'yes' | 'no'; hasStraw: '' | 'yes' | 'no';
  temperature: '' | 'COLD' | 'HOT' | 'HOT_AND_COLD'; dimensions: string; weightGrams: string; careInstructions: string; tags: string;
  isActive: boolean; isFeatured: boolean; isBestSeller: boolean; isStudentDeal: boolean; isTrending: boolean; dealEndsAt: string;
};
const emptyProduct: ProductForm = {
  categoryId: '', name: '', shortDescription: '', description: '', productType: 'BOTTLE', subType: '', material: '', insulation: '', lidType: '', strawType: '',
  hasHandle: '', hasStraw: '', temperature: '', dimensions: '', weightGrams: '', careInstructions: '', tags: '',
  isActive: true, isFeatured: false, isBestSeller: false, isStudentDeal: false, isTrending: false, dealEndsAt: '',
};
const yn = (v: boolean | null) => (v === null ? '' : v ? 'yes' : 'no');
const fromYn = (v: string) => (v === '' ? null : v === 'yes');
const orNull = (v: string) => (v.trim() ? v.trim() : null);

type VariantForm = { sku: string; colorName: string; colorHex: string; capacityMl: string; optionLabel: string; price: string; compareAtPrice: string; initialStock: string; lowStockThreshold: string; isActive: boolean };
const emptyVariant: VariantForm = { sku: '', colorName: '', colorHex: '#262320', capacityMl: '', optionLabel: '', price: '', compareAtPrice: '', initialStock: '0', lowStockThreshold: '5', isActive: true };
const variantBody = (v: VariantForm, includeStock: boolean) => ({
  sku: v.sku, colorName: orNull(v.colorName), colorHex: v.colorName.trim() ? v.colorHex : null, capacityMl: v.capacityMl ? Number(v.capacityMl) : null,
  optionLabel: orNull(v.optionLabel), price: Number(v.price), compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null, isActive: v.isActive,
  lowStockThreshold: Number(v.lowStockThreshold || 0), ...(includeStock ? { initialStock: Number(v.initialStock || 0) } : {}),
});

function VariantFields({ v, onChange, isNew }: { v: VariantForm; onChange: (v: VariantForm) => void; isNew: boolean }) {
  const set = (k: keyof VariantForm) => (e: { target: { value: string } }) => onChange({ ...v, [k]: e.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Input label="SKU" required value={v.sku} onChange={set('sku')} className="sm:col-span-1" />
      <Input label="Colour name" optional value={v.colorName} onChange={set('colorName')} />
      <Input label="Colour" type="color" value={v.colorHex} onChange={set('colorHex')} disabled={!v.colorName} />
      <Input label="Capacity (ml)" type="number" optional value={v.capacityMl} onChange={set('capacityMl')} />
      <Input label="Option label" optional value={v.optionLabel} onChange={set('optionLabel')} hint="e.g. “Set of 4”" />
      <Input label="Price (₦)" type="number" required value={v.price} onChange={set('price')} />
      <Input label="Was price (₦)" type="number" optional value={v.compareAtPrice} onChange={set('compareAtPrice')} hint="Shows as a discount" />
      {isNew && <Input label="Opening stock" type="number" value={v.initialStock} onChange={set('initialStock')} />}
      <Input label="Low-stock alert at" type="number" value={v.lowStockThreshold} onChange={set('lowStockThreshold')} />
      <div className="self-end pb-2"><Checkbox label="On sale" checked={v.isActive} onChange={(e) => onChange({ ...v, isActive: e.target.checked })} /></div>
    </div>
  );
}

export function ProductEditPage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const toast = useToast();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [product, setProduct] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [variants, setVariants] = useState<VariantForm[]>([{ ...emptyVariant }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingVariant, setEditingVariant] = useState<{ id: string | null; v: VariantForm } | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (isNew) return;
    const p = await adminApi.product(id!);
    setProduct(p);
    setForm({
      categoryId: p.categoryId, name: p.name, shortDescription: p.shortDescription ?? '', description: p.description, productType: p.productType, subType: p.subType ?? '',
      material: p.material ?? '', insulation: p.insulation ?? '', lidType: p.lidType ?? '', strawType: p.strawType ?? '', hasHandle: yn(p.hasHandle), hasStraw: yn(p.hasStraw),
      temperature: p.temperature ?? '', dimensions: p.dimensions ?? '', weightGrams: p.weightGrams?.toString() ?? '', careInstructions: p.careInstructions ?? '',
      tags: p.tags.join(', '), isActive: p.isActive, isFeatured: p.isFeatured, isBestSeller: p.isBestSeller, isStudentDeal: p.isStudentDeal, isTrending: p.isTrending,
      dealEndsAt: toLocalInput(p.dealEndsAt),
    });
  };
  useEffect(() => {
    adminApi.categories().then(setCategories).catch(() => undefined);
    load().catch((e) => setError(errorMessage(e)));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof ProductForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const productBody = () => ({
    categoryId: form.categoryId, name: form.name, shortDescription: orNull(form.shortDescription), description: form.description, productType: form.productType,
    subType: orNull(form.subType), material: orNull(form.material), insulation: orNull(form.insulation), lidType: orNull(form.lidType), strawType: orNull(form.strawType),
    hasHandle: fromYn(form.hasHandle), hasStraw: fromYn(form.hasStraw), temperature: form.temperature || null, dimensions: orNull(form.dimensions),
    weightGrams: form.weightGrams ? Number(form.weightGrams) : null, careInstructions: orNull(form.careInstructions),
    tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean), isActive: form.isActive, isFeatured: form.isFeatured, isBestSeller: form.isBestSeller,
    isStudentDeal: form.isStudentDeal, isTrending: form.isTrending, dealEndsAt: fromLocalInput(form.dealEndsAt),
  });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      if (isNew) {
        const created = await adminApi.createProduct({ ...productBody(), variants: variants.map((v) => variantBody(v, true)) });
        toast('Product created. Add photos next.');
        navigate(`/admin/products/${created.id}`, { replace: true });
      } else {
        await adminApi.updateProduct(id!, productBody());
        toast('Product saved.');
        await load();
      }
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveVariant = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingVariant) return;
    setVariantError(null);
    try {
      if (editingVariant.id) await adminApi.updateVariant(editingVariant.id, variantBody(editingVariant.v, false));
      else await adminApi.addVariant(id!, variantBody(editingVariant.v, true));
      setEditingVariant(null);
      toast('Variant saved.');
      await load();
    } catch (err) {
      setVariantError(errorMessage(err));
    }
  };
  const removeVariant = async (v: AdminVariant) => {
    if (!window.confirm(`Remove variant ${v.sku}?`)) return;
    const r = await adminApi.deleteVariant(v.id);
    toast(r.deleted ? 'Variant deleted.' : 'This variant has orders, so it was taken off sale instead.');
    await load();
  };
  const uploadImages = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      await adminApi.uploadImages(id!, Array.from(files));
      toast('Photos uploaded.');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const moveImage = async (index: number, dir: -1 | 1) => {
    if (!product) return;
    const imgs = [...product.images];
    const j = index + dir;
    if (j < 0 || j >= imgs.length) return;
    [imgs[index], imgs[j]] = [imgs[j], imgs[index]];
    await Promise.all(imgs.map((img, i) => adminApi.updateImage(img.id, { sortOrder: i })));
    await load();
  };
  const lifecycle = async (action: 'archive' | 'restore' | 'delete') => {
    if (action === 'delete' && !window.confirm('Delete this product permanently? This only works if it has never been ordered.')) return;
    try {
      if (action === 'archive') await adminApi.archiveProduct(id!);
      if (action === 'restore') await adminApi.restoreProduct(id!);
      if (action === 'delete') {
        await adminApi.deleteProduct(id!);
        toast('Product deleted.');
        navigate('/admin/products');
        return;
      }
      toast(action === 'archive' ? 'Product archived and hidden from the store.' : 'Product restored.');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (!isNew && !product && !error) return <Spinner />;
  const t = form.productType;

  return (
    <div className="max-w-5xl">
      <Link to="/admin/products" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" /> Products</Link>
      <AdminHeader title={isNew ? 'New product' : form.name}
        actions={!isNew && product && (
          <>
            <ButtonLink to={`/product/${product.slug}`} variant="ghost" size="sm" target="_blank">View in store</ButtonLink>
            {product.archivedAt ? <Button size="sm" variant="secondary" onClick={() => lifecycle('restore')}>Restore</Button> : <Button size="sm" variant="secondary" onClick={() => lifecycle('archive')}>Archive</Button>}
            <Button size="sm" variant="danger" onClick={() => lifecycle('delete')}>Delete</Button>
          </>
        )} />
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <form onSubmit={save} className="space-y-8">
        <section className="grid gap-4 rounded-sm border border-line bg-white p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Basics</h2>
          <Input label="Name" required value={form.name} onChange={set('name')} error={errors.name} />
          <Select label="Category" required value={form.categoryId} onChange={set('categoryId')} error={errors.categoryId}>
            <option value="">Choose…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Product type" value={form.productType} onChange={set('productType')} hint="Accessories are add-ons (straws, sleeves, brushes), not a separate category.">
            <option value="BOTTLE">Bottle</option><option value="CUP">Cup / tumbler</option><option value="ACCESSORY">Accessory</option>
          </Select>
          <Input label="Sub-type" optional value={form.subType} onChange={set('subType')} placeholder="e.g. Time-marker bottle, Glass can" />
          <Input label="Short description" optional value={form.shortDescription} onChange={set('shortDescription')} className="sm:col-span-2" hint="One line under the product name." />
          <Textarea label="Description" required rows={5} value={form.description} onChange={set('description')} error={errors.description} className="sm:col-span-2" />
          <Input label="Tags" optional value={form.tags} onChange={set('tags')} hint="Comma separated, used in search" className="sm:col-span-2" />
        </section>

        <section className="grid gap-4 rounded-sm border border-line bg-white p-5 sm:grid-cols-3">
          <h2 className="font-semibold sm:col-span-3">Details shown on the product page</h2>
          <Input label="Material" optional value={form.material} onChange={set('material')} />
          {t !== 'ACCESSORY' && <Input label="Insulation" optional value={form.insulation} onChange={set('insulation')} placeholder="Double-wall vacuum" />}
          {t !== 'ACCESSORY' && <Input label="Lid" optional value={form.lidType} onChange={set('lidType')} />}
          {t === 'CUP' && <Input label="Straw" optional value={form.strawType} onChange={set('strawType')} />}
          {t === 'CUP' && (
            <Select label="Handle" value={form.hasHandle} onChange={set('hasHandle')}><option value="">Not stated</option><option value="yes">Yes</option><option value="no">No</option></Select>
          )}
          {t === 'CUP' && (
            <Select label="Straw included" value={form.hasStraw} onChange={set('hasStraw')}><option value="">Not stated</option><option value="yes">Yes</option><option value="no">No</option></Select>
          )}
          {t !== 'ACCESSORY' && (
            <Select label="Drinks" value={form.temperature} onChange={set('temperature')}><option value="">Not stated</option><option value="COLD">Cold</option><option value="HOT">Hot</option><option value="HOT_AND_COLD">Hot and cold</option></Select>
          )}
          <Input label="Dimensions" optional value={form.dimensions} onChange={set('dimensions')} />
          <Input label="Weight (g)" type="number" optional value={form.weightGrams} onChange={set('weightGrams')} />
          <Input label="Care" optional value={form.careInstructions} onChange={set('careInstructions')} className="sm:col-span-3" />
        </section>

        <section className="rounded-sm border border-line bg-white p-5">
          <h2 className="mb-4 font-semibold">Visibility and merchandising</h2>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <Checkbox label="Live in the store" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            {FLAGS.map((f) => <Checkbox key={f.key} label={f.label} checked={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} />)}
          </div>
          {form.isStudentDeal && <Input label="Deal ends" type="datetime-local" optional value={form.dealEndsAt} onChange={set('dealEndsAt')} className="mt-4 max-w-xs" />}
        </section>

        {isNew && (
          <section className="space-y-4 rounded-sm border border-line bg-white p-5">
            <h2 className="font-semibold">Variants</h2>
            <p className="text-sm text-ink-soft">Each colour, size or pack option is a variant with its own SKU, price and stock.</p>
            {variants.map((v, i) => (
              <div key={i} className="rounded-xs border border-line p-4">
                <div className="mb-3 flex justify-between text-sm font-medium">Variant {i + 1}{variants.length > 1 && <button type="button" className="text-bad" onClick={() => setVariants(variants.filter((_, k) => k !== i))}>Remove</button>}</div>
                <VariantFields v={v} isNew onChange={(nv) => setVariants(variants.map((x, k) => (k === i ? nv : x)))} />
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" onClick={() => setVariants([...variants, { ...emptyVariant }])}>Add another variant</Button>
          </section>
        )}

        <div className="flex gap-3"><Button type="submit" loading={busy}>{isNew ? 'Create product' : 'Save changes'}</Button></div>
      </form>

      {!isNew && product && (
        <>
          <section className="mt-10">
            <div className="mb-3 flex items-end justify-between">
              <h2 className="font-semibold">Variants</h2>
              <Button size="sm" variant="secondary" onClick={() => setEditingVariant({ id: null, v: { ...emptyVariant } })}>Add variant</Button>
            </div>
            <Table rows={product.variants} rowKey={(v) => v.id} columns={[
              { key: 'sku', header: 'SKU', render: (v) => <span className="font-mono text-xs">{v.sku}</span> },
              { key: 'o', header: 'Option', render: (v) => <span className="flex items-center gap-2">{v.colorName && <ColorDot hex={v.colorHex} name={v.colorName} />}{[v.colorName, v.capacityMl && `${v.capacityMl}ml`, v.optionLabel].filter(Boolean).join(' · ')}</span> },
              { key: 'p', header: 'Price', align: 'right', render: (v) => <span>{naira(v.priceKobo)}{v.compareAtKobo && <span className="block text-xs text-ink-mute line-through">{naira(v.compareAtKobo)}</span>}</span> },
              { key: 's', header: 'On hand / reserved', align: 'right', render: (v) => `${v.inventory?.onHand ?? 0} / ${v.inventory?.reserved ?? 0}` },
              { key: 'a', header: 'Status', render: (v) => v.isActive ? <Badge tone="sage">On sale</Badge> : <Badge>Off sale</Badge> },
              { key: 'x', header: '', align: 'right', render: (v) => (
                <span className="flex justify-end gap-3">
                  <button className="link" onClick={() => setEditingVariant({ id: v.id, v: {
                    sku: v.sku, colorName: v.colorName ?? '', colorHex: v.colorHex ?? '#262320', capacityMl: v.capacityMl?.toString() ?? '', optionLabel: v.optionLabel ?? '',
                    price: String(v.priceKobo / 100), compareAtPrice: v.compareAtKobo ? String(v.compareAtKobo / 100) : '', initialStock: '0',
                    lowStockThreshold: String(v.inventory?.lowStockThreshold ?? 5), isActive: v.isActive,
                  } })}>Edit</button>
                  <button aria-label={`Remove ${v.sku}`} className="text-ink-mute hover:text-bad" onClick={() => removeVariant(v)}><Trash2 className="h-4 w-4" /></button>
                </span>
              ) },
            ]} />
            <p className="mt-2 text-xs text-ink-mute">Change stock levels from <Link to={`/admin/inventory?q=${encodeURIComponent(product.name)}`} className="link">Inventory</Link>, so every change is recorded.</p>
          </section>

          <section className="mt-10">
            <div className="mb-3 flex items-end justify-between">
              <h2 className="font-semibold">Photos</h2>
              <Button size="sm" variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>Upload photos</Button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => uploadImages(e.target.files)} />
            </div>
            <p className="mb-3 text-xs text-ink-mute">JPEG, PNG or WebP up to 5 MB. Photos are resized and converted automatically. The first photo is the main one.</p>
            {product.images.length === 0 ? <p className="rounded-sm border border-dashed border-line px-4 py-8 text-center text-sm text-ink-mute">No photos yet.</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {product.images.map((img, i) => (
                  <li key={img.id} className="overflow-hidden rounded-xs border border-line bg-white">
                    <img src={img.url} alt={img.alt ?? ''} className="aspect-[4/5] w-full bg-cream object-cover" />
                    <div className="flex items-center justify-between px-2 py-1.5 text-xs">
                      <span className="flex gap-2">
                        <button disabled={i === 0} onClick={() => moveImage(i, -1)} className="disabled:opacity-30" aria-label="Move earlier">←</button>
                        <button disabled={i === product.images.length - 1} onClick={() => moveImage(i, 1)} className="disabled:opacity-30" aria-label="Move later">→</button>
                      </span>
                      <button className="text-bad" onClick={async () => { if (window.confirm('Delete this photo?')) { await adminApi.deleteImage(img.id); await load(); } }}>Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <Modal open={!!editingVariant} onClose={() => setEditingVariant(null)} title={editingVariant?.id ? 'Edit variant' : 'New variant'} wide
        footer={<><Button variant="ghost" onClick={() => setEditingVariant(null)}>Cancel</Button><Button type="submit" form="variant-form">Save variant</Button></>}>
        {editingVariant && (
          <form id="variant-form" onSubmit={saveVariant} className="space-y-4">
            {variantError && <Alert tone="error">{variantError}</Alert>}
            <VariantFields v={editingVariant.v} isNew={!editingVariant.id} onChange={(v) => setEditingVariant({ ...editingVariant, v })} />
          </form>
        )}
      </Modal>
    </div>
  );
}

export function CategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const load = () => adminApi.categories().then(setCategories);
  useEffect(() => { void load(); }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await adminApi.updateCategory(editing.id, { name: editing.name, shortName: editing.shortName, tagline: orNull(editing.tagline ?? ''), description: orNull(editing.description ?? ''), accentColor: editing.accentColor, isActive: editing.isActive, sortOrder: editing.sortOrder });
      toast('Category saved.');
      setEditing(null);
      void load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <div className="max-w-4xl">
      <Link to="/admin/products" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" /> Products</Link>
      <AdminHeader title="Categories" intro="The six shop collections. Names, copy and images can be edited; the collections themselves are fixed by the brand." />
      {!categories ? <Spinner /> : (
        <Table rows={categories} rowKey={(c) => c.id} onRowClick={setEditing} columns={[
          { key: 'n', header: 'Category', render: (c) => <span className="font-medium">{c.name}</span> },
          { key: 's', header: 'Menu label', render: (c) => c.shortName },
          { key: 'p', header: 'Products', align: 'right', render: (c) => c._count.products },
          { key: 'a', header: 'Status', render: (c) => c.isActive ? <Badge tone="sage">Live</Badge> : <Badge>Hidden</Badge> },
        ]} />
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit category" wide footer={<Button type="submit" form="cat-form">Save</Button>}>
        {editing && (
          <form id="cat-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <Input label="Menu label" value={editing.shortName} onChange={(e) => setEditing({ ...editing, shortName: e.target.value })} />
            <Input label="Tagline" value={editing.tagline ?? ''} onChange={(e) => setEditing({ ...editing, tagline: e.target.value })} className="sm:col-span-2" />
            <Textarea label="Description" value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="sm:col-span-2" />
            <Input label="Accent colour" type="color" value={editing.accentColor ?? '#EDE5D6'} onChange={(e) => setEditing({ ...editing, accentColor: e.target.value })} />
            <Input label="Sort order" type="number" value={editing.sortOrder} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })} />
            <Checkbox label="Live in the store" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
            <label className="text-sm sm:col-span-2">
              <span className="mb-1 block font-medium">Image</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { await adminApi.categoryImage(editing.id, f); toast('Image updated.'); void load(); } catch (err) { toast(errorMessage(err), 'error'); }
              }} />
            </label>
          </form>
        )}
      </Modal>
    </div>
  );
}
