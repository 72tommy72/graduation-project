import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { cx, initials } from '../../lib/format.js';
import { t, useLanguage } from '../../i18n/index.jsx';

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const { setLanguage } = useLanguage();
  const navigate = useNavigate();
  const toast = useToast();
  const fileInput = useRef(null);
  const [form, bind, setForm] = useFields({ userName: user.userName, language: user.language });
  const [uploading, runUpload] = useAction();
  const [removing, runRemove] = useAction();
  const [saving, runSave] = useAction();

  const upload = (event) => {
    const picked = event.target.files[0];
    event.target.value = '';
    if (!picked) return;
    runUpload(async () => {
      const body = new FormData();
      body.append('image', picked);
      const { data } = await api('/users/me/avatar', { method: 'PUT', body });
      setUser(data.user);
      toast(t('Photo updated.'));
    });
  };

  const removePhoto = () =>
    runRemove(async () => {
      const { data } = await api('/users/me/avatar', { method: 'DELETE' });
      setUser(data.user);
      toast(t('Photo removed.'));
    });

  const save = () =>
    runSave(async () => {
      const body = { userName: form.userName.trim(), language: form.language };
      const { data } = await api('/users/me', { method: 'PATCH', body });
      setUser(data.user);
      if (body.language !== user.language) setLanguage(body.language); // a new preference also applies to the app
      toast(t('Profile updated.'));
      navigate('/profile');
    });

  return (
    <div className="max-w-[1120px] mx-auto p-space-md lg:p-space-xl">
      <div className="flex flex-col w-full relative">
        <div className="flex flex-col gap-space-md mb-space-lg">
          <div className="flex items-center gap-space-xs text-on-surface-variant hover:text-primary-container transition-colors w-fit">
            <Link className="flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary-container group" to="/profile">
              <Icon name="arrow_back" className="text-[18px] group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 transition-transform" />
              <span>{t('Back to Profile')}</span>
            </Link>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-space-xs">
            <div>
              <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">{t('Edit profile')}</h1>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{t('Your name, photo and language.')}</p>
            </div>
          </div>
        </div>
        <div className="w-full max-w-[720px] mx-auto bg-surface-container-lowest rounded-2xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] p-space-md sm:p-space-xl flex flex-col gap-space-xl">
          <section className="flex flex-col gap-space-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('Profile photo')}</h2>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-space-lg">
              <div className="relative w-[72px] h-[72px] rounded-full bg-primary-fixed flex items-center justify-center text-primary-container font-headline-md text-headline-md font-semibold flex-shrink-0 shadow-inner">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={t('Profile')} className="w-full h-full rounded-full object-cover" />
                ) : (
                  initials(user.userName)
                )}
              </div>
              <div className="flex flex-col gap-space-xs">
                <div className="flex items-center gap-space-sm flex-wrap">
                  <input accept="image/jpeg,image/png" className="hidden" data-testid="file" id="avatar-input" type="file" ref={fileInput} onChange={upload} />
                  <button className={cx('h-[44px] px-5 rounded-[10px] font-label-md text-label-md font-semibold text-primary-container bg-surface-container-lowest hover:bg-surface-container-low transition-all active:scale-[0.98] shadow-sm flex items-center gap-2', 'disabled:opacity-60')} data-testid="upload" type="button" onClick={() => fileInput.current.click()} disabled={uploading}>
                    <Icon name="photo_camera" className="text-[18px]" />
                    {' '}
                    {t('Upload new photo')}
                  </button>
                  {user.avatarUrl && (
                    <button className="h-[44px] px-4 font-label-md text-label-md text-on-surface-variant hover:text-error transition-colors flex items-center gap-1.5" data-testid="removePhoto" type="button" onClick={removePhoto} disabled={removing}>
                      <Icon name="delete" className="text-[18px]" />
                      {' '}
                      {t('Remove photo')}
                    </button>
                  )}
                </div>
                <p className="font-caption text-caption text-on-surface-variant">{t('JPEG or PNG, up to 5 MB. We crop it to a square.')}</p>
              </div>
            </div>
          </section>
          <div className="h-px w-full bg-surface-container-high" />
          <section className="flex flex-col gap-space-lg">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('Personal details')}</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{t('Shown in your account.')}</p>
            </div>
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="full-name">{t('Full name')}</label>
              <div className="relative flex items-center">
                <input className="w-full h-[44px] bg-surface-container-lowest rounded-[10px] px-3.5 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary-container/20 transition-all shadow-sm" id="full-name" maxLength="30" minLength="3" name="userName" type="text" {...bind('userName')} />
              </div>
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="font-caption text-caption">{t('3–30 characters')}</span>
                <span className="font-caption text-caption" data-testid="counter">{form.userName.length} / 30</span>
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="email-address">{t('Email address')}</label>
                <Link className="font-label-sm text-label-sm text-primary-container hover:underline font-semibold flex items-center gap-1" to="/settings/email">
                  <span>{t('Change email')}</span>
                  <Icon name="arrow_forward" className="text-[14px]" />
                </Link>
              </div>
              <div className="relative flex items-center">
                <div className="absolute start-3.5 flex items-center pointer-events-none text-on-surface-variant">
                  <Icon name="lock" className="text-[18px]" />
                </div>
                <input className="w-full h-[44px] bg-surface-container-low rounded-[10px] ps-10 pe-24 font-body-md text-body-md text-on-surface cursor-not-allowed select-none focus:outline-none shadow-sm" data-testid="email" id="email-address" readOnly tabIndex="-1" type="email" value={user.email} />
                <div className="absolute end-3">
                  <span className="font-caption text-caption font-semibold px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1F7A4D]" />
                    {' '}
                    {t('Verified')}
                  </span>
                </div>
              </div>
              <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                {t('To change your login email, we send a confirmation link to the new address.')}
              </p>
            </div>
          </section>
          <div className="h-px w-full bg-surface-container-high" />
          <section className="flex flex-col gap-space-md">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">{t('Language preference')}</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{t('Used for the app and the emails we send you.')}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md" id="language-selection">
              <label className="cursor-pointer relative flex flex-col p-space-md rounded-[10px] shadow-sm transition-all" data-lang="">
                <input className="sr-only peer" name="language" type="radio" value="en" checked={form.language === 'en'} onChange={() => setForm((f) => ({ ...f, language: 'en' }))} />
                <div className="flex items-start justify-between">
                  <div className="flex flex-col">
                    <span className="font-headline-sm text-headline-sm text-on-surface font-semibold" dir="ltr">English</span>
                    <span className="font-caption text-caption text-on-surface-variant mt-1">{t('English (US) · Left-to-right')}</span>
                  </div>
                  <div className="w-5 h-5 rounded-full shrink-0 mt-0.5" data-dot="" />
                </div>
              </label>
              <label className="cursor-pointer relative flex flex-col p-space-md rounded-[10px] shadow-sm transition-all" data-lang="">
                <input className="sr-only peer" name="language" type="radio" value="ar" checked={form.language === 'ar'} onChange={() => setForm((f) => ({ ...f, language: 'ar' }))} />
                <div className="flex items-start justify-between">
                  <div className="flex flex-col">
                    <span className="font-headline-sm text-headline-sm text-on-surface font-semibold" dir="rtl">العربية</span>
                    <span className="font-caption text-caption text-on-surface-variant mt-1">{t('Arabic · Right-to-left')}</span>
                  </div>
                  <div className="w-5 h-5 rounded-full shrink-0 mt-0.5" data-dot="" />
                </div>
              </label>
            </div>
          </section>
          <div className="h-px w-full bg-surface-container-high" />
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-space-md pt-2">
            <button className="w-full sm:w-auto h-[44px] px-5 font-label-md text-label-md text-on-surface-variant hover:text-on-surface rounded-[10px] hover:bg-surface-container-low transition-colors" data-testid="cancel" type="button" onClick={() => navigate('/profile')}>
              {t('Cancel')}
            </button>
            <div className="flex items-center gap-space-sm w-full sm:w-auto">
              <button className={cx('w-full sm:w-auto h-[44px] px-6 rounded-[10px] font-label-md text-label-md font-semibold text-white bg-primary-container hover:bg-[#4E0B22] shadow-[0_2px_8px_rgba(99,14,43,0.25)] transition-all active:scale-[0.98] flex items-center justify-center gap-2', 'disabled:opacity-60')} data-testid="save" id="save-profile-btn" type="button" onClick={save} disabled={saving}>
                <Icon name="done" className="text-[18px]" />
                <span>{t('Save changes')}</span>
              </button>
            </div>
          </div>
        </div>
        <div className="w-full max-w-[720px] mx-auto mt-space-md mb-space-2xl px-space-xs flex items-center justify-center text-center">
          <p className="font-caption text-caption text-on-surface-variant flex items-center gap-1.5">
            <Icon name="security" className="text-[16px] text-on-surface-variant" />
            {t('Changes apply to your account right away.')}
          </p>
        </div>
      </div>
    </div>
  );
}
