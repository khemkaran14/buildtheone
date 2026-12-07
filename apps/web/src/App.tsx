import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useSession, useAuthStatus } from './lib/queries';
import { Layout } from './components/Layout';
import { Toaster } from './components/Toaster';
import { Spinner } from './components/ui';
import { LoginPage } from './pages/Login';
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage, VerifyEmailNotice, InviteAcceptPage } from './pages/auth/Recovery';
import { OnboardingPage } from './pages/Onboarding';
import { DashboardPage } from './pages/Dashboard';
import { LibraryPage } from './pages/Library';
import { TemplatesPage } from './pages/Templates';
import { BrandKitPage } from './pages/BrandKit';
import { AISettingsPage } from './pages/AISettings';
import { SettingsPage } from './pages/Settings';
import { CreateWizardPage } from './pages/CreateWizard';
import { PlannedPage } from './pages/Planned';
import { StudioHomePage } from './pages/StudioHome';
import { TeamPage } from './pages/Team';
import { BillingPage } from './pages/Billing';
import { CalendarPage } from './pages/Calendar';
import { AdminPage } from './pages/Admin';
import { CarouselsPage } from './pages/Carousels';

const EditorPage = lazy(() => import('./editor/EditorPage'));
const Loading = () => <div className="grid h-full place-items-center"><Spinner /></div>;

/** Signed in → email verified (when required) → workspace onboarded → app. */
function Protected({ children }: { children: React.ReactNode }) {
  const s = useSession();
  const status = useAuthStatus();
  const loc = useLocation();
  if (s.isLoading || status.isLoading) return <Loading />;
  if (!s.data) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (status.data?.requireEmailVerification && !s.data.user.emailVerified) return <VerifyEmailNotice email={s.data.user.email} />;
  const ws = s.data.workspace;
  if (ws && !ws.onboarded && (ws.role === 'owner' || ws.role === 'admin')) return <OnboardingPage />;
  return <>{children}</>;
}

export function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/invite" element={<InviteAcceptPage />} />
        <Route path="/studio/:id" element={<Protected><Suspense fallback={<Loading />}><EditorPage /></Suspense></Protected>} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route index element={<DashboardPage />} />
          <Route path="create" element={<CreateWizardPage />} />
          <Route path="studio" element={<StudioHomePage />} />
          <Route path="carousels" element={<CarouselsPage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="brand" element={<BrandKitPage />} />
          <Route path="ai" element={<AISettingsPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="planned/:feature" element={<PlannedPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Toaster />
    </>
  );
}
