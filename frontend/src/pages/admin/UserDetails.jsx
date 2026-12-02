import { useEffect, useRef } from 'react';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { useToastError } from '../../components/Toasts.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { dateTimeText } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

/** Side panel with one account's details. */
export default function UserDetails({ userId, onClose }) {
  const { data: response, error } = useAsync(() => api(`/admin/users/${encodeURIComponent(userId)}`), [userId]);
  const toastError = useToastError();
  const panel = useRef(null);
  const loaded = response?.data.user.id === userId ? response.data : null;

  useEffect(() => {
    if (error) toastError(error);
  }, [error, toastError]);

  useEffect(() => {
    if (loaded) panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [loaded]);

  if (!loaded) return null;
  const { user, scanCount } = loaded;
  const rows = [
    ['Role', t(user.role === 'admin' ? 'Administrator' : 'User')],
    ['Status', t(user.isConfirmed ? 'Confirmed' : 'Pending')],
    ['Health profile', t(user.healthProfileComplete ? 'Complete' : 'Incomplete')],
    ['Language', t(user.language === 'ar' ? 'Arabic' : 'English')],
    ['Joined', dateTimeText(user.createdAt)],
    ['Last login', user.lastLoginAt ? dateTimeText(user.lastLoginAt) : t('Never')],
    ['Total scans', scanCount],
  ];

  return (
    <aside ref={panel} data-testid="drawer" className="w-full xl:w-[320px] shrink-0 bg-surface-container-lowest rounded-2xl p-6 shadow-sm">
      <div className="flex justify-between">
        <h2 className="text-headline-sm">{t('User details')}</h2>
        <button type="button" aria-label={t('Close')} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <p className="mt-3 text-label-md">{user.userName}</p>
      <p className="text-body-sm text-on-surface-variant break-all">{user.email}</p>
      <dl className="mt-4 flex flex-col gap-2 text-body-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-3">
            <dt className="text-on-surface-variant">{t(term)}</dt>
            <dd className="text-end">{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
