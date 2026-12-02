import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { Loading } from './components/ui.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import { GuestOnly, RequireAdmin, RequireUser } from './routes/guards.jsx';

import CheckEmail from './pages/auth/CheckEmail.jsx';
import ConfirmEmail from './pages/auth/ConfirmEmail.jsx';
import EmailChanged from './pages/auth/EmailChanged.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import Landing from './pages/auth/Landing.jsx';
import Login from './pages/auth/Login.jsx';
import Register from './pages/auth/Register.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';
import HealthSettings from './pages/health/HealthSettings.jsx';
import HealthStep1 from './pages/health/HealthStep1.jsx';
import HealthStep2 from './pages/health/HealthStep2.jsx';
import NewScan from './pages/scan/NewScan.jsx';
import Dashboard from './pages/scans/Dashboard.jsx';
import History from './pages/scans/History.jsx';
import ScanDetail from './pages/scans/ScanDetail.jsx';
import ScanResult from './pages/scans/ScanResult.jsx';
import DeviceSettings from './pages/account/DeviceSettings.jsx';
import EditProfile from './pages/account/EditProfile.jsx';
import EmailSettings from './pages/account/EmailSettings.jsx';
import PasswordSettings from './pages/account/PasswordSettings.jsx';
import Profile from './pages/account/Profile.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import { useLanguage } from './i18n/index.jsx';

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? '/dashboard' : '/'} replace />;
}

export default function App() {
  const { restoring } = useAuth();
  useLanguage(); // re-renders every page when the language changes
  const { pathname, key } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [key]);

  // Wait for the session check before deciding what a page may show.
  if (restoring) return <Loading />;

  return (
    <ErrorBoundary resetKey={pathname}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Landing />} />
          </Route>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
        </Route>

        {/* Open to everyone */}
        <Route element={<AuthLayout />}>
          <Route path="/check-email" element={<CheckEmail />} />
        </Route>
        <Route element={<PublicLayout />}>
          <Route path="/confirm-email" element={<ConfirmEmail />} />
          <Route path="/confirm-email-change" element={<EmailChanged />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>

        <Route element={<RequireUser />}>
          <Route element={<PublicLayout />}>
            <Route path="/onboarding/1" element={<HealthStep1 />} />
            <Route path="/onboarding/2" element={<HealthStep2 />} />
          </Route>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/scan" element={<NewScan />} />
            <Route path="/results/:id" element={<ScanResult />} />
            <Route path="/history" element={<History />} />
            <Route path="/history/:id" element={<ScanDetail />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/edit" element={<EditProfile />} />
            <Route path="/settings/health" element={<HealthSettings />} />
            <Route path="/settings/password" element={<PasswordSettings />} />
            <Route path="/settings/email" element={<EmailSettings />} />
            <Route path="/settings/devices" element={<DeviceSettings />} />
            <Route element={<RequireAdmin />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/users" element={<AdminUsers />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Home />} />
      </Routes>
    </ErrorBoundary>
  );
}
