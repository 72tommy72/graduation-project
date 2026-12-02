import { Outlet } from 'react-router-dom';
import LanguageToggle from '../components/LanguageToggle.jsx';

/** The full-screen sign-in pages: only a floating language button on top. */
export default function AuthLayout() {
  return (
    <>
      <LanguageToggle className="fixed top-3 end-3 z-[60] bg-surface-container-lowest shadow-md" />
      <Outlet />
    </>
  );
}
