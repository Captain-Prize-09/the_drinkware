import { useEffect, useState } from 'react';
import { catalogApi } from '../services/store';
import type { Bundle } from '../types';
import { BundleCard } from './HomePage';
import { EmptyState, Spinner } from '../components/ui/Feedback';

export default function BundlesPage() {
  const [bundles, setBundles] = useState<Bundle[] | null>(null);
  useEffect(() => {
    catalogApi.bundles().then(setBundles).catch(() => setBundles([]));
  }, []);
  return (
    <div className="container-page pt-8">
      <h1 className="text-display-lg">Bundles</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">Sets put together for resumption, study weeks, the gym and gifting. Each one costs less than buying the pieces separately.</p>
      <div className="mt-10">
        {!bundles ? <Spinner /> : bundles.length === 0 ? <EmptyState title="No bundles right now" body="New sets are on the way. Check back soon." /> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{bundles.map((b) => <BundleCard key={b.id} bundle={b} />)}</div>
        )}
      </div>
    </div>
  );
}
