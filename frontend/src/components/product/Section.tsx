import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Measure } from '../ui/Bits';

/** Section heading with the time-marker device and an optional "see all" link. */
export function Section({ title, intro, link, children, className = '' }: { title: string; intro?: string; link?: { to: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section className={`container-page mt-20 ${className}`}>
      <div className="mb-6 flex items-end justify-between gap-6">
        <div className="flex gap-3">
          <Measure className="h-12 shrink-0" />
          <div>
            <h2 className="text-display-lg">{title}</h2>
            {intro && <p className="mt-1.5 max-w-xl text-ink-soft">{intro}</p>}
          </div>
        </div>
        {link && <Link to={link.to} className="link shrink-0 text-sm font-medium">{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}
