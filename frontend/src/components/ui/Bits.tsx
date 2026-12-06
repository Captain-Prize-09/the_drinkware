import { Minus, Plus, Star } from 'lucide-react';
import { naira } from '../../utils/format';

export function Price({ kobo, compareAt, size = 'md' }: { kobo: number; compareAt?: number | null; size?: 'md' | 'lg' }) {
  const off = compareAt && compareAt > kobo ? Math.round(((compareAt - kobo) / compareAt) * 100) : 0;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span className={size === 'lg' ? 'font-display text-2xl font-semibold' : 'font-semibold'}>{naira(kobo)}</span>
      {off > 0 && (
        <>
          <s className="text-sm text-ink-mute" aria-label={`was ${naira(compareAt)}`}>{naira(compareAt)}</s>
          <span className="text-sm font-semibold text-zobo">−{off}%</span>
        </>
      )}
    </span>
  );
}

export function Stars({ value, count, size = 14 }: { value: number; count?: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-soft" aria-label={`Rated ${value.toFixed(1)} out of 5${count !== undefined ? ` from ${count} reviews` : ''}`}>
      <span className="flex" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} width={size} height={size} className={i <= Math.round(value) ? 'fill-ink text-ink' : 'text-ink/25'} />
        ))}
      </span>
      {count !== undefined && <span aria-hidden>({count})</span>}
    </span>
  );
}

export function QuantityStepper({ value, onChange, max = 50, min = 1, disabled, label = 'Quantity' }: { value: number; onChange: (n: number) => void; max?: number; min?: number; disabled?: boolean; label?: string }) {
  return (
    <div className="inline-flex h-11 items-center rounded-xs border border-line bg-white" role="group" aria-label={label}>
      <button type="button" className="flex h-full w-10 items-center justify-center disabled:opacity-30" onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="Decrease quantity">
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-8 text-center font-medium tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="flex h-full w-10 items-center justify-center disabled:opacity-30" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Increase quantity">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ColorDot({ hex, name, size = 14, selected }: { hex: string | null; name: string; size?: number; selected?: boolean }) {
  return (
    <span
      title={name}
      className={`inline-block rounded-full ring-1 ring-ink/15 ${selected ? 'outline-2 outline-offset-2 outline-ink' : ''}`}
      style={{ width: size, height: size, background: hex ?? '#ccc' }}
    />
  );
}

/** The time-marker ruler, used as a quiet section marker across the site. */
export function Measure({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`measure inline-block w-2.5 ${className}`} />;
}
