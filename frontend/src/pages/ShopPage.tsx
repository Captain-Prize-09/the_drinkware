import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { SlidersHorizontal, X } from 'lucide-react';
import { catalogApi, type Facets } from '../services/store';
import { errorMessage } from '../services/api';
import type { Category, Paged, ProductCard } from '../types';
import { ProductGrid } from '../components/product/ProductCard';
import { Alert, EmptyState, Spinner } from '../components/ui/Feedback';
import { Pagination } from '../components/ui/Table';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { ColorDot, Measure } from '../components/ui/Bits';
import { plural } from '../utils/format';

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
];
const CAPACITY_BANDS = [
  { value: '50-450', label: 'Up to 450ml' },
  { value: '451-750', label: '450–750ml' },
  { value: '751-1200', label: '750ml–1.2L' },
  { value: '1201-5000', label: 'Over 1.2L' },
];
const PRICE_BANDS = [
  { min: '', max: '3000', label: 'Under ₦3,000' },
  { min: '3000', max: '6000', label: '₦3,000–₦6,000' },
  { min: '6000', max: '12000', label: '₦6,000–₦12,000' },
  { min: '12000', max: '', label: 'Over ₦12,000' },
];

function toggleList(params: URLSearchParams, key: string, value: string) {
  const list = (params.get(key) ?? '').split(',').filter(Boolean);
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  if (next.length) params.set(key, next.join(','));
  else params.delete(key);
}

