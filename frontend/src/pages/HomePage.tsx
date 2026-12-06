import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { catalogApi, type HomeData } from '../services/store';
import { errorMessage } from '../services/api';
import { ProductGrid } from '../components/product/ProductCard';
import { Section } from '../components/product/Section';
import { ButtonLink, Button } from '../components/ui/Button';
import { Alert, Spinner } from '../components/ui/Feedback';
import { Stars } from '../components/ui/Bits';
import { useCart } from '../context/CartContext';
import { naira } from '../utils/format';
import type { Bundle } from '../types';

const HOURS = ['8AM', '10AM', '12PM', '2PM', '4PM', '6PM'];
const toneBg: Record<string, string> = {
  cream: 'bg-cream', lilac: 'bg-lilac', sage: 'bg-sage', butter: 'bg-butter', sky: 'bg-sky', coral: 'bg-zobo-tint', charcoal: 'bg-ink text-rice',
};

/** The hero pairs the headline with the time-marker scale from our best-selling bottle. */
function Hero({ data }: { data: HomeData }) {
  const hero = data.banners.find((b) => b.placement === 'home_hero');
  return (
    <section className="container-page pt-8 sm:pt-12">
      <div className="grid items-stretch gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <div className="flex gap-5 sm:gap-8">
          {/* Fill ruler: hourly markers with a level that reads like a bottle being drunk through the day. */}
          <div className="relative hidden w-14 shrink-0 sm:block" aria-hidden>
            <div className="absolute inset-y-0 left-0 w-3 rounded-full bg-cream">
              <div className="absolute inset-x-0 bottom-0 h-[62%] rounded-full bg-zobo" />
            </div>
            <ul className="absolute inset-y-2 left-5 flex flex-col justify-between text-[11px] font-semibold text-ink-soft tabular-nums">
              {HOURS.map((h) => <li key={h}>{h}</li>)}
            </ul>
          </div>
          <div className="flex flex-col justify-center py-4 lg:py-12">
            <h1 className="text-display-xl max-w-[14ch]">{hero?.title ?? 'Hydration, but make it aesthetic.'}</h1>
            <p className="mt-5 max-w-[46ch] text-lg text-ink-soft">
              {hero?.subtitle ?? 'Bottles and cups designed for campus life — delivered to your hostel.'}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={hero?.ctaHref ?? '/shop'} size="lg">{hero?.ctaLabel ?? 'Shop the collection'}</ButtonLink>
              <ButtonLink to="/deals" variant="secondary" size="lg">Student deals</ButtonLink>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
              <div><dt className="text-ink-mute">Hostel delivery</dt><dd className="font-semibold">from ₦700</dd></div>
              <div><dt className="text-ink-mute">Bottles from</dt><dd className="font-semibold">₦1,800</dd></div>
              <div><dt className="text-ink-mute">Pay with</dt><dd className="font-semibold">Card, transfer, USSD</dd></div>
            </dl>
          </div>
        </div>
        {hero?.imageUrl && (
          <div className="overflow-hidden rounded-xs bg-cream">
            <img src={hero.imageUrl} alt="Time-marker bottle, glass can and insulated tumbler" className="h-full max-h-[540px] w-full object-cover" />
          </div>
        )}
      </div>
    </section>
  );
}

