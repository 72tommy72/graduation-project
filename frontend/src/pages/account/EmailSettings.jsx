import { useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import SettingsNavLinks from '../../components/SettingsNavLinks.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { ErrorCard, Loading } from '../../components/ui.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useFields } from '../../hooks/useFields.js';
import { cx } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

const EMPTY = { email: '', currentPassword: '' };

function EmailForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const emailInput = useRef(null);
  const [form, bind, setForm] = useFields(EMPTY);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, run] = useAction();
  const [cancelling, runCancel] = useAction();

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const body = { email: form.email.trim(), currentPassword: form.currentPassword };
      const { data } = await api('/users/me/email-change', { method: 'POST', body });
      setUser(data.user);
      setForm(EMPTY);
      toast(t('Check your new inbox to confirm the change.'));
    });
  };

  const cancelChange = () =>
    runCancel(async () => {
      const { data } = await api('/users/me/email-change', { method: 'DELETE' });
      setUser(data.user);
      toast(t('Email change cancelled.'));
    });

  return (
    <div className="max-w-[1120px] mx-auto px-space-xl py-space-xl">
      <div className="flex flex-col w-full">
        <div className="flex flex-col gap-y-2 mb-space-lg">
          <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm">
            <span className="hover:text-primary transition-colors cursor-pointer">{t('Settings')}</span>
            <Icon name="chevron_right" className="text-[14px]" />
            <span className="text-primary font-body-lg">{t('Account & Security')}</span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-space-xs">
            <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">{t('Account Settings')}</h1>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">
          <nav aria-label={t('Settings submenu')} className="lg:col-span-4 bg-surface-container-lowest rounded-xl p-space-sm shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] flex flex-col gap-space-xs">
            <SettingsNavLinks current="email" />
          </nav>
          <div className="lg:col-span-8 flex flex-col gap-space-lg max-w-[640px]">
            <section className="bg-surface-container-lowest rounded-xl p-space-lg md:p-8 shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] relative overflow-hidden">
              <div className="flex flex-col gap-space-xs mb-space-lg">
                <div className="flex items-center gap-space-xs">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-surface-container text-primary-container">
                    <Icon name="mark_email_read" className="text-[18px]" />
                  </span>
                  <h2 className="font-headline-md text-headline-md text-primary tracking-tight">{t('Email address')}</h2>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">{t('Manage the email address you use to log in.')}</p>
              </div>
              <form className="flex flex-col gap-space-lg" onSubmit={submit}>
                <div className="flex flex-col gap-space-xs">
                  <label className="font-label-sm text-label-sm text-on-surface">{t('Current email')}</label>
                  <div className="flex items-center justify-between px-3.5 h-11 bg-surface-container-low rounded-lg text-on-surface">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon name="lock" className="text-[18px] text-on-surface-variant" />
                      <span className="font-body-md text-body-md text-on-surface truncate" data-testid="currentEmail">{user.email}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-caption font-label-sm bg-surface-container-highest text-secondary">
                      <Icon name="check_circle" className="text-[14px]" />
                      {' '}
                      {t('Verified')}
                    </span>
                  </div>
                  <p className="font-caption text-caption text-on-surface-variant">{t('Account emails are sent to this address.')}</p>
                </div>
                <div className="h-[1px] bg-surface-container-high w-full" />
                <div className="flex flex-col gap-space-md">
                  <div className="flex flex-col gap-space-xs">
                    <label className="font-label-sm text-label-sm text-on-surface flex items-center justify-between" htmlFor="new-email">
                      <span>{t('New email address')}</span>
                    </label>
                    <div className="relative">
                      <Icon name="mail" className="absolute start-3.5 top-3 text-[18px] text-on-surface-variant pointer-events-none" />
                      <input className="w-full h-11 ps-10 pe-3.5 bg-surface-container-lowest rounded-lg font-body-md text-body-md text-on-surface shadow-inner bg-surface-container-low/40 focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_rgba(99,14,43,0.15)] transition-all" id="new-email" name="email" placeholder={t('name@example.com')} type="email" ref={emailInput} {...bind('email')} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-space-xs">
                    <label className="font-label-sm text-label-sm text-on-surface" htmlFor="current-password">{t('Current password')}</label>
                    <div className="relative">
                      <Icon name="key" className="absolute start-3.5 top-3 text-[18px] text-on-surface-variant pointer-events-none" />
                      <input className="w-full h-11 ps-10 pe-10 bg-surface-container-lowest rounded-lg font-body-md text-body-md text-on-surface shadow-inner bg-surface-container-low/40 focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_rgba(99,14,43,0.15)] transition-all" id="current-password" name="currentPassword" placeholder="••••••••••" type={showPassword ? 'text' : 'password'} {...bind('currentPassword')} />
                      <button aria-label={t('Show or hide password')} className="absolute end-3 top-2.5 text-on-surface-variant hover:text-primary transition-colors p-0.5 rounded" data-testid="togglePassword" id="togglePassword" type="button" onClick={() => setShowPassword((shown) => !shown)}>
                        <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                      </button>
                    </div>
                    <p className="font-caption text-caption text-on-surface-variant flex items-center gap-1">
                      <Icon name="info" className="text-[14px]" />
                      {' '}
                      {t('Required to confirm this change')}
                    </p>
                  </div>
                </div>
                <div className="pt-space-xs flex items-center justify-between gap-space-md">
                  <button className={cx('h-11 px-5 rounded-lg bg-primary-container text-on-primary font-label-md text-label-md hover:bg-primary transition-all duration-150 active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer', 'disabled:opacity-60')} type="submit" disabled={busy}>
                    <span>{t('Send confirmation link')}</span>
                    <Icon name="send" className="text-[18px]" />
                  </button>
                  <span className="hidden sm:inline-block font-caption text-caption text-on-surface-variant">{t('Changes take effect after verification')}</span>
                </div>
              </form>
            </section>
            {user.pendingEmail && (
              <section className="bg-surface-container-lowest rounded-xl p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] relative overflow-hidden" data-testid="pending">
                <div className="absolute top-0 start-0 end-0 h-1 bg-gradient-to-r from-secondary to-primary-container" />
                <div className="flex items-start gap-space-md">
                  <div className="w-11 h-11 rounded-full bg-primary-fixed text-primary-container flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Icon name="forward_to_inbox" className="text-[22px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  </div>
                  <div className="flex flex-col gap-space-sm flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-space-xs">
                      <h3 className="font-headline-sm text-headline-sm text-primary tracking-tight">{t('Confirm your new email')}</h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-caption font-label-sm bg-secondary-fixed text-on-secondary-fixed">
                        <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                        {' '}
                        {t('Link Dispatched')}
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                      {t("We sent a link to {newEmail}. Until you confirm it, keep using {oldEmail}. After confirming, you'll log in again on all devices.", {
                        newEmail: <strong className="text-on-surface font-label-md" data-testid="pendingEmail"><bdi>{user.pendingEmail}</bdi></strong>,
                        oldEmail: <strong className="text-on-surface font-label-md" data-testid="oldEmail"><bdi>{user.email}</bdi></strong>,
                      })}
                    </p>
                    <div className="flex items-center gap-space-sm bg-surface-container-low p-space-sm rounded-lg">
                      <Icon name="schedule" className="text-secondary text-[18px]" />
                      <span className="font-caption text-caption text-on-surface-variant">{t('The link expires 24 hours after it was sent.')}</span>
                    </div>
                    <div className="pt-space-xs flex flex-wrap items-center gap-space-md">
                      <button className="h-10 px-4 rounded-lg bg-surface-container-high text-primary-container hover:bg-primary-fixed font-label-md text-label-md transition-colors flex items-center gap-1.5 cursor-pointer" data-testid="different" type="button" onClick={() => emailInput.current.focus()}>
                        <Icon name="edit" className="text-[16px]" />
                        <span>{t('Use a different email')}</span>
                      </button>
                      <button className={cx('text-error hover:bg-error-container/40 px-3 py-2 rounded-lg font-label-md text-label-md transition-colors cursor-pointer flex items-center gap-1', 'disabled:opacity-60')} data-testid="cancelChange" type="button" onClick={cancelChange} disabled={cancelling}>
                        <Icon name="close" className="text-[16px]" />
                        <span>{t('Cancel change')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EmailSettings() {
  const { setUser } = useAuth();
  // Fetch the latest account first: a change may have been requested on another device.
  const { data, error, retry } = useAsync(async () => {
    const response = await api('/users/me');
    setUser(response.data.user);
    return response;
  }, []);

  if (error) return <ErrorCard error={error} onRetry={retry} />;
  return data ? <EmailForm /> : <Loading />;
}
