import { cx } from '../lib/format.js';

/** The app mark from the design: an eye in a soft pink tile. Drawn here, so it cannot break. */
export default function Logo({ className = 'w-9 h-9' }) {
  return (
    <span className={cx('shrink-0 rounded-xl bg-primary-fixed text-primary-container flex items-center justify-center', className)} data-testid="brandLogo" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="w-3/5 h-3/5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </span>
  );
}
