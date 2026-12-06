import { useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { BarChart3, Boxes, ClipboardList, LayoutDashboard, LogOut, Megaphone, Menu, Package, Truck, Users, UserCog, X, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/ui/Feedback';
import { Logo } from '../components/layout/Logo';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, perm: 'dashboard.view', end: true },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList, perm: 'orders.view' },
  { to: '/admin/products', label: 'Products', icon: Package, perm: 'products.manage' },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory.manage' },
  { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers.view' },
  { to: '/admin/marketing', label: 'Marketing', icon: Megaphone, perm: 'marketing.manage' },
  { to: '/admin/delivery', label: 'Delivery', icon: Truck, perm: 'delivery.configure' },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3, perm: 'dashboard.view' },
  { to: '/admin/staff', label: 'Staff', icon: UserCog, perm: 'staff.manage' },
];
const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrator', INVENTORY_MANAGER: 'Inventory manager', ORDER_MANAGER: 'Order manager' };

export function AdminLayout() {
  const { user, loading, can, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role === 'CUSTOMER') return <Navigate to="/account" replace />;

  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {NAV.filter((n) => can(n.perm)).map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-sm px-3 py-2 text-sm ${isActive ? 'bg-ink font-semibold text-rice' : 'text-ink-soft hover:bg-cream'}`}>
          <n.icon className="h-4 w-4" aria-hidden /> {n.label}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="mt-auto space-y-1 border-t border-line pt-4 text-sm">
      <p className="px-3 font-medium">{user.firstName} {user.lastName}</p>
      <p className="px-3 text-xs text-ink-mute">{ROLE_LABEL[user.role]}</p>
      <Link to="/" className="flex items-center gap-3 rounded-sm px-3 py-2 text-ink-soft hover:bg-cream"><Store className="h-4 w-4" /> View store</Link>
      <button onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-sm px-3 py-2 text-ink-soft hover:bg-cream"><LogOut className="h-4 w-4" /> Sign out</button>
    </div>
  );

  return (
    <div className="min-h-screen bg-rice lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white/60 px-3 py-5 lg:flex">
        <div className="mb-6 px-3"><Logo /><p className="mt-1 text-xs text-ink-mute">Store admin</p></div>
        {nav}
        {footer}
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-rice/95 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button onClick={() => setOpen(true)} aria-label="Open admin menu" className="rounded-sm p-2 hover:bg-cream"><Menu className="h-5 w-5" /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-rice px-3 py-5">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="mb-4 self-end rounded-sm p-2 hover:bg-cream"><X className="h-5 w-5" /></button>
            {nav}
            {footer}
          </div>
        </div>
      )}
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

/** Page header used by every admin screen. */
export function AdminHeader({ title, intro, actions }: { title: string; intro?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold">{title}</h1>
        {intro && <p className="mt-1 text-sm text-ink-soft">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function NoAccess() {
  return <div className="py-16 text-center text-ink-soft">Your role doesn't have access to this section. Ask an administrator if you need it.</div>;
}

export function RequirePermission({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  return can(perm) ? <>{children}</> : <NoAccess />;
}
