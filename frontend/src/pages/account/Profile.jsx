import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import DeleteAccountDialog from '../../components/DeleteAccountDialog.jsx';
import Icon from '../../components/Icon.jsx';
import { Avatar, btnPrimary, btnSoft, Card, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { cx, dateText } from '../../lib/format.js';
import { CATEGORY_LABELS } from '../../lib/health.js';
import { t } from '../../i18n/index.jsx';

function LinkRow({ to, icon, title, subtitle }) {
  return (
    <Link to={to} className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-container-low">
      <Icon name={icon} className="text-primary-container" />
      <span className="flex flex-col flex-1 min-w-0">
        <span className="text-label-md">{title}</span>
        <span className="text-caption text-on-surface-variant truncate">{subtitle}</span>
      </span>
      <Icon name="chevron_right" className="text-outline" />
    </Link>
  );
}

export default function Profile() {
  const { setUser } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const { data, error, retry } = useAsync(async () => {
    const [me, summary] = await Promise.all([api('/users/me'), api('/scans/summary')]);
    setUser(me.data.user);
    return { user: me.data.user, summary: summary.data };
  }, []);

  if (error) return <ErrorCard error={error} onRetry={retry} />;
  if (!data) return <Loading />;

  const { user, summary } = data;
  const health = user.healthProfile;
  const details = [
    ['Category', health.category && t(CATEGORY_LABELS[health.category] ?? health.category)],
    ['Weight', health.weight && t('{value} kg', { value: health.weight })],
    ['Height', health.height && t('{value} cm', { value: health.height })],
    ['Vegetarian', health.vegetarian && t(health.vegetarian)],
    ['Vitamin B12 level', health.b12 && t(health.b12)],
    ['Current illnesses', health.illnesses === 'None' ? t('None') : health.illnesses],
    ['Medications', health.medications],
    ['Menstrual period', health.period && t(health.period)],
  ];
  const overview = [
    ['Member since', dateText(user.createdAt)],
    ['Completed scans', summary.totalScans],
    ['Health profile', t(user.healthProfileComplete ? 'Complete' : 'Incomplete')],
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-headline-lg">{t('Profile')}</h1>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card>
            <div className="flex flex-col items-center text-center gap-2">
              <Avatar user={user} className="w-[88px] h-[88px] text-headline-lg" />
              <h2 className="text-headline-md">{user.userName}</h2>
              <p className="text-on-surface-variant break-all">{user.email}</p>
              {user.pendingEmail && (
                <Link to="/settings/email" className="w-full rounded-xl bg-[#FEF3DC] text-[#8B580D] p-3 text-body-sm break-all">
                  {t('Pending change to {email}', { email: <b><bdi>{user.pendingEmail}</bdi></b> })}
                </Link>
              )}
              <Link to="/profile/edit" className={cx(btnPrimary, 'w-full')}>
                <Icon name="edit" />
                {t('Edit profile')}
              </Link>
            </div>
          </Card>
          <Card>
            <h3 className="text-headline-sm mb-3">{t('Screening overview')}</h3>
            <dl className="flex flex-col gap-2 text-body-sm">
              {overview.map(([term, value]) => (
                <div key={term} className="flex justify-between">
                  <dt className="text-on-surface-variant">{t(term)}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
        <div className="lg:col-span-8 flex flex-col gap-6">
          <Card>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-headline-md">{t('Health profile')}</h2>
              <Link to="/settings/health" className="text-label-md text-primary-container">{t('Edit')}</Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {details.map(([term, value]) => (
                <div key={term} className="rounded-xl bg-surface-container-low p-3">
                  <span className="text-caption text-on-surface-variant">{t(term)}</span>
                  <div className="text-body-lg break-words">{value || '—'}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <h2 className="text-headline-md mb-3">{t('Account & security')}</h2>
            <LinkRow to="/profile/edit" icon="language" title={t('Language of emails')} subtitle={user.language === 'ar' ? 'العربية' : 'English'} />
            <LinkRow to="/settings/password" icon="lock" title={t('Change password')} subtitle={t('Sign other devices out')} />
            <LinkRow to="/settings/email" icon="mail" title={t('Change email address')} subtitle={user.email} />
            <LinkRow to="/settings/devices" icon="devices" title={t('Devices & active sessions')} subtitle={t('See where you are signed in')} />
            <div className="flex flex-wrap justify-between items-center gap-3 mt-4 p-3 rounded-xl bg-error-container/40">
              <span className="text-body-sm">{t('Permanently remove your account and data.')}</span>
              <button type="button" onClick={() => setDeleting(true)} className={cx(btnSoft, 'text-[#B3261E]')}>{t('Delete account')}</button>
            </div>
          </Card>
        </div>
      </div>
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
    </div>
  );
}
