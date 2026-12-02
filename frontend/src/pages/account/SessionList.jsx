import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { btnSoft, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useAsync } from '../../hooks/useAsync.js';
import { deviceName } from '../../lib/devices.js';
import { errorText } from '../../lib/errors.js';
import { dateText, dateTimeText } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

function Session({ session, onChange }) {
  const toast = useToast();
  const [busy, run] = useAction((error) => {
    toast(errorText(error), 'error');
    onChange();
  });
  const agent = session.userAgent ?? '';

  const signOut = () =>
    run(async () => {
      await api(`/auth/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' });
      toast(t('Device signed out.'));
      onChange();
    });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-surface-container-low">
      <div className="flex items-center gap-3 min-w-0">
        <Icon name={/iPhone|Android|Mobile/.test(agent) ? 'smartphone' : 'computer'} className="text-primary-container" />
        <div className="flex flex-col min-w-0">
          <span className="text-label-md">{deviceName(agent)}</span>
          <span className="text-caption text-on-surface-variant">
            {session.ip && (
              <>
                <bdi>IP {session.ip}</bdi>
                {' · '}
              </>
            )}
            {t('Signed in {date}', { date: dateText(session.createdAt) })} · {t('Last active {date}', { date: dateTimeText(session.lastUsedAt) })}
          </span>
        </div>
      </div>
      {session.current ? (
        <span className="px-3 py-1 rounded-full bg-[#E8F5EE] text-[#1F7A4D] text-label-sm">{t('This device')}</span>
      ) : (
        <button type="button" data-testid="sign-out" disabled={busy} onClick={signOut} className={btnSoft}>{t('Sign out')}</button>
      )}
    </div>
  );
}

/** Signed-in devices, this one first. */
export default function SessionList() {
  const { data: response, error, retry } = useAsync(() => api('/auth/sessions'), []);
  if (error) return <ErrorCard error={error} onRetry={retry} />;
  if (!response) return <Loading />;
  const sessions = [...response.data.sessions].sort((a, b) => b.current - a.current);
  return sessions.map((session) => <Session key={session.id} session={session} onChange={retry} />);
}
