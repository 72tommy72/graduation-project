import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { cx } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

export default function ForgotPassword() {
  const { user, lastEmail, setLastEmail } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, bind] = useFields({ email: lastEmail || user?.email || '' });
  const [busy, run] = useAction();

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const email = form.email.trim();
      await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setLastEmail(email);
      toast(t('If an account matches this email, a code has been sent to it.'));
      navigate('/reset-password');
    });
  };

  return (
    <div className="w-full max-w-[420px] mx-auto">
      <div className="flex flex-col w-full">
        <div className="relative bg-surface-container-lowest rounded-xl shadow-xl p-space-lg lg:p-space-xl overflow-hidden transition-all duration-300">
          <div className="absolute -top-16 -end-16 w-36 h-36 rounded-full bg-secondary-fixed/30 blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-space-lg">
            <Link className="inline-flex items-center gap-space-xs text-primary-container font-label-md text-label-md hover:text-primary transition-colors group" to={user ? '/settings/password' : '/login'}>
              <Icon name="arrow_back" className="text-[18px] transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" />
              <span>{t('Back to log in')}</span>
            </Link>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse" />
              {' '}
              {t('Step 1 of 2')}
            </span>
          </div>
          <div className="mb-space-lg">
            <div className="w-11 h-11 rounded-lg bg-primary-fixed flex items-center justify-center text-primary-container mb-space-sm shadow-sm">
              <Icon name="lock_reset" className="text-[24px]" />
            </div>
            <h2 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">{t('Forgot your password?')}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">
              {t("Enter your email and we'll send you a 6-digit verification code to reset your password.")}
            </p>
          </div>
          <form className="space-y-space-md" id="recovery-form" onSubmit={submit}>
            <div>
              <div className="flex items-center justify-between mb-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface flex items-center gap-1" htmlFor="recovery-email">
                  {t('Email address')}
                  <span className="text-secondary text-[12px]">*</span>
                </label>
              </div>
              <div className="relative rounded-lg bg-surface-container-lowest transition-all">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-on-surface-variant">
                  <Icon name="mail" className="text-[20px]" />
                </div>
                <input autoComplete="email" className="w-full h-11 ps-11 pe-10 rounded-lg bg-surface-container-lowest text-on-surface font-body-md text-body-md placeholder-outline focus:outline-none focus:bg-surface-container-lowest shadow-sm transition-all" id="recovery-email" name="email" placeholder={t('name@example.com')} required style={{ boxShadow: '0 0 0 1px #DAC0C4' }} type="email" {...bind('email')} />
              </div>
            </div>
            <div className="pt-space-xs">
              <button className={cx('w-full h-11 rounded-lg bg-primary-container text-on-primary font-headline-sm text-headline-sm flex items-center justify-center gap-space-xs transition-all duration-150 hover:bg-primary active:scale-[0.98] shadow-md shadow-primary-container/20 cursor-pointer', 'disabled:opacity-60')} id="submit-btn" type="submit" disabled={busy}>
                <span id="btn-text">{t('Send code')}</span>
                <Icon name="arrow_forward" className="text-[20px]" id="btn-icon" />
                <Icon name="progress_activity" className="hidden text-[20px] animate-spin" id="btn-spinner" />
              </button>
            </div>
          </form>
          <div className="mt-space-md p-space-sm rounded-lg bg-surface-container-low flex items-start gap-space-xs">
            <Icon name="schedule" className="text-[18px] text-primary-container mt-0.5 shrink-0" />
            <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
              {t('If an account exists for this email, the code arrives within a minute. Make sure to check your spam or junk folder.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
