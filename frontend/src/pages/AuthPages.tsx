import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { authApi, deliveryApi } from '../services/store';
import { errorMessage, fieldErrors } from '../services/api';
import type { University } from '../types';
import { Input, Select, Checkbox } from '../components/ui/Form';
import { Button, ButtonLink } from '../components/ui/Button';
import { Alert, Spinner } from '../components/ui/Feedback';

/** Only same-site paths are allowed as a post-login destination (no open redirects). */
export const safeNext = (next: string | null, fallback = '/account') => (next && next.startsWith('/') && !next.startsWith('//') ? next : fallback);

function AuthShell({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-md">
        <h1 className="text-display-lg">{title}</h1>
        {intro && <p className="mt-2 text-ink-soft">{intro}</p>}
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">{footer}</div>}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email, password);
      navigate(safeNext(params.get('next'), user.role === 'CUSTOMER' ? '/account' : '/admin'), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" footer={<>New here? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`} className="link">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="text-right text-sm"><Link to="/forgot-password" className="link">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [universities, setUniversities] = useState<University[]>([]);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', universityId: '', referralCode: params.get('ref') ?? '', marketingOptIn: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    deliveryApi.universities().then(setUniversities).catch(() => undefined);
  }, []);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await register({ ...form, phone: form.phone || undefined, universityId: form.universityId || undefined, referralCode: form.referralCode || undefined });
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create an account" intro="Save addresses, track orders and get first-order discounts."
      footer={<>Already have an account? <Link to="/login" className="link">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" autoComplete="given-name" required value={form.firstName} onChange={set('firstName')} error={errors.firstName} />
          <Input label="Last name" autoComplete="family-name" required value={form.lastName} onChange={set('lastName')} error={errors.lastName} />
        </div>
        <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} />
        <Input label="Phone number" type="tel" autoComplete="tel" optional value={form.phone} onChange={set('phone')} error={errors.phone} />
        <Input label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password}
          hint="At least 8 characters, with a letter and a number." />
        <Select label="University" optional value={form.universityId} onChange={set('universityId')}>
          <option value="">Not a student / prefer not to say</option>
          {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Input label="Referral code" optional value={form.referralCode} onChange={set('referralCode')} error={errors.referralCode} className="uppercase" />
        <Checkbox label="Email me about new drops and student deals" checked={form.marketingOptIn} onChange={(e) => setForm((f) => ({ ...f, marketingOptIn: e.target.checked }))} />
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSent((await authApi.forgot(email)).message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Reset your password" intro="We'll email you a link to choose a new one." footer={<Link to="/login" className="link">Back to sign in</Link>}>
      {sent ? <Alert tone="success">{sent}</Alert> : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.reset(token, password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  if (!token) return <AuthShell title="Reset your password"><Alert tone="error">This reset link is incomplete. <Link to="/forgot-password" className="link">Request a new one</Link>.</Alert></AuthShell>;
  return (
    <AuthShell title="Choose a new password">
      {done ? (
        <div className="space-y-5"><Alert tone="success">Password updated. You've been signed out everywhere else.</Alert><ButtonLink to="/login">Sign in</ButtonLink></div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="New password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters, with a letter and a number." />
          <Button type="submit" size="lg" className="w-full" loading={busy}>Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { refresh } = useAuth();
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [error, setError] = useState('');
  const once = useRef(false); // tokens are single-use: don't send twice under StrictMode
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const token = params.get('token');
    if (!token) {
      setState('error');
      setError('This verification link is incomplete.');
      return;
    }
    authApi.verify(token).then(() => { setState('done'); void refresh(); }).catch((e) => { setState('error'); setError(errorMessage(e)); });
  }, [params, refresh]);
  return (
    <AuthShell title="Verify your email">
      {state === 'working' && <Spinner label="Verifying" />}
      {state === 'done' && <div className="space-y-5"><Alert tone="success">Your email is verified.</Alert><ButtonLink to="/shop">Start shopping</ButtonLink></div>}
      {state === 'error' && <Alert tone="error">{error} You can request a new link from your account settings.</Alert>}
    </AuthShell>
  );
}
