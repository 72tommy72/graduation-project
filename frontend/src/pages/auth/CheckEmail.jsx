import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { cx } from '../../lib/format.js';
import EyeScanArt from '../../components/EyeScanArt.jsx';
import Logo from '../../components/Logo.jsx';
import { t } from '../../i18n/index.jsx';

const COOLDOWN_SECONDS = 45;

export default function CheckEmail() {
  const { lastEmail } = useAuth();
  const toast = useToast();
  const [secondsLeft, setSecondsLeft] = useState(COOLDOWN_SECONDS);
  const [busy, run] = useAction();

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  if (!lastEmail) return <Navigate to="/login" replace />;

  const resend = () =>
    run(async () => {
      await api('/auth/resend-activation', { method: 'POST', body: { email: lastEmail } });
      toast(t('If an account matches this email, a message has been sent to it.'));
      setSecondsLeft(COOLDOWN_SECONDS);
    });

  return (
    <div className="flex flex-col w-full">
      <div className="min-h-[calc(100vh-2rem)] w-full flex flex-col lg:flex-row">
        <div className="relative w-full lg:w-[45%] bg-gradient-to-br from-primary via-primary-container to-secondary flex flex-col justify-between p-8 md:p-12 lg:p-16 text-on-primary overflow-hidden">
          <div className="absolute -top-24 -start-24 w-96 h-96 rounded-full bg-secondary-container/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -end-24 w-96 h-96 rounded-full bg-primary-fixed/15 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-surface-container-lowest p-1.5 shadow-sm flex items-center justify-center">
              <Logo className="w-full h-full" />
            </div>
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm text-on-primary tracking-tight">Anemia Check</span>
              <span className="font-caption text-caption text-primary-fixed/80">{t('Non-Invasive Screening')}</span>
            </div>
          </div>
          <div className="relative z-10 my-10 lg:my-auto flex flex-col items-center">
            <div className="relative w-full max-w-sm aspect-4/3 rounded-xl bg-surface-container-lowest/10 backdrop-blur-sm p-4 shadow-xl flex items-center justify-center">
              <div className="absolute top-3 end-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/60 text-primary-fixed font-caption text-caption">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary-container animate-pulse" />
                {' '}
                {t('Non-Invasive')}
              </div>
              <EyeScanArt />
            </div>
            <div className="mt-8 text-center max-w-sm">
              <p className="font-headline-md text-headline-md text-on-primary leading-snug">{t('Almost there.')}</p>
              <p className="mt-2 font-body-md text-body-md text-primary-fixed/90 font-light">{t('Confirm your email to start screening.')}</p>
            </div>
          </div>
        </div>
        <div className="w-full lg:w-[55%] bg-surface flex items-center justify-center p-6 md:p-12 lg:p-16">
          <div className="w-full max-w-[420px] bg-surface-container-lowest rounded-xl p-8 md:p-9 shadow-md flex flex-col items-center text-center">
            <div className="relative flex items-center justify-center">
              <div className="w-20 h-20 rounded-full bg-surface-container flex items-center justify-center text-primary-container shadow-sm">
                <Icon name="mark_email_read" className="text-[36px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
              </div>
              <div className="absolute -top-1 -end-1 w-6 h-6 rounded-full bg-primary-fixed flex items-center justify-center shadow-xs">
                <Icon name="bolt" className="text-primary text-[14px]" />
              </div>
            </div>
            <h2 className="mt-5 font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">{t('Confirm your email')}</h2>
            <p className="mt-2.5 font-body-md text-body-md text-on-surface-variant leading-relaxed max-w-sm">
              {t('We sent a confirmation link to {email}. Open it to activate your account. The link expires in 24 hours.', {
                email: <span className="font-semibold text-on-surface" data-testid="email"><bdi>{lastEmail}</bdi></span>,
              })}
            </p>
            <div className="w-full my-5 p-3 rounded-lg bg-surface-container-low flex items-center justify-between font-label-sm text-label-sm">
              <div className="flex items-center gap-2 text-on-surface">
                <span className="w-5 h-5 rounded-full bg-secondary text-on-secondary flex items-center justify-center text-[11px] font-bold">2</span>
                <span>{t('Email verification')}</span>
              </div>
              <span className="text-on-secondary-fixed-variant font-medium text-[12px] bg-secondary-fixed/50 px-2 py-0.5 rounded-full">{t('Step 2 of 3')}</span>
            </div>
            <div className="w-full flex flex-col gap-3">
              <button className={cx('h-11 w-full rounded-lg bg-surface-container text-outline font-label-md text-label-md flex items-center justify-center gap-2 cursor-not-allowed select-none transition-all duration-200', secondsLeft > 0 && 'opacity-60')} data-testid="resend" disabled={secondsLeft > 0 || busy} id="resendBtn" type="button" onClick={resend}>
                <Icon name="update" className="text-[18px]" />
                <span data-testid="countdown" id="countdownText">{secondsLeft > 0 ? t('Resend in 0:{seconds}', { seconds: String(secondsLeft).padStart(2, '0') }) : t('Resend email')}</span>
              </button>
              <Link className="py-2.5 font-label-md text-label-md text-primary font-medium hover:underline flex items-center justify-center gap-1.5 transition-colors group" to="/login">
                <Icon name="arrow_back" className="text-[18px] group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 transition-transform" />
                {' '}
                {t('Back to log in')}
              </Link>
            </div>
            <div className="w-full mt-6 p-3.5 rounded-lg bg-surface-container-low text-start flex items-start gap-2.5">
              <Icon name="info" className="text-outline text-[18px] shrink-0 mt-0.5" />
              <p className="font-caption text-caption text-on-surface-variant leading-snug">
                {t('Can’t find it? Check your spam or promotions folder, or ensure {email} is typed correctly.', {
                  email: <span className="text-on-surface font-medium" data-testid="email2"><bdi>{lastEmail}</bdi></span>,
                })}
              </p>
            </div>
            <div className="w-full pt-6 mt-4 flex items-center justify-center gap-4 font-caption text-caption text-outline">
              <Link className="hover:text-primary transition-colors" to="/register">{t('Use a different email')}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
