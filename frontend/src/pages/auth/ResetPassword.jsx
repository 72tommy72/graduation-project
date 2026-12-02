import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { errorText } from '../../lib/errors.js';
import { cx } from '../../lib/format.js';
import { passwordRules } from '../../lib/passwords.js';
import { t } from '../../i18n/index.jsx';

export default function ResetPassword() {
  const { lastEmail, setLastEmail, endSession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  // Opened directly: ask which account the code belongs to.
  const [askEmail] = useState(() => !lastEmail);
  const [form, bind] = useFields({ email: lastEmail, code: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, run] = useAction((err) => setError(errorText(err)));
  const [sending, runSend] = useAction();
  const rules = passwordRules(form.password);

  const sendNewCode = () =>
    runSend(async () => {
      const email = form.email.trim();
      if (!email) {
        toast(t('Enter your email first.'), 'error');
        return;
      }
      await api('/auth/forgot-password', { method: 'POST', body: { email } });
      toast(t('If an account matches this email, a new code has been sent.'));
    });

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      setError('');
      const code = form.code.trim();
      if (!/^\d{6}$/.test(code)) {
        setError(t('Enter the 6-digit code.'));
        return;
      }
      const email = form.email.trim();
      const { password, confirmPassword } = form;
      await api('/auth/reset-password', { method: 'POST', body: { email, code, password, confirmPassword } });
      setLastEmail(email);
      endSession();
      toast(t('Password updated. Log in with your new password.'));
      navigate('/login', { replace: true });
    });
  };

  return (
    <div className="w-full max-w-[420px] mx-auto">
      <div className="flex flex-col w-full">
        <div className="bg-surface-container-lowest rounded-xl shadow-xl p-space-lg lg:p-space-xl flex flex-col gap-space-md">
          <div className="flex items-center justify-between">
            <Link className="inline-flex items-center gap-space-xs text-primary-container font-label-md text-label-md hover:underline group" to="/login">
              <Icon name="arrow_back" className="text-[18px] transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" />
              <span>{t('Back to log in')}</span>
            </Link>
            <span className="font-caption text-caption text-on-surface-variant flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              {' '}
              {t('Step 2 of 2')}
            </span>
          </div>
          <div>
            <h2 className="font-headline-lg text-headline-lg text-on-surface tracking-tight mb-space-xs">{t('Enter your code')}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant">
              {t('We sent a 6-digit code to {email}.', {
                email: <span className="font-body-lg text-body-lg text-on-surface font-semibold" data-testid="email"><bdi>{lastEmail || t('your email')}</bdi></span>,
              })}
            </p>
          </div>
          {error && (
            <div className="bg-error-container/40 rounded-lg p-space-sm flex items-start gap-space-sm text-error" data-testid="errorBox" role="alert">
              <Icon name="error" className="text-[20px] shrink-0 mt-0.5" style={{ fontVariationSettings: '\'FILL\' 1' }} />
              <div className="flex flex-col">
                <span className="font-label-sm text-label-sm font-semibold text-error">{t('Verification Error')}</span>
                <span className="font-caption text-caption text-on-error-container" data-testid="errorText">{error}</span>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-space-sm">
            <label className="font-label-sm text-label-sm text-on-surface font-medium">{t('Verification Code')}</label>
            <div className="w-full" id="otp-container">
              <input aria-label={t('6-digit code')} autoComplete="one-time-code" className="w-full h-14 text-center tracking-[0.6em] text-[24px] rounded-xl bg-surface-container-low focus:outline-none focus:ring-2 focus:ring-primary-container" data-testid="code" inputMode="numeric" maxLength="6" name="code" pattern="[0-9]{6}" placeholder="••••••" required {...bind('code')} form="reset-form" />
            </div>
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1 text-on-surface-variant">
                <Icon name="schedule" className="text-[16px]" />
                <span className="font-caption text-caption">
                  {t('Codes expire after')}
                  {' '}
                  <span className="font-medium text-on-surface">{t('10 minutes')}</span>
                </span>
              </div>
              <button className="font-caption text-caption font-semibold text-primary-container hover:underline" data-testid="newCode" type="button" onClick={sendNewCode} disabled={sending}>
                {t('Send a new code')}
              </button>
            </div>
          </div>
          <form className="flex flex-col gap-space-md" id="reset-form" onSubmit={submit}>
            {askEmail && (
              <input type="email" required placeholder={t('Email address')} aria-label={t('Email address')} {...bind('email')} className="w-full h-11 px-3 rounded-[10px] bg-surface-container-low mb-3" />
            )}
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="new-password">{t('New password')}</label>
              <div className="relative flex items-center">
                <input autoComplete="new-password" className="w-full h-11 px-space-md pe-11 rounded-lg bg-surface-container-low text-body-md font-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest transition-colors" id="new-password" name="password" type={showPassword ? 'text' : 'password'} {...bind('password')} />
                <button aria-label={t('Show or hide password')} className="absolute end-3 text-on-surface-variant hover:text-on-surface p-1 flex items-center justify-center" data-testid="togglePassword" type="button" onClick={() => setShowPassword((shown) => !shown)}>
                  <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                </button>
              </div>
              <div className="bg-surface-container-low/70 rounded-lg p-space-sm flex flex-col gap-1.5 mt-1">
                <div className={cx('flex items-center gap-space-xs text-[#1F7A4D]', rules.len && 'rule-met')} data-rule="len">
                  <Icon name={rules.len ? 'check' : 'radio_button_unchecked'} className="text-[16px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  <span className="font-caption text-caption font-medium">{t('At least 8 characters')}</span>
                </div>
                <div className={cx('flex items-center gap-space-xs text-[#1F7A4D]', rules.letter && 'rule-met')} data-rule="letter">
                  <Icon name={rules.letter ? 'check' : 'radio_button_unchecked'} className="text-[16px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  <span className="font-caption text-caption font-medium">{t('Contains a letter')}</span>
                </div>
                <div className={cx('flex items-center gap-space-xs text-[#1F7A4D]', rules.number && 'rule-met')} data-rule="number">
                  <Icon name={rules.number ? 'check' : 'radio_button_unchecked'} className="text-[16px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  <span className="font-caption text-caption font-medium">{t('Contains a number')}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="confirm-password">{t('Confirm new password')}</label>
              <div className="relative flex items-center">
                <input autoComplete="new-password" className="w-full h-11 px-space-md pe-11 rounded-lg bg-surface-container-low text-body-md font-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest transition-colors" id="confirm-password" name="confirmPassword" type={showConfirm ? 'text' : 'password'} {...bind('confirmPassword')} />
                <button aria-label={t('Show or hide password')} className="absolute end-3 text-on-surface-variant hover:text-on-surface p-1 flex items-center justify-center" data-testid="toggleConfirm" type="button" onClick={() => setShowConfirm((shown) => !shown)}>
                  <Icon name={showConfirm ? 'visibility_off' : 'visibility'} className="text-[20px]" />
                </button>
              </div>
            </div>
            <button className={cx('w-full h-11 rounded-lg bg-primary-container text-on-primary font-label-md text-label-md hover:bg-primary transition-all duration-150 active:scale-[0.98] shadow-md hover:shadow-lg flex items-center justify-center gap-space-xs mt-1', 'disabled:opacity-60')} type="submit" disabled={busy}>
              <span>{t('Reset password')}</span>
              <Icon name="lock_reset" className="text-[18px]" />
            </button>
            <div className="bg-surface-container-low rounded-lg p-3 flex items-start gap-space-sm">
              <div className="p-1 rounded-full bg-surface-container text-on-surface-variant shrink-0 mt-0.5">
                <Icon name="security" className="text-[16px]" />
              </div>
              <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                {t("For your security, you'll be signed out on all devices. You will need to log back in using your new credentials.")}
              </p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
