import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';
import Logo from '../components/Logo.jsx';
import { useToastError } from '../components/Toasts.jsx';
import { cx, initials } from '../lib/format.js';
import { t } from '../i18n/index.jsx';

// Markup follows the Stitch screens "dashboard" (desktop) and "mobile home" (phones).
const NAV = [
  ['/dashboard', 'grid_view', 'Home'],
  ['/scan', 'add_a_photo', 'New scan'],
  ['/history', 'clinical_notes', 'History'],
  ['/profile', 'person', 'Profile'],
  ['/settings/health', 'tune', 'Settings'],
];
const ADMIN_NAV = [
  ['/admin', 'monitoring', 'Admin'],
  ['/admin/users', 'group', 'Users'],
];
const PHONE_NAV = {
  home: ['/dashboard', 'home', 'Home'],
  history: ['/history', 'history', 'History'],
  profile: ['/profile', 'account_circle', 'Profile'],
};

const isActive = (href, path) => {
  if (href === '/admin') return path === '/admin';
  if (href === '/history') return path.startsWith('/history') || path.startsWith('/results');
  return path.startsWith(href === '/settings/health' ? '/settings' : href);
};

/** A round header button that opens a small panel; closes on navigation and Escape. */
function Popover({ label, button, buttonClass, testId, children }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="relative">
      <button type="button" aria-label={label} aria-expanded={open} data-testid={testId} onClick={() => setOpen(!open)} className={buttonClass}>
        {button}
      </button>
      {open && (
        <>
          <button type="button" tabIndex={-1} aria-hidden="true" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute end-0 top-full mt-2 z-50 w-64 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-lg p-space-sm text-on-surface">{children}</div>
        </>
      )}
    </div>
  );
}

