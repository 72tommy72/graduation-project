import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import DeleteAccountDialog from '../../components/DeleteAccountDialog.jsx';
import Icon from '../../components/Icon.jsx';
import SettingsNavLinks from '../../components/SettingsNavLinks.jsx';
import SessionList from './SessionList.jsx';
import { t } from '../../i18n/index.jsx';

export default function DeviceSettings() {
  const { endSession } = useAuth();
  const [dialog, setDialog] = useState(null); // null | 'logoutAll' | 'delete'

  const signOutEverywhere = async () => {
    await api('/auth/logout-all', { method: 'POST' });
    endSession('/login');
  };

  return (
    <div className="max-w-[1120px] mx-auto px-space-xl py-space-xl">
      <div className="flex flex-col w-full">
        <div className="flex flex-col md:flex-row gap-space-xl items-start">
          <nav aria-label={t('Settings navigation')} className="w-full md:w-64 flex flex-col gap-space-xs shrink-0 bg-surface-container-low/70 p-space-sm rounded-xl">
            <SettingsNavLinks current="devices" />
          </nav>
          <div className="flex-1 w-full max-w-[640px] flex flex-col gap-space-lg">
            <section className="bg-surface-container-lowest rounded-xl p-space-xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] flex flex-col">
              <div className="flex flex-col gap-space-xs mb-space-lg">
                <div className="flex items-center gap-space-sm">
                  <Icon name="devices" className="text-primary-container text-[24px]" />
                  <h1 className="font-headline-sm text-headline-sm text-on-surface">{t('Signed-in devices')}</h1>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {t('Devices currently signed into your Anemia Check account. If you see an unrecognized device, sign out immediately and change your password.')}
                </p>
              </div>
              <div className="flex flex-col gap-space-md" data-testid="sessions">
                <SessionList />
              </div>
              <div className="mt-space-lg pt-space-md flex items-center justify-between flex-wrap gap-space-sm bg-surface-container-low/40 p-space-md rounded-xl">
                <div className="flex items-center gap-space-xs text-on-surface-variant">
                  <Icon name="info" className="text-[18px]" />
                  <span className="font-caption text-caption">{t('Signs out every device, including this one.')}</span>
                </div>
                <button className="h-10 px-space-md rounded-[10px] bg-surface-container-high text-primary-container font-label-md text-label-md hover:bg-primary-container hover:text-on-primary transition-all active:scale-[0.98]" data-testid="logoutAll" type="button" onClick={() => setDialog('logoutAll')}>
                  {t('Sign out of all devices')}
                </button>
              </div>
            </section>
            <section className="bg-[#FFF5F5] rounded-xl p-space-lg shadow-sm flex flex-col gap-space-md">
              <div className="flex items-start justify-between gap-space-md">
                <div className="flex flex-col gap-space-xs">
                  <div className="flex items-center gap-space-xs text-[#B3261E]">
                    <Icon name="warning" className="text-[22px]" />
                    <h2 className="font-headline-sm text-headline-sm text-[#B3261E] font-semibold">{t('Delete account')}</h2>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">{t('Permanently deletes your account, health profile and scan history.')}</p>
                </div>
              </div>
              <div className="flex justify-start pt-space-xs">
                <button className="h-[44px] px-space-lg rounded-[10px] bg-[#B3261E] text-on-error font-label-md text-label-md hover:opacity-90 active:scale-[0.98] transition-all flex items-center gap-space-xs shadow-sm" data-testid="deleteAccount" id="open-delete-modal-btn" type="button" onClick={() => setDialog('delete')}>
                  <Icon name="delete" className="text-[18px]" />
                  <span>{t('Delete account')}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
      {dialog === 'logoutAll' && (
        <ConfirmDialog
          title={t('Sign out of all devices?')}
          body={t('You will need to log in again, on this device too.')}
          confirmLabel={t('Sign out everywhere')}
          onConfirm={signOutEverywhere}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && <DeleteAccountDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
