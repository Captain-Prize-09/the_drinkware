import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Lock } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { accountApi, checkoutApi, deliveryApi } from '../services/store';
import { errorMessage, fieldErrors } from '../services/api';
import type { Address, DeliveryZone, Totals, University } from '../types';
import { Input, Select, Textarea, Checkbox } from '../components/ui/Form';
import { Button, ButtonLink } from '../components/ui/Button';
import { Alert, EmptyState, Spinner } from '../components/ui/Feedback';
import { OrderSummaryRows } from './CartPage';
import { NIGERIAN_STATES, naira } from '../utils/format';

type Mode = 'campus' | 'home';
const ZONE_LABEL: Record<DeliveryZone['type'], string> = {
  HOSTEL: 'Hostel', FACULTY: 'Faculty pickup', CAMPUS: 'Campus pickup', RESIDENTIAL_AREA: 'Off-campus area', STANDARD: 'Doorstep',
};

export const GUEST_ORDERS_KEY = 'dw_guest_orders';

export default function CheckoutPage() {
  const { cart, loading, reload } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [universities, setUniversities] = useState<University[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [mode, setMode] = useState<Mode>('campus');
  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', universityId: '', campusId: '',
    hostel: '', instructions: '', deliveryZoneId: '', saveAddress: true,
  });
  const [totals, setTotals] = useState<Totals | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    deliveryApi.universities().then(setUniversities).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, fullName: f.fullName || `${user.firstName} ${user.lastName}`, email: f.email || user.email, phone: f.phone || user.phone || '', universityId: f.universityId || user.universityId || '' }));
    accountApi.addresses().then(setAddresses).catch(() => undefined);
  }, [user]);

  const university = universities.find((u) => u.id === form.universityId);
  useEffect(() => {
    if (university) setForm((f) => ({ ...f, state: university.state, city: f.city || university.city }));
  }, [university]);

  // Load the delivery options that apply to the chosen destination.
  useEffect(() => {
    const params = mode === 'campus' ? { universityId: form.universityId || undefined, campusId: form.campusId || undefined } : { state: form.state || undefined, city: form.city || undefined };
    if ((mode === 'campus' && !form.universityId) || (mode === 'home' && !form.state)) {
      setZones([]);
      return;
    }
    deliveryApi.zones(params).then((z) => {
      setZones(z);
      setForm((f) => ({ ...f, deliveryZoneId: z.some((x) => x.id === f.deliveryZoneId) ? f.deliveryZoneId : '' }));
    }).catch(() => setZones([]));
  }, [mode, form.universityId, form.campusId, form.state, form.city]);

  useEffect(() => {
    checkoutApi.quote({ deliveryZoneId: form.deliveryZoneId || undefined, email: form.email.includes('@') ? form.email : undefined })
      .then((q) => setTotals(q.totals)).catch(() => undefined);
  }, [form.deliveryZoneId, form.email, cart.totals.subtotalKobo]);

  const useAddress = (a: Address) => {
    setMode(a.universityId ? 'campus' : 'home');
    setForm((f) => ({
      ...f, fullName: a.fullName, phone: a.phone, addressLine1: a.line1, addressLine2: a.line2 ?? '', city: a.city, state: a.state,
      universityId: a.universityId ?? '', campusId: a.campusId ?? '', hostel: a.hostel ?? '', instructions: a.instructions ?? '', deliveryZoneId: a.deliveryZoneId ?? '', saveAddress: false,
    }));
  };

  const zone = zones.find((z) => z.id === form.deliveryZoneId);
  const blocked = useMemo(() => cart.items.filter((i) => !i.purchasable), [cart.items]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setError(null);
    if (!form.deliveryZoneId) {
      setErrors({ deliveryZoneId: 'Choose a delivery option.' });
      return;
    }
    setPlacing(true);
    try {
      const body: Record<string, unknown> = {
        fullName: form.fullName, email: form.email, phone: form.phone, addressLine1: form.addressLine1,
        addressLine2: form.addressLine2 || undefined, city: form.city, state: form.state,
        universityId: mode === 'campus' ? form.universityId || null : null, campusId: mode === 'campus' ? form.campusId || null : null,
        hostel: form.hostel || undefined, instructions: form.instructions || undefined, deliveryZoneId: form.deliveryZoneId,
        saveAddress: !!user && form.saveAddress,
      };
      const result = await checkoutApi.place(body);
      if (result.guestToken) {
        const saved = JSON.parse(localStorage.getItem(GUEST_ORDERS_KEY) ?? '{}');
        saved[result.order.orderNumber] = result.guestToken;
        localStorage.setItem(GUEST_ORDERS_KEY, JSON.stringify(saved));
      }
      sessionStorage.setItem('dw_last_order', result.order.orderNumber);
      await reload();
      if (result.payment) {
        window.location.assign(result.payment.authorizationUrl); // Paystack hosted checkout
      } else {
        navigate(`/order/${result.order.orderNumber}?payment=failed&message=${encodeURIComponent(result.paymentError ?? '')}`);
      }
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      void reload();
      setPlacing(false);
    }
  };

  if (loading) return <Spinner />;
  if (!cart.items.length) {
    return <div className="container-page py-10"><EmptyState title="Your bag is empty" body="Add something to your bag before checking out." action={<ButtonLink to="/shop">Browse the shop</ButtonLink>} /></div>;
  }

  return (
    <div className="container-page pt-8">
      <h1 className="text-display-lg">Checkout</h1>
      {!user && <p className="mt-2 text-sm text-ink-soft">Checking out as a guest. <Link to="/login?next=/checkout" className="link">Sign in</Link> to use saved addresses and track orders in your account.</p>}

      <form onSubmit={submit} className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]" noValidate>
        <div className="space-y-10">
          {error && <Alert tone="error">{error}</Alert>}
          {blocked.length > 0 && <Alert tone="warning" title="Some items are unavailable">Return to your <Link to="/cart" className="link">bag</Link> to update them.</Alert>}

          <section aria-labelledby="contact-h">
            <h2 id="contact-h" className="text-display-md">Contact</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input label="Full name" autoComplete="name" required value={form.fullName} onChange={set('fullName')} error={errors.fullName} className="sm:col-span-2" />
              <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} hint="We'll send your receipt and tracking link here." />
              <Input label="Phone number" type="tel" autoComplete="tel" required value={form.phone} onChange={set('phone')} error={errors.phone} placeholder="0803 123 4567" hint="Our rider will call this number." />
            </div>
          </section>

          <section aria-labelledby="delivery-h">
            <h2 id="delivery-h" className="text-display-md">Delivery</h2>
            {addresses.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {addresses.map((a) => (
                  <button key={a.id} type="button" onClick={() => useAddress(a)} className="rounded-xs border border-line bg-white px-3 py-2 text-left text-sm hover:border-ink">
                    <span className="font-medium">{a.label}</span><span className="block text-ink-soft">{a.hostel ?? a.line1}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 inline-flex rounded-md border border-line bg-white p-1" role="radiogroup" aria-label="Delivery type">
              {(['campus', 'home'] as Mode[]).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setForm((f) => ({ ...f, deliveryZoneId: '' })); }}
                  className={`rounded-sm px-4 py-2 text-sm font-medium ${mode === m ? 'bg-ink text-rice' : 'text-ink-soft'}`}>
                  {m === 'campus' ? 'On or near campus' : 'Home address'}
                </button>
              ))}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {mode === 'campus' && (
                <>
                  <Select label="University" required value={form.universityId} onChange={(e) => setForm((f) => ({ ...f, universityId: e.target.value, campusId: '', deliveryZoneId: '' }))} error={errors.universityId}>
                    <option value="">Select your university</option>
                    {universities.map((u) => <option key={u.id} value={u.id}>{u.name}{u.shortName ? ` (${u.shortName})` : ''}</option>)}
                  </Select>
                  <Select label="Campus" value={form.campusId} onChange={set('campusId')} disabled={!university} optional>
                    <option value="">{university ? 'Select campus' : 'Choose a university first'}</option>
                    {university?.campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Input label="Hostel / hall and room" value={form.hostel} onChange={set('hostel')} placeholder="e.g. Moremi Hall, Block B, Room 214" className="sm:col-span-2" optional />
                </>
              )}
              <Input label={mode === 'campus' ? 'Address or landmark' : 'Street address'} required autoComplete="address-line1" value={form.addressLine1} onChange={set('addressLine1')} error={errors.addressLine1} className="sm:col-span-2"
                placeholder={mode === 'campus' ? 'e.g. Faculty of Science, beside the library' : 'House number and street'} />
              {mode === 'home' && <Input label="Apartment, estate, area" optional autoComplete="address-line2" value={form.addressLine2} onChange={set('addressLine2')} className="sm:col-span-2" />}
              <Select label="State" required value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value, deliveryZoneId: '' }))} error={errors.state} disabled={mode === 'campus' && !!university}>
                <option value="">Select state</option>
                {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
              <Input label="City / town" required autoComplete="address-level2" value={form.city} onChange={set('city')} error={errors.city} />
            </div>

            <fieldset className="mt-6">
              <legend className="mb-3 text-sm font-semibold">Delivery option</legend>
              {zones.length === 0 ? (
                <p className="rounded-xs border border-dashed border-line px-4 py-4 text-sm text-ink-soft">
                  {mode === 'campus' ? (form.universityId ? 'No campus delivery is set up here yet. Try “Home address” instead.' : 'Choose your university to see delivery options.') : form.state ? 'We don’t deliver to this state yet. Contact us and we’ll sort it out.' : 'Choose your state to see delivery options.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {zones.map((z) => {
                    const free = z.freeAboveKobo !== null && cart.totals.subtotalKobo >= z.freeAboveKobo;
                    return (
                      <label key={z.id} className={`flex cursor-pointer items-center gap-3 rounded-xs border bg-white px-4 py-3 ${form.deliveryZoneId === z.id ? 'border-ink' : 'border-line hover:border-ink/40'}`}>
                        <input type="radio" name="zone" className="h-4 w-4 accent-zobo" checked={form.deliveryZoneId === z.id} onChange={() => setForm((f) => ({ ...f, deliveryZoneId: z.id }))} />
                        <span className="flex-1">
                          <span className="block text-sm font-medium">{z.name}</span>
                          <span className="block text-xs text-ink-soft">{ZONE_LABEL[z.type]} · {z.estimatedDays}{z.freeAboveKobo && !free ? ` · free above ${naira(z.freeAboveKobo)}` : ''}</span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">{free || z.feeKobo === 0 ? 'Free' : naira(z.feeKobo)}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {errors.deliveryZoneId && <p className="mt-2 text-sm text-bad">{errors.deliveryZoneId}</p>}
            </fieldset>

            <Textarea label="Delivery instructions" optional value={form.instructions} onChange={set('instructions')} maxLength={500} className="mt-5"
              placeholder="e.g. Call when you get to the porters' lodge" />
            {user && <div className="mt-4"><Checkbox label="Save this address to my account" checked={form.saveAddress} onChange={(e) => setForm((f) => ({ ...f, saveAddress: e.target.checked }))} /></div>}
          </section>
        </div>

        <aside className="h-fit rounded-xs bg-cream/60 p-5 lg:sticky lg:top-32">
          <h2 className="font-display text-lg font-semibold">Your order</h2>
          <ul className="mt-4 space-y-3">
            {cart.items.map((i) => (
              <li key={i.id} className="flex gap-3 text-sm">
                <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-xs bg-cream">
                  {i.imageUrl && <img src={i.imageUrl} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-rice">{i.quantity}</span>
                </span>
                <span className="flex-1"><span className="block font-medium">{i.name}</span>{i.variantLabel && <span className="text-ink-soft">{i.variantLabel}</span>}</span>
                <span className="tabular-nums">{naira(i.lineTotalKobo)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-4">
            {totals && (
              <OrderSummaryRows subtotal={totals.subtotalKobo} discount={totals.discountKobo} delivery={zone ? totals.deliveryFeeKobo : null} total={totals.totalKobo} deliveryLabel="Choose an option" />
            )}
            {totals?.coupon && !totals.coupon.applied && <p className="mt-2 text-xs text-warn">{totals.coupon.code}: {totals.coupon.message}</p>}
          </div>
          <Button type="submit" size="lg" className="mt-5 w-full" loading={placing} disabled={blocked.length > 0} icon={<Lock className="h-4 w-4" />}>
            {totals && zone ? `Pay ${naira(totals.totalKobo)}` : 'Continue to payment'}
          </Button>
          <p className="mt-3 text-center text-xs text-ink-mute">You'll pay securely on Paystack. Your items are reserved for 60 minutes.</p>
        </aside>
      </form>
    </div>
  );
}
