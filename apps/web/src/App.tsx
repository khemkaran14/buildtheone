import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useMe } from './lib/queries';
import { Layout } from './components/Layout';
import { Toaster } from './components/Toaster';
import { Spinner } from './components/ui';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { LibraryPage } from './pages/Library';
import { TemplatesPage } from './pages/Templates';
import { BrandKitPage } from './pages/BrandKit';
import { AISettingsPage } from './pages/AISettings';
import { SettingsPage } from './pages/Settings';
import { CreateWizardPage } from './pages/CreateWizard';
import { PlannedPage } from './pages/Planned';
import { StudioHomePage } from './pages/StudioHome';

const EditorPage = lazy(() => import('./editor/EditorPage'));

function Protected({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const loc = useLocation();
  if (me.isLoading) return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (!me.data) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/studio/:id" element={<Protected><Suspense fallback={<div className="grid h-full place-items-center"><Spinner /></div>}><EditorPage /></Suspense></Protected>} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route index element={<DashboardPage />} />
          <Route path="create" element={<CreateWizardPage />} />
          <Route path="studio" element={<StudioHomePage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="brand" element={<BrandKitPage />} />
          <Route path="ai" element={<AISettingsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="planned/:feature" element={<PlannedPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Toaster />
    </>
  );
}
