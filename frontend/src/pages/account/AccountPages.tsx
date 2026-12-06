import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { accountApi, authApi, deliveryApi } from '../../services/store';
import { errorMessage, fieldErrors } from '../../services/api';
import type { Address, OrderDetail, OrderSummary, Paged, University } from '../../types';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Alert, EmptyState, Spinner, StatusBadge } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Table';
import { OrderView } from '../../components/order/OrderView';
import { RetryPayment } from '../OrderPage';
import { NIGERIAN_STATES, ORDER_STATUS_LABEL, formatDate, naira, plural } from '../../utils/format';

function OrderList({ data }: { data: OrderSummary[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {data.map((o) => (
        <li key={o.id}>
          <Link to={`/account/orders/${o.orderNumber}`} className="flex items-center gap-4 py-4 hover:bg-cream/40">
            <div className="flex -space-x-3">
              {o.items.slice(0, 3).map((i, k) => (
                <span key={k} className="h-14 w-12 overflow-hidden rounded-xs border-2 border-rice bg-cream">{i.imageUrl && <img src={i.imageUrl} alt="" className="h-full w-full object-cover" />}</span>
              ))}
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{o.orderNumber}</p>
              <p className="text-ink-soft">{formatDate(o.createdAt)} · {plural(o._count.items, 'item')}</p>
            </div>
            <div className="text-right text-sm">
              <StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status] ?? o.status} />
              <p className="mt-1 font-semibold tabular-nums">{naira(o.totalKobo)}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AccountOverview() {
  const { user } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<Paged<OrderSummary> | null>(null);
  useEffect(() => {
    accountApi.orders(1).then(setOrders).catch(() => undefined);
  }, []);
  if (!user) return null;
  const resend = async () => {
    try {
      await authApi.resendVerification();
      toast('Verification email sent.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <div>
      <h1 className="text-display-lg">Hi, {user.firstName}</h1>
      {!user.emailVerifiedAt && (
        <Alert tone="warning" className="mt-5">Please verify your email address. <button className="link font-semibold" onClick={resend}>Resend the link</button></Alert>
      )}
      {user.referralCode && (
        <div className="mt-6 rounded-xs bg-lilac px-5 py-4">
          <p className="text-sm font-semibold">Your referral code: <span className="font-display">{user.referralCode}</span></p>
          <p className="mt-1 text-sm text-ink-soft">Share it with coursemates. They sign up with your code at {window.location.host}/register?ref={user.referralCode}.</p>
        </div>
      )}
      <div className="mt-10 flex items-end justify-between">
        <h2 className="text-display-md">Recent orders</h2>
        <Link to="/account/orders" className="link text-sm">All orders</Link>
      </div>
      <div className="mt-4">
        {!orders ? <Spinner /> : orders.data.length ? <OrderList data={orders.data.slice(0, 3)} /> : (
          <EmptyState title="No orders yet" body="When you place an order, you can follow it here." action={<ButtonLink to="/shop">Start shopping</ButtonLink>} />
        )}
      </div>
    </div>
  );
}

export function AccountOrders() {
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<Paged<OrderSummary> | null>(null);
  useEffect(() => {
    accountApi.orders(page).then(setOrders).catch(() => undefined);
  }, [page]);
  return (
    <div>
      <h1 className="text-display-lg">Orders</h1>
      <div className="mt-6">
        {!orders ? <Spinner /> : orders.data.length ? (
          <>
            <OrderList data={orders.data} />
            <Pagination page={orders.meta.page} totalPages={orders.meta.totalPages} onChange={setPage} />
          </>
        ) : <EmptyState title="No orders yet" action={<ButtonLink to="/shop">Start shopping</ButtonLink>} />}
      </div>
    </div>
  );
}

export function AccountOrderDetail() {
  const { orderNumber = '' } = useParams();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    accountApi.order(orderNumber).then(setOrder).catch((e) => setError(errorMessage(e)));
  }, [orderNumber]);
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!order) return <Spinner />;
  return <OrderView order={order} actions={<RetryPayment order={order} />} />;
}

const emptyAddress = { label: 'Hostel', fullName: '', phone: '', line1: '', line2: '', city: '', state: '', universityId: '', campusId: '', hostel: '', instructions: '', isDefault: false };

function AddressForm({ initial, universities, onSaved, onCancel }: { initial: Address | null; universities: University[]; onSaved: () => void; onCancel: () => void }) {
  const [form, setForm] = useState(() => initial ? {
    ...emptyAddress, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])), isDefault: initial.isDefault,
  } as typeof emptyAddress : emptyAddress);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const uni = universities.find((u) => u.id === form.universityId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError(null);
    const body = { ...form, line2: form.line2 || null, universityId: form.universityId || null, campusId: form.campusId || null, hostel: form.hostel || null, instructions: form.instructions || null };
    try {
      if (initial) await accountApi.updateAddress(initial.id, body);
      else await accountApi.addAddress(body);
      onSaved();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" id="address-form">
      {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
      <Input label="Label" value={form.label} onChange={set('label')} placeholder="Hostel, Home, Work" error={errors.label} />
      <Input label="Full name" required value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
      <Input label="Phone" type="tel" required value={form.phone} onChange={set('phone')} error={errors.phone} />
      <Select label="University" optional value={form.universityId} onChange={(e) => {
        const u = universities.find((x) => x.id === e.target.value);
        setForm((f) => ({ ...f, universityId: e.target.value, campusId: '', state: u?.state ?? f.state, city: u?.city ?? f.city }));
      }}>
        <option value="">None</option>
        {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </Select>
      {uni && (
        <>
          <Select label="Campus" optional value={form.campusId} onChange={set('campusId')}>
            <option value="">Select campus</option>
            {uni.campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Input label="Hostel / room" optional value={form.hostel} onChange={set('hostel')} />
        </>
      )}
      <Input label="Address or landmark" required value={form.line1} onChange={set('line1')} error={errors.line1} className="sm:col-span-2" />
      <Select label="State" required value={form.state} onChange={set('state')} error={errors.state}>
        <option value="">Select state</option>
        {NIGERIAN_STATES.map((s) => <option key={s}>{s}</option>)}
      </Select>
      <Input label="City / town" required value={form.city} onChange={set('city')} error={errors.city} />
      <Textarea label="Delivery instructions" optional value={form.instructions} onChange={set('instructions')} className="sm:col-span-2" />
      <div className="sm:col-span-2"><Checkbox label="Use as my default address" checked={form.isDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} /></div>
      <div className="flex gap-3 sm:col-span-2">
        <Button type="submit" loading={busy}>Save address</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function AccountAddresses() {
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const toast = useToast();
  const load = () => accountApi.addresses().then(setAddresses).catch(() => setAddresses([]));
  useEffect(() => {
    void load();
    deliveryApi.universities().then(setUniversities).catch(() => undefined);
  }, []);
  const remove = async (a: Address) => {
    if (!window.confirm(`Delete “${a.label}”?`)) return;
    await accountApi.deleteAddress(a.id);
    toast('Address deleted.');
    void load();
  };
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-display-lg">Addresses</h1>
        <Button variant="secondary" size="sm" onClick={() => setEditing('new')}>Add address</Button>
      </div>
      <div className="mt-6">
        {!addresses ? <Spinner /> : addresses.length === 0 ? <EmptyState title="No saved addresses" body="Save your hostel or home address for faster checkout." /> : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {addresses.map((a) => (
              <li key={a.id} className="rounded-xs border border-line bg-white p-4 text-sm">
                <p className="font-semibold">{a.label} {a.isDefault && <span className="ml-1 text-xs font-normal text-zobo">Default</span>}</p>
                <p className="mt-2">{a.fullName} · {a.phone}</p>
                {a.hostel && <p>{a.hostel}</p>}
                <p className="text-ink-soft">{a.line1}, {a.city}, {a.state}</p>
                <div className="mt-3 flex gap-4">
                  <button className="link" onClick={() => setEditing(a)}>Edit</button>
                  <button className="link text-bad" onClick={() => remove(a)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New address' : 'Edit address'} wide>
        {editing !== null && (
          <AddressForm initial={editing === 'new' ? null : editing} universities={universities} onCancel={() => setEditing(null)}
            onSaved={() => { setEditing(null); toast('Address saved.'); void load(); }} />
        )}
      </Modal>
    </div>
  );
}

export function AccountSettings() {
  const { user, refresh, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [universities, setUniversities] = useState<University[]>([]);
  const [profile, setProfile] = useState({ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '', phone: user?.phone ?? '', universityId: user?.universityId ?? '', marketingOptIn: user?.marketingOptIn ?? false });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pwError, setPwError] = useState<string | null>(null);
  useEffect(() => {
    deliveryApi.universities().then(setUniversities).catch(() => undefined);
  }, []);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    try {
      await accountApi.updateProfile({ ...profile, phone: profile.phone || null, universityId: profile.universityId || null });
      await refresh();
      toast('Profile saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    }
  };
  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    try {
      await accountApi.changePassword(pw.currentPassword, pw.newPassword);
      setPw({ currentPassword: '', newPassword: '' });
      toast('Password changed. Other devices have been signed out.');
    } catch (err) {
      setPwError(errorMessage(err));
    }
  };

  return (
    <div className="max-w-xl">
      <h1 className="text-display-lg">Settings</h1>
      <form onSubmit={saveProfile} className="mt-8 grid gap-4 sm:grid-cols-2">
        <h2 className="text-display-md sm:col-span-2">Profile</h2>
        <Input label="First name" value={profile.firstName} onChange={(e) => setProfile({ ...profile, firstName: e.target.value })} error={errors.firstName} />
        <Input label="Last name" value={profile.lastName} onChange={(e) => setProfile({ ...profile, lastName: e.target.value })} error={errors.lastName} />
        <Input label="Email" value={user?.email ?? ''} disabled hint="Contact us to change your email." />
        <Input label="Phone" type="tel" optional value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} error={errors.phone} />
        <Select label="University" optional value={profile.universityId} onChange={(e) => setProfile({ ...profile, universityId: e.target.value })} className="sm:col-span-2">
          <option value="">None</option>
          {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <div className="sm:col-span-2"><Checkbox label="Email me about new drops and student deals" checked={profile.marketingOptIn} onChange={(e) => setProfile({ ...profile, marketingOptIn: e.target.checked })} /></div>
        <div><Button type="submit">Save profile</Button></div>
      </form>

      <form onSubmit={changePassword} className="mt-12 space-y-4">
        <h2 className="text-display-md">Password</h2>
        {pwError && <Alert tone="error">{pwError}</Alert>}
        <Input label="Current password" type="password" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
        <Input label="New password" type="password" autoComplete="new-password" required value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} hint="At least 8 characters, with a letter and a number." />
        <Button type="submit" variant="secondary">Change password</Button>
      </form>

      <div className="mt-12 border-t border-line pt-6">
        <Button variant="ghost" onClick={async () => { await logout(); navigate('/'); }}>Sign out</Button>
      </div>
    </div>
  );
}
