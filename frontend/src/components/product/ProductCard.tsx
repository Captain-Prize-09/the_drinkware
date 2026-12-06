import { Link } from 'react-router';
import { Heart, Plus } from 'lucide-react';
import type { ProductCard as Card } from '../../types';
import { Price, ColorDot } from '../ui/Bits';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import { useNavigate } from 'react-router';

export function ProductCard({ product }: { product: Card }) {
  const { ids, toggle } = useWishlist();
  const { add, busy } = useCart();
  const navigate = useNavigate();
  const saved = ids.has(product.id);
  const img = product.images[0];

  const quickAdd = async () => {
    // Products with several options go to the detail page so the customer picks one.
    if (product.variantCount > 1 || !product.defaultVariantId) return navigate(`/product/${product.slug}`);
    await add({ variantId: product.defaultVariantId }, product.name);
  };

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xs bg-cream">
        <Link to={`/product/${product.slug}`} tabIndex={-1} aria-hidden>
          {img ? (
            <img src={img.url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : (
            <div className="h-full w-full" />
          )}
        </Link>
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {product.discountPercent > 0 && <span className="rounded-xs bg-zobo px-1.5 py-0.5 text-xs font-bold text-white">−{product.discountPercent}%</span>}
          {product.isStudentDeal && <span className="rounded-xs bg-butter px-1.5 py-0.5 text-xs font-semibold text-ink">Student deal</span>}
          {!product.inStock && <span className="rounded-xs bg-ink px-1.5 py-0.5 text-xs font-semibold text-rice">Sold out</span>}
        </div>
        <button
          onClick={() => toggle(product.id, product.name)}
          className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-rice/90 hover:bg-rice"
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={saved}
        >
          <Heart className={`h-4 w-4 ${saved ? 'fill-zobo text-zobo' : ''}`} />
        </button>
        <button
          onClick={quickAdd}
          disabled={!product.inStock || busy}
          className="absolute right-2 bottom-2 flex h-9 items-center gap-1 rounded-md bg-ink px-3 text-sm font-medium text-rice hover:bg-black disabled:hidden"
          aria-label={product.variantCount > 1 ? `Choose options for ${product.name}` : `Add ${product.name} to bag`}
        >
          <Plus className="h-4 w-4" aria-hidden /> {product.variantCount > 1 ? 'Options' : 'Add'}
        </button>
      </div>
      <div className="mt-3 flex flex-1 flex-col gap-1">
        <h3 className="text-[15px] leading-snug font-medium">
          <Link to={`/product/${product.slug}`} className="hover:underline">{product.name}</Link>
        </h3>
        <Price kobo={product.priceKobo} compareAt={product.compareAtKobo} />
        {product.colors.length > 0 && (
          <div className="mt-1 flex items-center gap-1.5" aria-label={`Colours: ${product.colors.map((c) => c.name).join(', ')}`}>
            {product.colors.slice(0, 5).map((c) => <ColorDot key={c.name} hex={c.hex} name={c.name} size={12} />)}
            {product.colors.length > 5 && <span className="text-xs text-ink-mute">+{product.colors.length - 5}</span>}
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: Card[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}
