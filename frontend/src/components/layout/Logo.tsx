import { Link } from 'react-router';

/** Wordmark with the time-marker bottle: the brand's signature mark. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 ${className}`} aria-label="The Drinkware — home">
      <svg width="22" height="30" viewBox="0 0 22 30" aria-hidden>
        <rect x="6" y="0" width="10" height="4" rx="1.5" fill="#262320" />
        <rect x="1" y="4" width="20" height="26" rx="5" fill="#A3195B" />
        <rect x="1" y="17" width="20" height="13" rx="5" fill="#7E1146" />
        <line x1="5" x2="10" y1="9.5" y2="9.5" stroke="#F7F4EE" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="5" x2="10" y1="14" y2="14" stroke="#F7F4EE" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="5" x2="10" y1="18.5" y2="18.5" stroke="#F7F4EE" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[17px] leading-none font-semibold tracking-[-0.03em]">the drinkware</span>
    </Link>
  );
}
