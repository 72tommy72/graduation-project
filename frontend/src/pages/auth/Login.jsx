import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { errorText } from '../../lib/errors.js';
import { cx } from '../../lib/format.js';
import EyeScanArt from '../../components/EyeScanArt.jsx';
import Logo from '../../components/Logo.jsx';
import { t } from '../../i18n/index.jsx';

export default function Login() {
  const { login, lastEmail, setLastEmail } = useAuth();
  const toast = useToast();
  const [form, bind] = useFields({ email: lastEmail, password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, run] = useAction((err) => {
    if (err.code === 'ACCOUNT_NOT_CONFIRMED') setUnconfirmed(true);
    else setError(err);
  });
  const [resending, runResend] = useAction();

  // After a successful login the <GuestOnly> route guard moves to the next page.
  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      setError(null);
      setUnconfirmed(false);
      await login(form.email.trim(), form.password);
      setLastEmail('');
    });
  };

  const resend = () =>
    runResend(async () => {
      await api('/auth/resend-activation', { method: 'POST', body: { email: form.email.trim() } });
      toast(t('If an account matches this email, a message has been sent to it.'));
    });

  return (
    <div className="flex flex-col w-full">
      <div className="min-h-[calc(100vh-64px)] w-full flex flex-col lg:flex-row bg-surface">
        <div className="relative w-full lg:w-[45%] bg-gradient-to-br from-primary-container via-primary-container to-secondary flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-on-primary overflow-hidden shadow-2xl">
          <div className="absolute -top-24 -start-24 w-96 h-96 rounded-full bg-secondary-container/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -end-20 w-80 h-80 rounded-full bg-primary/30 blur-2xl pointer-events-none" />
          <div className="relative z-10 flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-surface-container-lowest/15 backdrop-blur-sm p-2 flex items-center justify-center shadow-inner">
              <Logo className="w-full h-full" />
            </div>
            <div>
              <span className="font-headline-md text-headline-md tracking-tight block text-on-primary font-bold">Anemia Check</span>
              {' '}
              <span className="font-caption text-caption text-primary-fixed tracking-wide uppercase text-[11px] font-semibold">{t('Non-Invasive Screening')}</span>
            </div>
          </div>
          <div className="relative z-10 my-auto py-10 flex flex-col items-center max-w-lg mx-auto w-full">
            <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-surface-container-lowest/10 backdrop-blur-md p-4 shadow-xl flex items-center justify-center">
              <EyeScanArt />
              <div className="absolute bottom-6 start-6 end-6 px-4 py-2.5 rounded-lg bg-tertiary-container/85 backdrop-blur-md text-on-tertiary flex items-center gap-3 text-start">
                <Icon name="verified" className="text-secondary-container text-xl" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                <p className="font-caption text-caption text-surface-container-lowest leading-tight">{t('Photo-based screening of the inner lower eyelid.')}</p>
              </div>
            </div>
            <div className="mt-8 text-center sm:text-start w-full">
              <h1 className="font-headline-lg text-headline-lg text-on-primary font-semibold tracking-tight leading-snug">
                {t('Welcome back.')}
                <br />
                {t('Your results are waiting.')}
              </h1>
              <p className="mt-2 font-body-sm text-body-sm text-primary-fixed-dim leading-relaxed max-w-md">
                {t('Log in to see your screening results and history.')}
              </p>
            </div>
          </div>
        </div>
        <div className="w-full lg:w-[55%] bg-surface flex items-center justify-center p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-[420px] bg-surface-container-lowest rounded-2xl p-7 sm:p-9 shadow-[0_4px_20px_-2px_rgba(99,14,43,0.06),0_2px_8px_-1px_rgba(0,0,0,0.04)]">
            <div className="mb-6">
              <h2 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">{t('Log in')}</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{t('Access your screening results and profile')}</p>
            </div>
            <div className="space-y-2.5 mb-6" id="notification-stack">
              {error && (
                <div className="bg-error-container/60 rounded-xl p-3 flex items-start gap-2.5 shadow-sm" data-testid="errorBox" role="alert">
                  <Icon name="error" className="text-error text-xl shrink-0 mt-0.5" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  <div className="flex-1">
                    <p className="font-label-md text-label-md text-on-error-container font-medium" data-testid="errorTitle">{errorText(error)}</p>
                    <p className="font-caption text-caption text-on-error-container/80 mt-0.5" data-testid="errorText">
                      {error.code === 'INVALID_CREDENTIALS' ? t('Check your email and password, then try again.') : ''}
                    </p>
                  </div>
                </div>
              )}
              {unconfirmed && (
                <div className="bg-[#FEF9EE] rounded-xl p-3 flex items-center justify-between gap-3 text-warning shadow-sm" data-testid="unconfirmed">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="mark_email_unread" className="text-[#B7791F] text-lg shrink-0" />
                    <p className="font-caption text-caption text-[#8B5E14] font-medium truncate">{t('Please confirm your email first.')}</p>
                  </div>
                  <button className="shrink-0 font-label-sm text-label-sm text-primary-container font-semibold hover:underline focus:outline-none focus:ring-2 focus:ring-primary-container rounded" data-testid="resend" type="button" onClick={resend} disabled={resending}>
                    {t('Resend confirmation email')}
                  </button>
                </div>
              )}
            </div>
            <form className="space-y-4" onSubmit={submit}>
              <div>
                <label className="block font-label-sm text-label-sm text-on-surface font-medium mb-1.5" htmlFor="email">{t('Email address')}</label>
                <div className="relative">
                  <input autoComplete="email" className="w-full h-11 px-3.5 bg-surface-container-lowest text-body-md font-body-md text-on-surface rounded-xl placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary-container transition shadow-sm" id="email" name="email" placeholder={t('name@example.com')} required type="email" {...bind('email')} />
                  <Icon name="mail" className="absolute end-3.5 top-1/2 -translate-y-1/2 text-outline pointer-events-none text-xl" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-label-sm text-label-sm text-on-surface font-medium" htmlFor="password">{t('Password')}</label>
                  <Link className="font-label-sm text-label-sm text-primary-container font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary-container rounded" to="/forgot-password">
                    {t('Forgot password?')}
                  </Link>
                </div>
                <div className="relative">
                  <input autoComplete="current-password" className="w-full h-11 ps-3.5 pe-11 bg-surface-container-lowest text-body-md font-body-md text-on-surface rounded-xl placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary-container transition shadow-sm" id="password" name="password" placeholder="••••••••••••" required type={showPassword ? 'text' : 'password'} {...bind('password')} />
                  <button aria-label={t('Show or hide password')} className="absolute end-2 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center text-outline hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-primary-container rounded-lg" data-testid="togglePassword" id="toggle-password" type="button" onClick={() => setShowPassword((shown) => !shown)}>
                    <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="text-xl" id="eye-icon" />
                  </button>
                </div>
              </div>
              <div className="flex items-center pt-1" />
              <div className="pt-2">
                <button className={cx('w-full h-11 bg-primary-container hover:bg-[#4E0B22] active:scale-[0.98] text-on-primary font-body-lg text-body-lg rounded-xl font-medium transition duration-150 flex items-center justify-center gap-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2', 'disabled:opacity-60')} type="submit" disabled={busy}>
                  <span>{t('Log in')}</span>
                  <Icon name="arrow_forward" className="text-xl" />
                </button>
              </div>
            </form>
            <div className="mt-8 text-center">
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                {t('New here?')}
                {' '}
                <Link className="font-body-sm text-body-sm text-primary-container font-semibold hover:underline focus:outline-none focus:ring-1 focus:ring-primary-container rounded" to="/register">
                  {t('Create an account')}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
