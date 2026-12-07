import { useEffect, useState } from 'react';
import { wishlistApi } from '../services/store';
import { useWishlist } from '../context/WishlistContext';
import type { ProductCard } from '../types';
import { ProductGrid } from '../components/product/ProductCard';
import { ButtonLink } from '../components/ui/Button';
import { EmptyState, Spinner } from '../components/ui/Feedback';

export default function WishlistPage() {
  const { ids } = useWishlist();
  const [products, setProducts] = useState<ProductCard[] | null>(null);
  useEffect(() => {
    wishlistApi.get().then((r) => setProducts(r.products)).catch(() => setProducts([]));
  }, []);
  const visible = products?.filter((p) => ids.has(p.id)) ?? null;
  return (
    <div className="container-page pt-8">
      <h1 className="text-display-lg">Wishlist</h1>
      <div className="mt-8">
        {!visible ? <Spinner /> : visible.length === 0 ? (
          <EmptyState animation="empty-wishlist" title="Nothing saved yet" body="Tap the heart on any product to save it for later." action={<ButtonLink to="/shop">Browse the shop</ButtonLink>} />
        ) : <ProductGrid products={visible} />}
      </div>
    </div>
  );
}
