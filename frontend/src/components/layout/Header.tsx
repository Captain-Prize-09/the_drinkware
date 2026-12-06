import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { MAIN_NAV } from './nav';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';

function SearchBox({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const navigate = useNavigate();
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/shop?q=${encodeURIComponent(term)}` : '/shop');
    onDone?.();
  };
  return (
    <form onSubmit={submit} role="search" className="relative w-full">
      <label htmlFor="site-search" className="sr-only">Search products</label>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
      <input
        id="site-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus}
        placeholder="Search bottles, glass cans, tumblers…"
        className="h-10 w-full rounded-xs border border-line bg-white pr-3 pl-9 text-sm placeholder:text-ink-mute focus:border-ink focus:outline-none"
      />
    </form>
  );
}

const IconLink = ({ to, label, count, children }: { to: string; label: string; count?: number; children: ReactNode }) => (
  <Link to={to} className="relative flex h-10 w-10 items-center justify-center rounded-xs hover:bg-cream" aria-label={count ? `${label} (${count})` : label}>
    {children}
    {!!count && (
      <span className="absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-zobo px-1 text-[11px] font-bold text-white tabular-nums">{count}</span>
    )}
  </Link>
);

export function Header() {
  const { cart } = useCart();
  const { user } = useAuth();
  const { ids } = useWishlist();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
  }, [menuOpen]);

  const staff = user && user.role !== 'CUSTOMER';
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-rice/95 backdrop-blur supports-[backdrop-filter]:bg-rice/85">
      <div className="container-page flex h-16 items-center gap-3">
        <button className="-ml-2 flex h-10 w-10 items-center justify-center rounded-xs hover:bg-cream lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
          <Menu className="h-5 w-5" />
        </button>
        <Logo />
        <div className="mx-6 hidden max-w-md flex-1 md:block"><SearchBox /></div>
        <div className="ml-auto flex items-center">
          <button className="flex h-10 w-10 items-center justify-center rounded-xs hover:bg-cream md:hidden" onClick={() => setSearchOpen((s) => !s)} aria-label="Search" aria-expanded={searchOpen}>
            <Search className="h-5 w-5" />
          </button>
          {staff && <Link to="/admin" className="mr-2 hidden rounded-xs px-2 py-1 text-sm font-medium hover:bg-cream sm:block">Dashboard</Link>}
          <IconLink to={user ? '/account' : '/login'} label={user ? 'Your account' : 'Sign in'}><User className="h-5 w-5" /></IconLink>
          <IconLink to="/wishlist" label="Wishlist" count={ids.size}><Heart className="h-5 w-5" /></IconLink>
          <IconLink to="/cart" label="Shopping bag" count={cart.itemCount}><ShoppingBag className="h-5 w-5" /></IconLink>
        </div>
      </div>
      {searchOpen && <div className="container-page pb-3 md:hidden"><SearchBox autoFocus onDone={() => setSearchOpen(false)} /></div>}

      <nav className="hidden border-t border-line lg:block" aria-label="Main">
        <ul className="container-page flex h-11 items-center gap-6 overflow-x-auto text-[14px]">
          {MAIN_NAV.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.to === '/' || n.to === '/shop'}
                className={({ isActive }) => `whitespace-nowrap py-3 ${isActive ? 'font-semibold text-ink shadow-[inset_0_-2px_0_var(--color-zobo)]' : 'text-ink-soft hover:text-ink'} ${n.to === '/deals' ? 'text-zobo' : ''}`}>
                {n.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-ink/40" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-rice">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <Logo />
              <button className="flex h-10 w-10 items-center justify-center rounded-xs hover:bg-cream" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <ul className="flex-1 overflow-y-auto px-2 py-3">
              {MAIN_NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} end={n.to === '/' || n.to === '/shop'}
                    className={({ isActive }) => `flex items-center justify-between rounded-xs px-3 py-3 text-[15px] ${isActive ? 'bg-cream font-semibold' : ''} ${n.to === '/deals' ? 'text-zobo' : ''}`}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
              <li className="mt-2 border-t border-line pt-2">
                <Link to="/bundles" className="block rounded-xs px-3 py-3 text-[15px]">Bundles</Link>
                <Link to="/track-order" className="block rounded-xs px-3 py-3 text-[15px]">Track an order</Link>
                {staff && <Link to="/admin" className="block rounded-xs px-3 py-3 text-[15px]">Dashboard</Link>}
              </li>
            </ul>
            <div className="border-t border-line p-4 text-sm text-ink-soft">
              {user ? <>Signed in as <span className="font-medium text-ink">{user.firstName}</span></> : <Link to="/login" className="link">Sign in or create an account</Link>}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
