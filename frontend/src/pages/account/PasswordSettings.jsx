import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import SettingsNavLinks from '../../components/SettingsNavLinks.jsx';
import { useToast, useToastError } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { cx } from '../../lib/format.js';
import { passwordRules } from '../../lib/passwords.js';
import { t } from '../../i18n/index.jsx';

const EMPTY = { currentPassword: '', password: '', confirmPassword: '' };

export default function PasswordSettings() {
  const toast = useToast();
  const toastError = useToastError();
  const [form, bind, setForm] = useFields(EMPTY);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [wrongPassword, setWrongPassword] = useState(false);
  const [busy, run] = useAction((err) => (err.code === 'WRONG_PASSWORD' ? setWrongPassword(true) : toastError(err)));
  const rules = passwordRules(form.password);
  const reset = () => {
    setForm(EMPTY);
    setWrongPassword(false);
  };

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      setWrongPassword(false);
      await api('/users/me/password', { method: 'PATCH', body: form });
      reset();
      toast(t('Password changed. Other devices were signed out.'));
    });
  };

  return (
    <div className="max-w-[1120px] mx-auto px-space-xl py-space-xl">
      <div className="flex flex-col w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-space-lg gap-space-sm">
          <div className="flex flex-col">
            <div className="flex items-center gap-space-xs text-on-surface-variant font-caption text-caption mb-1">
              <span>{t('Settings')}</span>
              <Icon name="chevron_right" className="text-[14px]" />
              <span className="text-primary font-label-sm text-label-sm">{t('Security')}</span>
            </div>
            <h1 className="font-headline-lg text-headline-lg text-primary tracking-tight">{t('Account Settings')}</h1>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">
          <nav aria-label={t('Settings categories')} className="lg:col-span-4 flex flex-col gap-space-xs bg-surface-container-low p-space-sm rounded-2xl">
            <SettingsNavLinks current="password" />
          </nav>
          <div className="lg:col-span-8 flex justify-start">
            <div className="w-full max-w-[640px] bg-surface-container-lowest rounded-2xl p-6 md:p-8 shadow-[0_4px_24px_-2px_rgba(99,14,43,0.06),0_2px_8px_-1px_rgba(0,0,0,0.03)] flex flex-col gap-space-lg">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-space-xs text-primary-container font-label-sm text-label-sm mb-1">
                  <Icon name="verified_user" className="text-[18px]" />
                  <span>{t('Account security')}</span>
                </div>
                <h2 className="font-headline-md text-headline-md text-on-surface tracking-tight">{t('Password')}</h2>
                <p className="font-body-md text-body-md text-on-surface-variant">{t('Choose a strong password you do not use anywhere else.')}</p>
              </div>
              <form className="flex flex-col gap-space-lg" id="password-form" onSubmit={submit}>
                <div className="flex flex-col gap-space-xs">
                  <div className="flex justify-between items-baseline">
                    <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="current-pwd">{t('Current password')}</label>
                    <Link className="font-caption text-caption text-secondary hover:underline" to="/forgot-password">{t('Forgot password?')}</Link>
                  </div>
                  <div className="relative flex items-center">
                    <input aria-describedby="current-pwd-error" aria-invalid="true" autoComplete="current-password" className="w-full h-11 px-3.5 pe-11 bg-surface-container-lowest rounded-[10px] font-body-md text-body-md text-on-surface shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-container transition-all" id="current-pwd" name="currentPassword" type={showCurrent ? 'text' : 'password'} {...bind('currentPassword')} />
                    <button aria-label={t('Show or hide password')} className="absolute end-2.5 w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded-md transition-colors" data-testid="toggleCurrent" type="button" onClick={() => setShowCurrent((shown) => !shown)}>
                      <Icon name={showCurrent ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                    </button>
                  </div>
                  {wrongPassword && (
                    <div className="flex items-center gap-1.5 text-error font-caption text-caption pt-0.5" data-testid="currentError" id="current-pwd-error" role="alert">
                      <Icon name="error" className="text-[16px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                      <span>{t('Current password is incorrect')}</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-space-xs">
                  <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="new-pwd">{t('New password')}</label>
                  <div className="relative flex items-center">
                    <input aria-describedby="new-pwd-rules" autoComplete="new-password" className="w-full h-11 px-3.5 pe-11 bg-surface-container-lowest rounded-[10px] font-body-md text-body-md text-on-surface shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-container transition-all" id="new-pwd" name="password" type={showNew ? 'text' : 'password'} {...bind('password')} />
                    <button aria-label={t('Show or hide password')} className="absolute end-2.5 w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded-md transition-colors" data-testid="toggleNew" type="button" onClick={() => setShowNew((shown) => !shown)}>
                      <Icon name={showNew ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                    </button>
                  </div>
                  <div className="bg-surface-container-low/70 rounded-xl p-3.5 mt-1 flex flex-col gap-2" id="new-pwd-rules">
                    <span className="font-caption text-caption text-on-surface-variant font-medium">{t('Password strength requirements:')}</span>
                    <ul className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 font-caption text-caption">
                      <li className={cx('flex items-center gap-1.5 text-on-surface', rules.len && 'rule-met')} data-rule="len">
                        <span className="w-4 h-4 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed shrink-0">
                          <Icon name={rules.len ? 'check' : 'radio_button_unchecked'} className="text-[12px] font-bold" />
                        </span>
                        <span>{t('At least 8 characters')}</span>
                      </li>
                      <li className={cx('flex items-center gap-1.5 text-on-surface', rules.letter && 'rule-met')} data-rule="letter">
                        <span className="w-4 h-4 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed shrink-0">
                          <Icon name={rules.letter ? 'check' : 'radio_button_unchecked'} className="text-[12px] font-bold" />
                        </span>
                        <span>{t('Contains a letter')}</span>
                      </li>
                      <li className={cx('flex items-center gap-1.5 text-on-surface-variant opacity-80', rules.number && 'rule-met')} data-rule="number">
                        <Icon name={rules.number ? 'check' : 'radio_button_unchecked'} className="text-[16px]" />
                        <span>{t('Contains a number')}</span>
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="flex flex-col gap-space-xs">
                  <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="confirm-pwd">{t('Confirm new password')}</label>
                  <div className="relative flex items-center">
                    <input autoComplete="new-password" className="w-full h-11 px-3.5 pe-11 bg-surface-container-lowest rounded-[10px] font-body-md text-body-md text-on-surface shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-container transition-all" id="confirm-pwd" name="confirmPassword" placeholder={t('Re-enter your new password')} type={showConfirm ? 'text' : 'password'} {...bind('confirmPassword')} />
                    <button aria-label={t('Show or hide password')} className="absolute end-2.5 w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded-md transition-colors" data-testid="toggleConfirm" type="button" onClick={() => setShowConfirm((shown) => !shown)}>
                      <Icon name={showConfirm ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                    </button>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-4 rounded-[10px] bg-primary-fixed/40">
                  <div className="w-8 h-8 rounded-full bg-primary-fixed flex items-center justify-center text-primary-container shrink-0 mt-0.5">
                    <Icon name="shield" className="text-[20px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label-sm text-label-sm text-primary font-semibold">{t('Active Session Protection')}</span>
                    <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                      {t("You'll stay signed in here. Your other devices will be signed out immediately.")}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-start gap-space-md pt-2">
                  <button className={cx('w-full sm:w-auto h-11 px-5 rounded-[10px] bg-primary-container text-on-primary font-label-md text-label-md hover:bg-primary active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-sm', 'disabled:opacity-60')} type="submit" disabled={busy}>
                    <Icon name="check_circle" className="text-[18px]" />
                    <span>{t('Update password')}</span>
                  </button>
                  <button className="w-full sm:w-auto h-11 px-5 rounded-[10px] text-on-surface-variant font-label-md text-label-md hover:bg-surface-container hover:text-on-surface transition-all flex items-center justify-center" data-testid="cancel" type="button" onClick={reset}>
                    {t('Cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
