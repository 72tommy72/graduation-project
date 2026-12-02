import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';
import Logo from '../components/Logo.jsx';
import { t } from '../i18n/index.jsx';

/** Simple top bar for the public and onboarding pages. */
export default function PublicLayout() {
  const { user } = useAuth();
  return (
    <div>
      <header className="sticky top-0 z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(99,14,43,0.04)]">
        <div className="h-16 max-w-[1200px] mx-auto px-3 sm:px-4 lg:px-12 flex items-center justify-between gap-2 sm:gap-4">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-2">
            <Logo />
            <span className="text-body-lg sm:text-headline-sm text-primary-container whitespace-nowrap">Anemia Check</span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-4 whitespace-nowrap">
            <LanguageToggle className="px-2" />
            {user ? (
              <Link to="/dashboard" className="text-label-md text-primary-container">{t('Dashboard')}</Link>
            ) : (
              <>
                <Link to="/login" className="text-label-md text-primary-container">{t('Log in')}</Link>
                <Link to="/register" className="hidden sm:inline-flex items-center h-10 px-5 rounded-[10px] bg-primary-container text-on-primary text-label-md">{t('Get started')}</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="content" className="w-full">
        <Outlet />
      </main>
    </div>
  );
}
