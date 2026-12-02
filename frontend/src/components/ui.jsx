import { cx, initials } from '../lib/format.js';
import { errorText } from '../lib/errors.js';
import { RESULTS } from '../lib/results.js';
import Icon from './Icon.jsx';
import { t } from '../i18n/index.jsx';

export const btnPrimary = 'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] bg-primary-container text-on-primary text-label-md font-medium hover:bg-primary transition-colors disabled:opacity-60';
export const btnSoft = 'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] bg-surface-container text-on-surface text-label-md font-medium hover:bg-surface-container-high transition-colors disabled:opacity-60';

export function Card({ className, children, ...props }) {
  return (
    <div className={cx('bg-surface-container-lowest rounded-2xl p-6 shadow-sm', className)} {...props}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
      <div>
        <h1 className="text-headline-lg text-on-surface tracking-tight">{title}</h1>
        <p className="text-on-surface-variant mt-1">{subtitle}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2 no-print">{children}</div>}
    </div>
  );
}

export function Avatar({ user, className = 'w-9 h-9 text-label-sm' }) {
  if (user.avatarUrl) {
    return <img src={user.avatarUrl} alt="" className={cx(className, 'rounded-full object-cover shrink-0')} />;
  }
  return (
    <div className={cx(className, 'rounded-full bg-primary-fixed flex items-center justify-center text-primary-container font-semibold shrink-0')}>
      {initials(user.userName)}
    </div>
  );
}

export function ResultPill({ scan }) {
  const result = RESULTS[scan.result];
  return (
    <>
      <span className={cx('inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-label-sm font-medium', result.pill)}>
        <Icon name={result.icon} className="text-[16px]" />
        {t(result.short)}
      </span>
      {scan.simulated && <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-caption">{t('Demo result')}</span>}
    </>
  );
}

export function Loading() {
  return <p className="p-8 text-center text-on-surface-variant">{t('Loading…')}</p>;
}

export function ErrorCard({ error, onRetry }) {
  return (
    <div className="max-w-md mx-auto p-4">
      <Card>
        <h1 className="text-headline-sm mb-2">{t('Something went wrong')}</h1>
        <p className="text-on-surface-variant mb-4">{errorText(error)}</p>
        <button type="button" className={btnPrimary} onClick={onRetry}>
          {t('Try again')}
        </button>
      </Card>
    </div>
  );
}
