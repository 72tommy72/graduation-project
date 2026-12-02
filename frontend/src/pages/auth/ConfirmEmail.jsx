import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { useToastError } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { useLinkToken } from '../../hooks/useLinkToken.js';
import { cx } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

function ConfirmEmailView({ token }) {
  const [status, setStatus] = useState(token ? 'processing' : 'invalid');
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, bind] = useFields({ email: '' });
  const toastError = useToastError();
  const [resending, run] = useAction();
  const started = useRef(false);

  const confirm = async () => {
    setFailed(false);
    try {
      await api('/auth/confirm-email', { method: 'POST', body: { token } });
      setStatus('success');
    } catch (err) {
      if (['INVALID_OR_EXPIRED_LINK', 'VALIDATION_ERROR'].includes(err.code)) {
        setStatus('invalid');
      } else {
        // Temporary failure: the link is still good, so offer to try it again.
        toastError(err);
        setFailed(true);
      }
    }
  };

  useEffect(() => {
    // The link works once, so it is sent once (also under React's StrictMode).
    if (!token || started.current) return;
    started.current = true;
    confirm();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resend = (event) => {
    event.preventDefault();
    run(async () => {
      await api('/auth/resend-activation', { method: 'POST', body: { email: form.email.trim() } });
      setSent(true);
    });
  };

  return (
    <div className="max-w-[1200px] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl flex flex-col items-center justify-center min-h-[calc(100vh-8rem)]">
      <div className="flex flex-col w-full">
        <div className="relative w-full overflow-hidden pb-space-2xl">
          <div className="absolute -top-32 -start-20 w-96 h-96 rounded-full bg-primary-fixed/30 blur-3xl pointer-events-none" />
          <div className="absolute top-1/3 -end-24 w-80 h-80 rounded-full bg-secondary-fixed/20 blur-3xl pointer-events-none" />
          <div className="absolute bottom-4 start-1/3 w-72 h-72 rounded-full bg-surface-container-high/60 blur-2xl pointer-events-none" />
          <section className="relative z-10 text-center max-w-3xl mx-auto mb-space-xl flex flex-col items-center">
            <h1 className="font-headline-xl text-headline-xl text-primary tracking-tight mb-space-xs" data-testid="title">{t('Email verification')}</h1>
            <p className="font-body-lg text-body-lg text-on-surface-variant max-w-xl">{t('Activating your Anemia Check account.')}</p>
          </section>
          <section className="relative z-10 w-full">
            <div className="flex justify-center w-full">
              {status === 'processing' && (
                <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 sm:p-8 shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] transition-all duration-300 hover:shadow-xl relative overflow-hidden w-full max-w-md" data-testid="processing">
                  <div className="absolute top-0 start-0 end-0 h-1 bg-surface-container-high">
                    <div className="h-full bg-primary-container w-2/3 animate-[pulse_2s_cubic-bezier(0.4,0,0.6,1)_infinite]" />
                  </div>
                  <div className="my-space-md flex flex-col items-center justify-center min-h-[140px]">
                    <div className="relative w-20 h-20 flex items-center justify-center">
                      <svg className="animate-spin w-20 h-20 text-surface-container-high" fill="none" viewBox="0 0 80 80">
                        <circle cx="40" cy="40" r="34" stroke="currentColor" strokeLinecap="round" strokeWidth="6" />
                        <circle cx="40" cy="40" r="34" stroke="#630E2B" strokeDasharray="75 140" strokeDashoffset="10" strokeLinecap="round" strokeWidth="6" />
                      </svg>
                      <div className="absolute flex items-center justify-center w-10 h-10 rounded-full bg-primary-fixed/40 text-primary-container">
                        <Icon name="sync" className="text-[20px]" />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col justify-between mt-space-sm">
                    <div>
                      <h2 className="font-headline-md text-headline-md text-primary tracking-tight text-center mb-space-xs">{t('Confirming your email…')}</h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant text-center leading-relaxed">{t('Please wait while we verify your link.')}</p>
                    </div>
                    {failed && (
                      <button type="button" onClick={confirm} className="mt-4 h-11 px-4 rounded-[10px] bg-primary-container text-on-primary">
                        {t('Try again')}
                      </button>
                    )}
                  </div>
                </article>
              )}
              {status === 'success' && (
                <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 sm:p-8 shadow-[0_4px_24px_-2px_rgba(31,122,77,0.12),0_2px_8px_-1px_rgba(0,0,0,0.04)] transition-all duration-300 hover:shadow-xl relative overflow-hidden w-full max-w-md" data-testid="success">
                  <div className="absolute top-0 start-0 end-0 h-1.5 bg-[#1F7A4D]" />
                  <div className="my-space-md flex flex-col items-center justify-center min-h-[140px]">
                    <div className="relative w-20 h-20 rounded-full bg-[#E8F5E9] flex items-center justify-center shadow-inner">
                      <Icon name="verified_user" className="text-[44px] text-[#1F7A4D]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                      <div className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-[#1F7A4D] text-white flex items-center justify-center shadow-md">
                        <Icon name="check" className="text-[16px]" />
                      </div>
                    </div>
                    <div className="mt-4 flex items-center gap-1.5 text-[#1F7A4D] font-label-sm text-label-sm font-semibold">
                      <span />
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col justify-between mt-space-sm">
                    <div>
                      <h2 className="font-headline-md text-headline-md text-primary tracking-tight text-center mb-space-xs">{t('Email confirmed')}</h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant text-center leading-relaxed mb-space-md">
                        {t('Your account is active. You can now log in.')}
                      </p>
                    </div>
                    <div className="flex flex-col gap-space-sm mt-space-md">
                      <Link className="w-full h-11 px-5 rounded-[10px] bg-primary-container text-on-primary font-body-lg text-body-lg font-semibold flex items-center justify-center gap-2 hover:bg-primary transition-all duration-200 active:scale-[0.98] shadow-sm" to="/login">
                        <span>{t('Log in')}</span>
                        <Icon name="arrow_forward" className="text-[18px]" />
                      </Link>
                    </div>
                  </div>
                </article>
              )}
              {status === 'invalid' && (
                <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 sm:p-8 shadow-[0_4px_24px_-2px_rgba(183,121,31,0.12),0_2px_8px_-1px_rgba(0,0,0,0.04)] transition-all duration-300 hover:shadow-xl relative overflow-hidden w-full max-w-md" data-testid="invalid">
                  <div className="absolute top-0 start-0 end-0 h-1.5 bg-[#B7791F]" />
                  <div className="my-space-md flex flex-col items-center justify-center min-h-[140px]">
                    <div className="relative w-20 h-20 rounded-full bg-[#FEF3C7] flex items-center justify-center shadow-inner">
                      <Icon name="timer_off" className="text-[44px] text-[#B7791F]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                      <div className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-[#B7791F] text-white flex items-center justify-center shadow-md">
                        <Icon name="priority_high" className="text-[16px]" />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col justify-between mt-space-sm">
                    <div>
                      <h2 className="font-headline-md text-headline-md text-primary tracking-tight text-center mb-space-xs">{t('Link is invalid or expired')}</h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant text-center leading-relaxed mb-space-md">
                        {t('Confirmation links expire after 24 hours. Enter your email to get a new one.')}
                      </p>
                      <form className="flex flex-col gap-2.5" data-testid="resendForm" id="resend-form" onSubmit={resend}>
                        <div className="flex flex-col gap-1">
                          <label className="font-label-sm text-label-sm text-on-surface font-medium flex items-center justify-between" htmlFor="email-recovery">
                            <span>{t('Email address')}</span>
                          </label>
                          <div className="relative">
                            <Icon name="mail" className="absolute start-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant" />
                            <input className="w-full h-11 ps-10 pe-3 rounded-[10px] bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary-container transition-all" id="email-recovery" name="email" placeholder={t('name@example.com')} required type="email" {...bind('email')} />
                          </div>
                        </div>
                        <button className={cx('w-full h-11 mt-1 px-5 rounded-[10px] bg-primary-container text-on-primary font-body-lg text-body-lg font-semibold flex items-center justify-center gap-2 hover:bg-primary transition-all duration-200 active:scale-[0.98] shadow-sm cursor-pointer', 'disabled:opacity-60')} id="resend-btn" type="submit" disabled={resending}>
                          <Icon name="send" className="text-[18px]" />
                          <span>{t('Send a new link')}</span>
                        </button>
                      </form>
                      {sent && (
                        <div className="mt-2 p-2.5 bg-[#E8F5E9] rounded-lg text-[#1F7A4D] font-caption text-caption items-center gap-2" data-testid="sent" id="resend-toast">
                          <Icon name="task_alt" className="text-[16px]" />
                          {' '}
                          <span>{t('If an account matches this email, a new link has been sent.')}</span>
                        </div>
                      )}
                    </div>
                    <div className="mt-space-md pt-space-xs text-center" />
                  </div>
                </article>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ConfirmEmail() {
  const token = useLinkToken();
  // A new link starts the page again.
  return <ConfirmEmailView key={token ?? 'none'} token={token} />;
}
