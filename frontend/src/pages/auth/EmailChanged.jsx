import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useLinkToken } from '../../hooks/useLinkToken.js';
import { errorText } from '../../lib/errors.js';
import { t } from '../../i18n/index.jsx';

function EmailChangedView({ token }) {
  const { endSession } = useAuth();
  const [status, setStatus] = useState(token ? 'processing' : 'invalid');
  const [failure, setFailure] = useState(null);
  const [email, setEmail] = useState('');
  const started = useRef(false);

  const confirm = async () => {
    setFailure(null);
    try {
      const { data } = await api('/auth/confirm-email-change', { method: 'POST', body: { token } });
      endSession(); // the server signs out every device
      setEmail(data.user.email);
      setStatus('success');
    } catch (err) {
      if (['INVALID_OR_EXPIRED_LINK', 'VALIDATION_ERROR', 'EMAIL_IN_USE'].includes(err.code)) setStatus('invalid');
      else setFailure(err);
    }
  };

  useEffect(() => {
    // The link works once, so it is sent once (also under React's StrictMode).
    if (!token || started.current) return;
    started.current = true;
    confirm();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="max-w-[1200px] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl flex flex-col items-center justify-center min-h-[calc(100vh-8rem)]">
      <div className="flex flex-col w-full">
        <div className="w-full flex flex-col items-center justify-center py-space-xl">
          <div className="flex justify-center w-full">
            {status === 'success' && (
              <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl shadow-xl shadow-primary-container/5 p-space-lg md:p-space-xl flex flex-col relative overflow-hidden w-full max-w-lg" data-testid="success">
                <div className="absolute -top-24 -end-24 w-48 h-48 rounded-full bg-secondary-fixed/30 blur-2xl pointer-events-none" />
                <div className="flex items-center justify-between mb-space-lg">
                  <div className="w-16 h-16 rounded-full bg-[#EAF4EE] flex items-center justify-center text-[#1F7A4D] shadow-sm">
                    <Icon name="check_circle" className="text-[32px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-label-sm font-label-sm bg-[#EAF4EE] text-[#1F7A4D]">
                    <Icon name="verified" className="text-[16px]" />
                    {' '}
                    {t('Identity Verified')}
                  </span>
                </div>
                <div className="flex flex-col gap-space-xs mb-space-lg">
                  <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">{t('Email updated')}</h1>
                  <p className="font-body-md text-body-md text-on-surface-variant">
                    {t('Your new email address is confirmed. For your security you’ve been signed out on all devices — log in again with {email}.', {
                      email: <span className="font-body-lg text-body-lg text-on-surface font-semibold" data-testid="email"><bdi>{email}</bdi></span>,
                    })}
                  </p>
                </div>
                <div className="bg-surface-container-low rounded-xl p-space-md flex items-start gap-space-sm mb-space-xl">
                  <div className="p-1 rounded-lg bg-surface-container-high text-primary-container shrink-0 mt-0.5">
                    <Icon name="shield_lock" className="text-[20px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label-sm text-label-sm text-on-surface font-semibold">{t('Active Sessions Invalidated')}</span>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5 leading-snug">{t('All devices were signed out for your security.')}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-space-md">
                  <Link className="w-full h-11 px-5 rounded-[10px] bg-primary-container text-on-primary hover:bg-primary transition-all duration-200 font-label-md text-label-md flex items-center justify-center gap-space-sm shadow-md shadow-primary-container/20 active:scale-[0.98]" to="/login">
                    <span>{t('Log in with new email')}</span>
                    <Icon name="arrow_forward" className="text-[18px]" />
                  </Link>
                </div>
              </div>
            )}
            {status === 'invalid' && (
              <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl shadow-xl shadow-primary-container/5 p-space-lg md:p-space-lg flex flex-col relative opacity-95 w-full max-w-lg" data-testid="invalid">
                <div className="w-12 h-12 rounded-full bg-[#FEF3C7] flex items-center justify-center text-[#B7791F] mb-space-md shadow-sm">
                  <Icon name="history_toggle_off" className="text-[26px]" />
                </div>
                <div className="flex flex-col gap-space-xs mb-space-md">
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('This link is invalid or has expired')}</h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">{t('This email change link has already been used or has expired.')}</p>
                </div>
                <div className="bg-surface-container-low rounded-lg p-space-sm mb-space-lg flex items-center gap-space-sm">
                  <Icon name="info" className="text-[#B7791F] text-[18px] shrink-0" />
                </div>
                <div className="flex flex-col gap-space-sm mt-auto">
                  <Link className="w-full h-11 px-5 rounded-[10px] bg-surface-container-high text-primary-container hover:bg-surface-variant transition-all duration-200 font-label-md text-label-md flex items-center justify-center gap-space-sm active:scale-[0.98]" to="/login">
                    <Icon name="arrow_back" className="text-[18px]" />
                    <span>{t('Log in')}</span>
                  </Link>
                  <p className="font-caption text-caption text-on-surface-variant text-center">{t('Log in and request the change again from Settings.')}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {status === 'processing' && (
        <p className="text-center p-8">
          {failure ? errorText(failure) : t('Confirming your new email…')}{' '}
          {failure && (
            <button type="button" onClick={confirm} className="underline text-primary-container">
              {t('Try again')}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

export default function EmailChanged() {
  const token = useLinkToken();
  return <EmailChangedView key={token ?? 'none'} token={token} />;
}
