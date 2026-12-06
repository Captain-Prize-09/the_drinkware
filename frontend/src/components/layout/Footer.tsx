import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Logo } from './Logo';
import { CATEGORY_NAV } from './nav';
import { catalogApi } from '../../services/store';
import { errorMessage } from '../../services/api';
import { Button } from '../ui/Button';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ ok?: string; err?: string; busy?: boolean }>({});
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState({ busy: true });
    try {
      const r = await catalogApi.subscribe(email);
      setState({ ok: r.message });
      setEmail('');
    } catch (err) {
      setState({ err: errorMessage(err) });
    }
  };
  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <label htmlFor="newsletter" className="font-display text-lg font-semibold">Get Monday deals first</label>
      <p className="mt-1 text-sm text-ink-soft">One email a week with student deals and new drops. Unsubscribe any time.</p>
      <div className="mt-4 flex gap-2">
        <input id="newsletter" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@student.edu.ng"
          className="h-11 min-w-0 flex-1 rounded-xs border border-line bg-white px-3 text-[15px] focus:border-ink focus:outline-none" />
        <Button type="submit" variant="ink" loading={state.busy}>Subscribe</Button>
      </div>
      {state.ok && <p className="mt-2 text-sm text-ok" role="status">{state.ok}</p>}
      {state.err && <p className="mt-2 text-sm text-bad" role="alert">{state.err}</p>}
    </form>
  );
}

// Social profile links are business details: set them in frontend/.env (see .env.example).
const SOCIAL = [
  { label: 'Instagram', href: import.meta.env.VITE_INSTAGRAM_URL },
  { label: 'TikTok', href: import.meta.env.VITE_TIKTOK_URL },
  { label: 'X', href: import.meta.env.VITE_X_URL },
].filter((s): s is { label: string; href: string } => !!s.href);

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-cream/50">
      <div className="container-page grid gap-12 py-14 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-ink-soft">Bottles and cups for campus life. Student prices, delivered to hostels and halls across Nigeria.</p>
          {SOCIAL.length > 0 && (
            <p className="mt-6 text-sm text-ink-soft">
              Follow us:{' '}
              {SOCIAL.map((s, i) => <span key={s.label}>{i > 0 && ', '}<a className="link" href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}
            </p>
          )}
        </div>
        <div>
          <h2 className="text-sm font-semibold font-sans">Shop</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            {CATEGORY_NAV.map((c) => <li key={c.to}><Link to={c.to} className="hover:text-ink">{c.label}</Link></li>)}
            <li><Link to="/bundles" className="hover:text-ink">Bundles</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold font-sans">Help</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><Link to="/track-order" className="hover:text-ink">Track an order</Link></li>
            <li><Link to="/account/orders" className="hover:text-ink">Your orders</Link></li>
            <li><Link to="/delivery" className="hover:text-ink">Campus delivery</Link></li>
            <li><Link to="/deals" className="hover:text-ink">Student deals</Link></li>
          </ul>
        </div>
        <div className="md:col-span-1"><Newsletter /></div>
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-ink-mute sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} The Drinkware. Prices in Nigerian Naira (₦).</span>
          <span>Secure payments by Paystack</span>
        </div>
      </div>
    </footer>
  );
}