const Notifications = ({ buttonClass, dot }) => (
  <Popover label={t('Notifications')} buttonClass={buttonClass} button={<><Icon name="notifications" className="text-[22px]" />{dot && <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-secondary" />}</>}>
    <p className="p-space-sm text-body-sm text-on-surface-variant">{t('No new notifications')}</p>
  </Popover>
);

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const toastError = useToastError();
  const phoneChrome = /^\/(dashboard|history|profile|admin)(\/users)?\/?$/.test(pathname);
  const isAdmin = user.role === 'admin';
  const items = isAdmin ? [...NAV, ...ADMIN_NAV] : NAV;
  const signOut = () => logout().catch(toastError);
  const pageTitle = [...items].reverse().find(([href]) => isActive(href, pathname))?.[2] ?? 'Anemia Check';

  const phoneLink = ([href, glyph, label]) => (
    <Link key={href} to={href} aria-current={isActive(href, pathname) ? 'page' : undefined} className={cx('flex flex-col items-center justify-center min-w-[56px] h-12 transition-colors', isActive(href, pathname) ? 'text-primary-container font-semibold' : 'text-on-surface-variant hover:text-on-surface')}>
      <Icon name={glyph} className="text-[24px]" />
      <span className="text-label-sm mt-0.5">{t(label)}</span>
    </Link>
  );
  const menuLink = 'flex items-center gap-space-sm px-space-sm py-space-sm rounded-[10px] text-label-md hover:bg-surface-container-low';

  return (
    <div>
      <aside className="hidden lg:flex fixed start-0 top-0 h-full w-[248px] bg-surface-container-lowest border-e border-outline-variant shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05)] z-50 flex-col justify-between">
        <div className="flex flex-col">
          <Link to="/dashboard" className="h-16 px-space-md flex items-center gap-space-sm border-b border-outline-variant">
            <Logo />
            <span className="text-headline-sm text-on-surface font-semibold tracking-tight whitespace-nowrap">Anemia Check</span>
          </Link>
          <nav className="flex flex-col gap-1 p-space-sm mt-space-sm">
            {items.map(([href, glyph, label]) => (
              <Link
                key={href}
                to={href}
                aria-current={isActive(href, pathname) ? 'page' : undefined}
                className={cx('flex items-center gap-space-sm px-space-md py-space-sm rounded-[10px] transition-all', isActive(href, pathname) ? 'bg-primary-fixed text-primary-container font-semibold' : 'text-on-surface-variant text-label-md hover:bg-surface-container-low hover:text-on-surface')}
              >
                <Icon name={glyph} className="text-[20px]" />
                <span>{t(label)}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="p-space-sm border-t border-outline-variant bg-surface-container-lowest">
          <div className="flex items-center gap-space-sm px-space-xs py-space-xs mb-space-xs">
            <div className="w-9 h-9 rounded-full bg-primary-fixed flex items-center justify-center text-primary-container font-semibold text-label-sm shrink-0 overflow-hidden">
              {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" /> : initials(user.userName)}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-label-sm font-semibold text-on-surface truncate">{user.userName}</span>
              <span className="text-caption text-on-surface-variant truncate">{user.email}</span>
            </div>
          </div>
          <button type="button" data-testid="logout" onClick={signOut} className="w-full flex items-center gap-space-sm px-space-md py-space-xs rounded-[10px] text-on-surface-variant text-label-md hover:bg-surface-container-low hover:text-error transition-all">
            <Icon name="logout" className="text-[20px]" />
            <span>{t('Log out')}</span>
          </button>
        </div>
      </aside>

      <div className="lg:ps-[248px]">
        {/* Desktop header */}
        <header className="hidden lg:flex fixed top-0 start-[248px] end-0 h-16 bg-surface-container-lowest border-b border-outline-variant shadow-[0_1px_8px_rgba(0,0,0,0.02)] z-40 items-center justify-between px-space-xl">
          <div className="flex items-center gap-space-sm">
            <div className="w-2.5 h-2.5 rounded-full bg-secondary" />
            <span className="text-label-md text-on-surface-variant">{t('Clinical Non-Invasive Screening Active')}</span>
          </div>
          <div className="flex items-center gap-space-md">
            <LanguageToggle />
            <Notifications dot buttonClass="relative p-space-xs text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-low flex" />
            <Link to="/profile" aria-label={t('Profile')} className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
              <Icon name="person" className="text-on-primary text-[18px]" />
            </Link>
          </div>
        </header>

        {/* Phone header */}
        <header className={cx('lg:hidden fixed top-0 inset-x-0 z-40 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(99,14,43,0.03)]', !phoneChrome && 'hidden')}>
          <div className="h-16 px-margin flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 shrink-0 rounded-full bg-primary-container flex items-center justify-center">
                <Icon name="vital_signs" className="text-surface text-[16px]" />
              </div>
              <span className="text-headline-sm text-on-surface tracking-tight truncate">{t(pageTitle)}</span>
            </div>
            <div className="flex items-center gap-space-sm">
              <Notifications buttonClass="w-11 h-11 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high" />
              <Popover label={t('Account menu')} testId="accountMenu" buttonClass="w-8 h-8 rounded-full bg-primary flex items-center justify-center" button={<Icon name="person" className="text-on-primary text-[18px]" />}>
                <div className="px-space-sm py-space-xs border-b border-outline-variant mb-space-xs">
                  <p className="text-label-md truncate">{user.userName}</p>
                  <p className="text-caption text-on-surface-variant truncate">{user.email}</p>
                </div>
                <LanguageToggle className="w-full !justify-start !px-space-sm" />
                {[['/settings/health', 'tune', 'Settings'], ...(isAdmin ? ADMIN_NAV : [])].map(([href, glyph, label]) => (
                  <Link key={href} to={href} className={menuLink}>
                    <Icon name={glyph} className="text-[20px]" />
                    {t(label)}
                  </Link>
                ))}
                <button type="button" data-testid="phoneLogout" onClick={signOut} className={cx(menuLink, 'w-full text-error')}>
                  <Icon name="logout" className="text-[20px]" />
                  {t('Log out')}
                </button>
              </Popover>
            </div>
          </div>
        </header>

        <main id="content" className={cx('app-content max-w-[1120px] mx-auto lg:p-space-xl lg:pt-24', phoneChrome ? 'px-margin pt-20 pb-28' : 'p-0')}>
          <Outlet />
        </main>
      </div>

      {/* Phone tab bar with the raised camera button */}
      <nav className={cx('lg:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom,0px)] bg-surface/90 backdrop-blur-xl shadow-[0_-4px_20px_rgba(99,14,43,0.06)]', !phoneChrome && 'hidden')}>
        <div className="relative flex justify-around items-center h-20 px-space-xs max-w-[420px] mx-auto">
          {phoneLink(PHONE_NAV.home)}
          {phoneLink(PHONE_NAV.history)}
          <div className="relative -top-5 flex flex-col items-center">
            <Link to="/scan" aria-label={t('New scan')} className="w-14 h-14 rounded-full bg-primary-container text-on-primary flex items-center justify-center shadow-[0_6px_16px_rgba(99,14,43,0.35)] active:scale-95 transition-transform">
              <Icon name="photo_camera" className="text-white text-[28px]" />
            </Link>
            <span className="text-label-sm text-primary-container font-semibold mt-1">{t('New scan')}</span>
          </div>
          {phoneLink(PHONE_NAV.profile)}
        </div>
      </nav>
    </div>
  );
}
