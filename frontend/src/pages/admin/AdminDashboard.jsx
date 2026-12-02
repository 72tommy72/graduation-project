import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { btnSoft, Card, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { getLocale, t } from '../../i18n/index.jsx';

const share = (part, total) => (total ? `${((part / total) * 100).toFixed(1)}%` : '0%');

function Stat({ label, value, icon, note }) {
  return (
    <Card>
      <div className="flex justify-between text-on-surface-variant">
        <span className="text-label-md">{label}</span>
        <Icon name={icon} className="text-[20px]" />
      </div>
      <div className="text-headline-xl">{Number(value).toLocaleString(getLocale())}</div>
      <span className="text-caption text-on-surface-variant">{note}</span>
    </Card>
  );
}

function Bars({ rows, total }) {
  return rows.map(([label, count, color]) => (
    <div key={label} className="flex flex-col gap-1 mb-4">
      <div className="flex justify-between text-label-md">
        <span>{t(label)}</span>
        <span>{count} · {share(count, total)}</span>
      </div>
      <div className="h-2.5 rounded-full bg-surface-container-high overflow-hidden">
        <div className="h-full rounded-full" style={{ width: share(count, total), background: color }} />
      </div>
    </div>
  ));
}

export default function AdminDashboard() {
  const { data: response, error, retry } = useAsync(() => api('/admin/stats'), []);
  if (error) return <ErrorCard error={error} onRetry={retry} />;
  if (!response) return <Loading />;
  const { users, scans } = response.data;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-headline-lg">{t('Dashboard')}</h1>
        <p className="text-on-surface-variant">{t('System-wide numbers. No individual health data.')}</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat label={t('Total users')} value={users.total} icon="group" />
        <Stat label={t('Confirmed')} value={users.confirmed} icon="verified_user" note={share(users.confirmed, users.total)} />
        <Stat label={t('New users')} value={users.newLast7Days} icon="person_add" note={t('past 7 days')} />
        <Stat label={t('Total scans')} value={scans.total} icon="monitor_heart" />
        <Stat label={t('Scans (7d)')} value={scans.last7Days} icon="timeline" note={t('past 7 days')} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="text-headline-md mb-4">{t('Results distribution')}</h2>
          <Bars
            total={scans.total}
            rows={[
              ['No anemia', scans.byResult.non_anemia, '#1F7A4D'],
              ['Anemia detected', scans.byResult.anemia, '#B3261E'],
              ['Inconclusive', scans.byResult.inconclusive, '#B7791F'],
            ]}
          />
        </Card>
        <Card>
          <h2 className="text-headline-md mb-4">{t('Account status')}</h2>
          <Bars
            total={users.total}
            rows={[
              ['Confirmed', users.confirmed, '#1F7A4D'],
              ['Pending verification', users.total - users.confirmed, '#B7791F'],
            ]}
          />
          <Link to="/admin/users" className={btnSoft}>{t('Manage users list')}</Link>
        </Card>
      </div>
    </div>
  );
}
