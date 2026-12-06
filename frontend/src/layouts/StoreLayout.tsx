import { useEffect, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router';
import { AnnouncementBar } from '../components/layout/AnnouncementBar';
import { Header } from '../components/layout/Header';
import { Footer } from '../components/layout/Footer';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/ui/Feedback';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

export function StoreLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded-sm bg-ink px-4 py-2 text-rice focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <AnnouncementBar />
      <Header />
      <main id="main" className="flex-1 pb-24">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

/** Client-side gate for convenience only; every protected API route is enforced by the server. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}

const ACCOUNT_NAV = [
  { to: '/account', label: 'Overview', end: true },
  { to: '/account/orders', label: 'Orders' },
  { to: '/account/addresses', label: 'Addresses' },
  { to: '/wishlist', label: 'Wishlist' },
  { to: '/account/settings', label: 'Settings' },
];

export function AccountLayout() {
  return (
    <RequireAuth>
      <div className="container-page grid gap-8 pt-8 lg:grid-cols-[200px_1fr] lg:gap-12">
        <nav aria-label="Account" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
          {ACCOUNT_NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `shrink-0 rounded-sm px-3 py-2 text-sm ${isActive ? 'bg-ink font-semibold text-rice' : 'text-ink-soft hover:bg-cream'}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="min-w-0"><Outlet /></div>
      </div>
    </RequireAuth>
  );
}
