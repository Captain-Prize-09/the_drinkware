import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BadgeCheck, Heart, Share2, Truck } from 'lucide-react';
import { catalogApi } from '../services/store';
import { errorMessage } from '../services/api';
import type { ProductDetail, Review, Variant } from '../types';
import { Alert, Spinner } from '../components/ui/Feedback';
import { Button } from '../components/ui/Button';
import { Price, QuantityStepper, Stars, ColorDot } from '../components/ui/Bits';
import { Textarea, Input } from '../components/ui/Form';
import { ProductGrid } from '../components/product/ProductCard';
import { Section } from '../components/product/Section';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/format';

function pickVariant(variants: Variant[], color: string | null, capacity: number | null, option: string | null) {
  return (
    variants.find((v) => v.colorName === color && v.capacityMl === capacity && v.optionLabel === option) ??
    variants.find((v) => v.colorName === color && v.capacityMl === capacity) ??
    variants.find((v) => v.colorName === color) ??
    variants[0]
  );
}

function Reviews({ product }: { product: ProductDetail }) {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<{ data: Review[]; meta: { total: number; page: number; totalPages: number }; distribution: Record<string, number> } | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ rating: 5, title: '', body: '' });
  const [files, setFiles] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = (p = page) => catalogApi.reviews(product.slug, p).then(setData).catch(() => undefined);
  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.slug, page]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set('rating', String(form.rating));
    if (form.title) fd.set('title', form.title);
    fd.set('body', form.body);
    Array.from(files ?? []).slice(0, 3).forEach((f) => fd.append('photos', f));
    try {
      await catalogApi.submitReview(product.slug, fd);
      toast('Thanks! Your review is live.');
      setOpen(false);
      setForm({ rating: 5, title: '', body: '' });
      setPage(1);
      void load(1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Reviews" intro={product.ratingCount ? `${product.ratingAvg.toFixed(1)} out of 5 from ${product.ratingCount} students` : 'No reviews yet — be the first.'}>
      <div className="grid gap-10 lg:grid-cols-[280px_1fr]">
        <div>
          {data && product.ratingCount > 0 && (
            <ul className="space-y-1.5 text-sm" aria-label="Rating breakdown">
              {[5, 4, 3, 2, 1].map((n) => {
                const count = data.distribution[n] ?? 0;
                const pct = product.ratingCount ? (count / product.ratingCount) * 100 : 0;
                return (
                  <li key={n} className="flex items-center gap-2">
                    <span className="w-10 tabular-nums">{n} star</span>
                    <span className="h-2 flex-1 rounded-full bg-cream"><span className="block h-2 rounded-full bg-ink" style={{ width: `${pct}%` }} /></span>
                    <span className="w-6 text-right text-ink-mute tabular-nums">{count}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-6">
            {user ? (
              <Button variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>Write a review</Button>
            ) : (
              <p className="text-sm text-ink-soft"><Link to={`/login?next=/product/${product.slug}`} className="link">Sign in</Link> to write a review. Reviews from customers who bought the product are marked “Verified purchase”.</p>
            )}
          </div>
        </div>
        <div>
          {open && (
            <form onSubmit={submit} className="mb-10 space-y-4 rounded-xs border border-line bg-white p-5">
              {error && <Alert tone="error">{error}</Alert>}
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Your rating</legend>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setForm({ ...form, rating: n })} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={form.rating === n}
                      className={`h-9 w-9 rounded-xs border text-sm font-semibold ${form.rating >= n ? 'border-ink bg-ink text-rice' : 'border-line bg-white'}`}>{n}</button>
                  ))}
                </div>
              </fieldset>
              <Input label="Title" optional value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <Textarea label="Review" required minLength={10} maxLength={2000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}
                hint="How do you use it? Does it keep drinks cold? Any leaks?" />
              <div>
                <label htmlFor="review-photos" className="mb-1.5 block text-sm font-medium">Photos <span className="font-normal text-ink-mute">(up to 3, JPEG/PNG/WebP)</span></label>
                <input id="review-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(e.target.files)} className="text-sm" />
              </div>
              <Button type="submit" loading={busy}>Post review</Button>
            </form>
          )}
          <ul className="divide-y divide-line">
            {data?.data.map((r) => (
              <li key={r.id} className="py-6 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars value={r.rating} />
                  {r.isVerifiedPurchase && <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok"><BadgeCheck className="h-3.5 w-3.5" /> Verified purchase</span>}
                </div>
                {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                <p className="mt-1 max-w-[70ch] text-ink-soft">{r.body}</p>
                {r.images.length > 0 && (
                  <div className="mt-3 flex gap-2">{r.images.map((src) => <img key={src} src={src} alt="Customer photo" loading="lazy" className="h-20 w-20 rounded-xs object-cover" />)}</div>
                )}
                <p className="mt-2 text-sm text-ink-mute">{r.author}{r.university ? `, ${r.university}` : ''} · {formatDate(r.createdAt)}</p>
              </li>
            ))}
          </ul>
          {data && data.meta.totalPages > 1 && (
            <div className="mt-4 flex gap-3 text-sm">
              <button className="link disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
              <button className="link disabled:opacity-40" disabled={page >= data.meta.totalPages} onClick={() => setPage(page + 1)}>Older</button>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

export default function ProductPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { add, busy } = useCart();
  const { ids, toggle } = useWishlist();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<number | null>(null);
  const [option, setOption] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);

  useEffect(() => {
    setProduct(null);
    setError(null);
    catalogApi.product(slug).then((p) => {
      setProduct(p);
      const first = p.variants.find((v) => v.available > 0) ?? p.variants[0];
      setColor(first?.colorName ?? null);
      setCapacity(first?.capacityMl ?? null);
      setOption(first?.optionLabel ?? null);
      setQty(1);
      setImageIndex(0);
      document.title = `${p.name} — The Drinkware`;
    }).catch((e) => setError(errorMessage(e, 'Product not found.')));
  }, [slug]);

  const variant = useMemo(() => (product ? pickVariant(product.variants, color, capacity, option) : undefined), [product, color, capacity, option]);

  // Show the photo of the selected colour when there is one.
  useEffect(() => {
    if (!product || !variant) return;
    const idx = product.images.findIndex((i) => i.variantId === variant.id || (i.alt ?? '').includes(variant.colorName ?? '§'));
    if (idx >= 0) setImageIndex(idx);
  }, [variant, product]);

  if (error) return <div className="container-page py-16"><Alert tone="error" title="Product unavailable">{error} <Link to="/shop" className="link">Browse the shop</Link></Alert></div>;
  if (!product || !variant) return <Spinner />;

  const colors = [...new Map(product.variants.filter((v) => v.colorName).map((v) => [v.colorName!, v.colorHex])).entries()];
  const capacities = [...new Set(product.variants.filter((v) => v.colorName === color).map((v) => v.capacityMl).filter((c): c is number => c !== null))].sort((a, b) => a - b);
  const options = [...new Set(product.variants.filter((v) => v.colorName === color && v.capacityMl === capacity).map((v) => v.optionLabel).filter((o): o is string => !!o))];
  const saved = ids.has(product.id);
  const soldOut = variant.available === 0;
  const image = product.images[imageIndex] ?? product.images[0];

  const addToBag = async (buyNow = false) => {
    const ok = await add({ variantId: variant.id, quantity: qty }, product.name);
    if (ok && buyNow) navigate('/checkout');
  };
  const share = async () => {
    const data = { title: product.name, text: `${product.name} on The Drinkware`, url: location.href };
    if (navigator.share) await navigator.share(data).catch(() => undefined);
    else {
      await navigator.clipboard?.writeText(location.href);
      toast('Link copied — share it with your friends');
    }
  };

  return (
    <>
      <div className="container-page pt-6">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-mute">
          <Link to="/shop" className="hover:text-ink">Shop</Link> / <Link to={`/shop/${product.category.slug}`} className="hover:text-ink">{product.category.shortName}</Link>
        </nav>
        <div className="mt-5 grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <div>
            <div className="aspect-square overflow-hidden rounded-xs bg-cream">
              {image && <img src={image.url} alt={image.alt ?? product.name} className="h-full w-full object-cover" />}
            </div>
            {product.images.length > 1 && (
              <ul className="mt-3 flex gap-2 overflow-x-auto">
                {product.images.map((img, i) => (
                  <li key={img.id}>
                    <button onClick={() => setImageIndex(i)} aria-label={`Show image ${i + 1}`} aria-current={i === imageIndex}
                      className={`block h-20 w-20 overflow-hidden rounded-xs bg-cream ${i === imageIndex ? 'outline-2 outline-ink' : 'opacity-75 hover:opacity-100'}`}>
                      <img src={img.url} alt="" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="lg:pt-2">
            {product.subType && <p className="text-sm text-ink-soft">{product.subType}</p>}
            <h1 className="mt-1 font-display text-2xl leading-tight font-semibold sm:text-[2rem]">{product.name}</h1>
            {product.ratingCount > 0 && <a href="#reviews" className="mt-2 inline-block"><Stars value={product.ratingAvg} count={product.ratingCount} /></a>}
            <div className="mt-4"><Price kobo={variant.priceKobo} compareAt={variant.compareAtKobo} size="lg" /></div>
            {product.isStudentDeal && product.dealEndsAt && (
              <p className="mt-2 text-sm font-medium text-zobo">Student deal — ends {formatDate(product.dealEndsAt)}</p>
            )}
            {product.shortDescription && <p className="mt-4 max-w-[52ch] text-ink-soft">{product.shortDescription}</p>}

            {colors.length > 0 && (
              <fieldset className="mt-6">
                <legend className="mb-2 text-sm"><span className="font-semibold">Colour:</span> {color}</legend>
                <div className="flex flex-wrap gap-2">
                  {colors.map(([name, hex]) => (
                    <button key={name} onClick={() => setColor(name)} aria-pressed={color === name} aria-label={name}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border ${color === name ? 'border-ink' : 'border-transparent hover:border-line'}`}>
                      <ColorDot hex={hex} name={name} size={28} />
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {capacities.length > 0 && (
              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold">Capacity</legend>
                <div className="flex flex-wrap gap-2">
                  {capacities.map((c) => (
                    <button key={c} onClick={() => setCapacity(c)} aria-pressed={capacity === c}
                      className={`h-10 rounded-xs border px-4 text-sm tabular-nums ${capacity === c ? 'border-ink bg-ink text-rice' : 'border-line bg-white hover:border-ink'}`}>
                      {c >= 1000 ? `${c / 1000}L` : `${c}ml`}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {options.length > 1 && (
              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold">Option</legend>
                <div className="flex flex-wrap gap-2">
                  {options.map((o) => (
                    <button key={o} onClick={() => setOption(o)} aria-pressed={option === o}
                      className={`h-10 rounded-xs border px-4 text-sm ${option === o ? 'border-ink bg-ink text-rice' : 'border-line bg-white'}`}>{o}</button>
                  ))}
                </div>
              </fieldset>
            )}

            <p className={`mt-5 text-sm font-medium ${soldOut ? 'text-bad' : variant.stockStatus === 'low_stock' ? 'text-warn' : 'text-ok'}`} role="status">
              {soldOut ? 'Sold out in this option' : variant.stockStatus === 'low_stock' ? `Only ${variant.available} left` : 'In stock'}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <QuantityStepper value={qty} onChange={setQty} max={Math.max(1, variant.available)} disabled={soldOut} />
              <Button size="lg" className="flex-1" onClick={() => addToBag(false)} disabled={soldOut} loading={busy}>Add to bag</Button>
            </div>
            <div className="mt-3 flex gap-3">
              <Button size="lg" variant="ink" className="flex-1" onClick={() => addToBag(true)} disabled={soldOut || busy}>Buy now</Button>
              <Button size="lg" variant="secondary" onClick={() => toggle(product.id, product.name)} aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}>
                <Heart className={`h-5 w-5 ${saved ? 'fill-zobo text-zobo' : ''}`} />
              </Button>
              <Button size="lg" variant="secondary" onClick={share} aria-label="Share"><Share2 className="h-5 w-5" /></Button>
            </div>

            <p className="mt-5 flex items-start gap-2 rounded-xs bg-cream/70 px-4 py-3 text-sm">
              <Truck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Delivered to your hostel, faculty or home. Fees and timing are shown at checkout for your campus.</span>
            </p>

            {product.attributes.length > 0 && (
              <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
                {product.attributes.map((a) => (
                  <div key={a.label} className="grid grid-cols-[130px_1fr] gap-4 py-2.5">
                    <dt className="text-ink-soft">{a.label}</dt>
                    <dd>{a.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-8">
              <h2 className="font-sans text-base font-semibold">About this {product.productType === 'BOTTLE' ? 'bottle' : product.productType === 'CUP' ? 'cup' : 'item'}</h2>
              <p className="mt-2 max-w-[62ch] whitespace-pre-line text-ink-soft">{product.description}</p>
            </div>
          </div>
        </div>
      </div>

      <div id="reviews"><Reviews product={product} /></div>

      {product.related.length > 0 && (
        <Section title="You might also like" link={{ to: `/shop/${product.category.slug}`, label: `More ${product.category.shortName}` }}>
          <ProductGrid products={product.related} />
        </Section>
      )}
    </>
  );
}
