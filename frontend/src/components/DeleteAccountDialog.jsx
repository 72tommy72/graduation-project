import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useToast } from './Toasts.jsx';
import { t } from '../i18n/index.jsx';

export default function DeleteAccountDialog({ onClose }) {
  const { endSession } = useAuth();
  const toast = useToast();
  // The count is only informative; the dialog works without it.
  const { data } = useAsync(() => api('/scans/summary'), []);
  const scans = data ? t(' {count} scan(s),', { count: data.data.totalScans }) : '';

  const remove = async (password) => {
    await api('/users/me', { method: 'DELETE', body: { password } });
    toast(t('Your account was deleted.'));
    endSession('/'); // the route guard then opens the home page
  };

  return (
    <ConfirmDialog
      title={t('Delete your account?')}
      body={t("This can't be undone. Your account,{scans} and health profile will be permanently deleted.", { scans })}
      confirmLabel={t('Delete account')}
      danger
      askPassword
      onConfirm={remove}
      onClose={onClose}
    />
  );
}