function Categories({ data }: { data: HomeData }) {
  return (
    <Section title="Shop by what you drink from" intro="Six collections, each built around how students actually use them.">
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {data.categories.map((c) => (
          <li key={c.id}>
            <Link to={`/shop/${c.slug}`} className="group block overflow-hidden rounded-xs" style={{ background: `${c.accentColor ?? '#EDE5D6'}55` }}>
              <div className="aspect-[5/4] overflow-hidden sm:aspect-[16/10]">
                {c.imageUrl && <img src={c.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
              </div>
              <div className="flex items-end justify-between gap-3 p-3 sm:p-4">
                <div>
                  <h3 className="font-display text-[15px] font-semibold sm:text-lg">{c.shortName}</h3>
                  <p className="mt-1 hidden text-sm text-ink-soft sm:block">{c.tagline}</p>
                </div>
                <span className="shrink-0 text-xs text-ink-soft tabular-nums">{c.productCount} items</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function BundleCard({ bundle }: { bundle: Bundle }) {
  const { add, busy } = useCart();
  const saving = bundle.compareAtKobo ? bundle.compareAtKobo - bundle.priceKobo : 0;
  return (
    <article className="flex flex-col overflow-hidden rounded-xs border border-line bg-white">
      {bundle.imageUrl && <img src={bundle.imageUrl} alt="" loading="lazy" className="aspect-[3/2] w-full bg-cream object-cover" />}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-base font-semibold">{bundle.name}</h3>
        <p className="mt-1 text-sm text-ink-soft">{bundle.description}</p>
        <ul className="mt-3 space-y-1 text-sm">
          {bundle.items.map((i, k) => <li key={k}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.name}{i.label ? <span className="text-ink-mute"> ({i.label})</span> : null}</li>)}
        </ul>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="font-display text-lg font-semibold">{naira(bundle.priceKobo)}</p>
            {saving > 0 && <p className="text-sm text-zobo">You save {naira(saving)}</p>}
          </div>
          <Button size="sm" variant="ink" disabled={busy} onClick={() => add({ bundleId: bundle.id }, bundle.name)}>Add bundle</Button>
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    catalogApi.home().then(setData).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <div className="container-page py-16"><Alert tone="error" title="We couldn't load the store">{error}</Alert></div>;
  if (!data) return <Spinner />;
  const mid = data.banners.find((b) => b.placement === 'home_mid');

  return (
    <>
      <Hero data={data} />
      <Categories data={data} />

      {data.trending.length > 0 && (
        <Section title="Trending on campus" intro="What students are buying this week." link={{ to: '/shop?sort=popular', label: 'See all' }}>
          <ProductGrid products={data.trending.slice(0, 4)} />
        </Section>
      )}

      {data.studentDeals.length > 0 && (
        <div className="mt-20 bg-zobo-tint py-14">
          <Section title="Student deals" intro="Fresh discounts every Monday, while stock lasts." link={{ to: '/deals', label: 'All deals' }} className="!mt-0">
            <ProductGrid products={data.studentDeals.slice(0, 4)} />
          </Section>
        </div>
      )}

      {data.bestSellers.length > 0 && (
        <Section title="Best sellers" link={{ to: '/shop?sort=popular', label: 'See all' }}>
          <ProductGrid products={data.bestSellers.slice(0, 8)} />
        </Section>
      )}

      {data.bundles.length > 0 && (
        <Section title="Bundles" intro="Ready-made sets for every kind of student — cheaper than buying separately." link={{ to: '/bundles', label: 'All bundles' }}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.bundles.slice(0, 4).map((b) => <BundleCard key={b.id} bundle={b} />)}
          </div>
        </Section>
      )}

      {mid && (
        <section className="container-page mt-20">
          <div className={`grid overflow-hidden rounded-xs md:grid-cols-2 ${toneBg[mid.tone] ?? 'bg-cream'}`}>
            <div className="flex flex-col justify-center p-8 sm:p-12">
              <h2 className="text-display-lg">{mid.title}</h2>
              {mid.subtitle && <p className="mt-3 max-w-md text-ink-soft">{mid.subtitle}</p>}
              {mid.ctaHref && <ButtonLink to={mid.ctaHref} variant="ink" className="mt-6 self-start">{mid.ctaLabel ?? 'Shop now'}</ButtonLink>}
            </div>
            {mid.imageUrl && <img src={mid.imageUrl} alt="" loading="lazy" className="h-full max-h-80 w-full object-cover" />}
          </div>
        </section>
      )}

      {data.featured.length > 0 && (
        <Section title="Featured picks" intro="Hand-picked by the team.">
          <ProductGrid products={data.featured.slice(0, 4)} />
        </Section>
      )}

      {data.newArrivals.length > 0 && (
        <Section title="New arrivals" link={{ to: '/shop?sort=newest', label: 'See all' }}>
          <ProductGrid products={data.newArrivals.slice(0, 4)} />
        </Section>
      )}

      {data.testimonials.length > 0 && (
        <Section title="From students like you">
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {data.testimonials.map((t) => (
              <li key={t.id} className="flex flex-col rounded-xs bg-cream/70 p-5">
                <Stars value={t.rating} />
                <blockquote className="mt-3 flex-1 text-[15px]">“{t.quote}”</blockquote>
                <p className="mt-4 text-sm font-semibold">{t.name}{t.university && <span className="font-normal text-ink-soft">, {t.university}</span>}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