function Filters({ facets, params, setParams }: { facets: Facets | null; params: URLSearchParams; setParams: (p: URLSearchParams) => void }) {
  const update = (fn: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(params);
    fn(p);
    p.delete('page');
    setParams(p);
  };
  const has = (key: string, v: string) => (params.get(key) ?? '').split(',').includes(v);
  const group = 'border-b border-line py-5 first:pt-0';
  const legend = 'mb-3 text-sm font-semibold';
  return (
    <div className="text-sm">
      <fieldset className={group}>
        <legend className={legend}>Availability</legend>
        <label className="flex cursor-pointer items-center gap-2.5">
          <input type="checkbox" className="h-4 w-4 accent-zobo" checked={params.get('inStock') === 'true'}
            onChange={(e) => update((p) => (e.target.checked ? p.set('inStock', 'true') : p.delete('inStock')))} />
          In stock only
        </label>
      </fieldset>
      <fieldset className={group}>
        <legend className={legend}>Price</legend>
        <div className="space-y-2">
          {PRICE_BANDS.map((b) => {
            const active = (params.get('minPrice') ?? '') === b.min && (params.get('maxPrice') ?? '') === b.max;
            return (
              <label key={b.label} className="flex cursor-pointer items-center gap-2.5">
                <input type="radio" name="price" className="h-4 w-4 accent-zobo" checked={active}
                  onChange={() => update((p) => { b.min ? p.set('minPrice', b.min) : p.delete('minPrice'); b.max ? p.set('maxPrice', b.max) : p.delete('maxPrice'); })} />
                {b.label}
              </label>
            );
          })}
          {(params.get('minPrice') || params.get('maxPrice')) && (
            <button className="link text-ink-soft" onClick={() => update((p) => { p.delete('minPrice'); p.delete('maxPrice'); })}>Any price</button>
          )}
        </div>
      </fieldset>
      {facets && facets.colors.length > 0 && (
        <fieldset className={group}>
          <legend className={legend}>Colour</legend>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => {
              const on = has('color', c.name);
              return (
                <button key={c.name} type="button" aria-pressed={on} onClick={() => update((p) => toggleList(p, 'color', c.name))}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${on ? 'border-ink bg-ink text-rice' : 'border-line bg-white hover:border-ink'}`}>
                  <ColorDot hex={c.hex} name={c.name} size={11} /> {c.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <fieldset className={group}>
        <legend className={legend}>Capacity</legend>
        <div className="space-y-2">
          {CAPACITY_BANDS.map((b) => (
            <label key={b.value} className="flex cursor-pointer items-center gap-2.5">
              <input type="checkbox" className="h-4 w-4 accent-zobo" checked={has('capacity', b.value)} onChange={() => update((p) => toggleList(p, 'capacity', b.value))} />
              {b.label}
            </label>
          ))}
        </div>
      </fieldset>
      {facets && facets.materials.length > 0 && (
        <fieldset className={group}>
          <legend className={legend}>Material</legend>
          <div className="space-y-2">
            {facets.materials.map((m) => (
              <label key={m} className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" className="h-4 w-4 accent-zobo" checked={has('material', m)} onChange={() => update((p) => toggleList(p, 'material', m))} />
                {m}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export default function ShopPage({ deals = false }: { deals?: boolean }) {
  const { category: categorySlug } = useParams();
  const [params, setParams] = useSearchParams();
  const [category, setCategory] = useState<Category | null>(null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [result, setResult] = useState<Paged<ProductCard> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setCategory(null);
    if (categorySlug) catalogApi.category(categorySlug).then(setCategory).catch(() => setError('That collection does not exist.'));
    catalogApi.facets(categorySlug).then(setFacets).catch(() => undefined);
  }, [categorySlug]);

  const query = useMemo(() => {
    const p = new URLSearchParams(params);
    if (categorySlug) p.set('category', categorySlug);
    if (deals) p.set('deal', 'true');
    if (!p.get('sort')) p.set('sort', deals ? 'popular' : 'newest');
    return p;
  }, [params, categorySlug, deals]);

  useEffect(() => {
    setResult(null);
    setError(null);
    catalogApi.products(query).then(setResult).catch((e) => setError(errorMessage(e)));
    window.scrollTo({ top: 0 });
  }, [query]);

  const q = params.get('q');
  const title = deals ? 'Student deals' : category?.name ?? (q ? `Results for “${q}”` : 'Shop all');
  const intro = deals ? 'Discounted bottles and cups, refreshed every Monday.' : category?.description ?? (q ? null : 'Every bottle, cup and tumbler we sell.');
  const activeFilters = ['inStock', 'minPrice', 'maxPrice', 'color', 'capacity', 'material'].filter((k) => params.get(k)).length;
  const clear = () => setParams(q ? new URLSearchParams({ q }) : new URLSearchParams());

  return (
    <div className="container-page pt-8">
      <div className="flex gap-3">
        <Measure className="h-14 shrink-0" />
        <div>
          <h1 className="text-display-lg">{title}</h1>
          {intro && <p className="mt-2 max-w-2xl text-ink-soft">{intro}</p>}
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-y border-line py-3">
        <Button variant="secondary" size="sm" className="lg:hidden" icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setFiltersOpen(true)}>
          Filters{activeFilters ? ` (${activeFilters})` : ''}
        </Button>
        <p className="hidden text-sm text-ink-soft lg:block" aria-live="polite">{result ? plural(result.meta.total, 'product') : ' '}</p>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-soft">Sort</span>
          <select value={query.get('sort') ?? 'newest'} onChange={(e) => { const p = new URLSearchParams(params); p.set('sort', e.target.value); p.delete('page'); setParams(p); }}
            className="h-9 rounded-xs border border-line bg-white px-2 text-sm">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[230px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          <Filters facets={facets} params={params} setParams={setParams} />
          {activeFilters > 0 && <button className="link mt-4 text-sm" onClick={clear}>Clear all filters</button>}
        </aside>
        <div>
          {error && <Alert tone="error">{error}</Alert>}
          {!result && !error && <Spinner label="Loading products" />}
          {result && result.data.length === 0 && (
            <EmptyState title="Nothing matches those filters" body="Try removing a filter or searching for something broader, like “bottle” or “glass”."
              action={<Button variant="secondary" onClick={clear}>Clear filters</Button>} />
          )}
          {result && result.data.length > 0 && (
            <>
              <ProductGrid products={result.data} />
              <Pagination page={result.meta.page} totalPages={result.meta.totalPages}
                onChange={(n) => { const p = new URLSearchParams(params); p.set('page', String(n)); setParams(p); }} />
            </>
          )}
        </div>
      </div>

      <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters"
        footer={<>
          {activeFilters > 0 && <Button variant="ghost" onClick={clear} icon={<X className="h-4 w-4" />}>Clear</Button>}
          <Button onClick={() => setFiltersOpen(false)}>Show {result ? plural(result.meta.total, 'product') : 'products'}</Button>
        </>}>
        <Filters facets={facets} params={params} setParams={setParams} />
      </Modal>
    </div>
  );
}
