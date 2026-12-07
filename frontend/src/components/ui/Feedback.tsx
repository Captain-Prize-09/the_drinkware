import type { ReactNode } from 'react';
import { Check, Info, LoaderCircle, TriangleAlert } from 'lucide-react';
import { Animation, type AnimationName } from './Animation';

type Tone = 'info' | 'success' | 'warning' | 'error';
const toneClass: Record<Tone, string> = {
  info: 'bg-sky text-ink',
  success: 'bg-ok-tint text-ok',
  warning: 'bg-warn-tint text-warn',
  error: 'bg-bad-tint text-bad',
};
const toneIcon = { info: Info, success: Check, warning: TriangleAlert, error: TriangleAlert };

export function Alert({ tone = 'info', title, children, className = '' }: { tone?: Tone; title?: string; children?: ReactNode; className?: string }) {
  const I = toneIcon[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-sm px-4 py-3 text-sm ${toneClass[tone]} ${className}`}>
      <I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-mute" role="status">
      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> {label}…
    </div>
  );
}

export function EmptyState({ title, body, action, animation }: { title: string; body?: string; action?: ReactNode; animation?: AnimationName }) {
  return (
    <div className={`rounded-sm border border-dashed border-line px-6 text-center ${animation ? 'py-10' : 'py-14'}`}>
      {animation && <Animation name={animation} className="mb-4 h-32 w-32" />}
      <p className="font-display text-lg font-semibold">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-md text-ink-soft">{body}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

const badgeTones = {
  neutral: 'bg-cream text-ink',
  zobo: 'bg-zobo text-white',
  tint: 'bg-zobo-tint text-zobo-deep',
  sage: 'bg-sage text-ok',
  butter: 'bg-butter text-warn',
  lilac: 'bg-lilac text-[#4b3a78]',
  sky: 'bg-sky text-[#1f4b6b]',
  bad: 'bg-bad-tint text-bad',
  ink: 'bg-ink text-rice',
};
export type BadgeTone = keyof typeof badgeTones;
export function Badge({ tone = 'neutral', children, className = '' }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center rounded-xs px-2 py-0.5 text-xs font-semibold ${badgeTones[tone]} ${className}`}>{children}</span>;
}

const statusTone: Record<string, BadgeTone> = {
  PENDING_PAYMENT: 'butter', PAID: 'sky', CONFIRMED: 'sky', PROCESSING: 'lilac', READY_FOR_DISPATCH: 'lilac', SHIPPED: 'lilac',
  OUT_FOR_DELIVERY: 'tint', DELIVERED: 'sage', CANCELLED: 'neutral', REFUNDED: 'neutral',
  UNPAID: 'butter', PENDING: 'butter', FAILED: 'bad',
};
export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <Badge tone={statusTone[status] ?? 'neutral'}>{label}</Badge>;
}
