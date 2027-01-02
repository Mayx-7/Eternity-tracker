import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider } from './contexts/DataContext';
import { PreviewDataProvider } from './contexts/PreviewDataProvider';
import { isFirebaseConfigured } from './lib/firebase';
import { AppShell } from './components/layout/AppShell';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages/AuthPages';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const ProgressPage = lazy(() =>
  import('./pages/ProgressPage').then((m) => ({ default: m.ProgressPage }))
);
const RevisionPage = lazy(() =>
  import('./pages/RevisionPage').then((m) => ({ default: m.RevisionPage }))
);
const SubjectsPage = lazy(() =>
  import('./pages/SubjectsPage').then((m) => ({ default: m.SubjectsPage }))
);

function RouteSkeleton() {
  return (
    <div className="flex flex-col gap-gutter-lg flex-1">
      <div className="h-[180px] rounded-lg bg-surface-container-low border border-outline-variant" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <div className="h-[120px] rounded-lg bg-surface-container-low border border-outline-variant" />
        <div className="h-[120px] rounded-lg bg-surface-container-low border border-outline-variant" />
      </div>
    </div>
  );
}

const DEV_UNCONFIGURED_PREVIEW = import.meta.env.DEV && !isFirebaseConfigured;

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (DEV_UNCONFIGURED_PREVIEW) {
    return (
      <PreviewDataProvider>
        <AppShell>
          <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
        </AppShell>
      </PreviewDataProvider>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-surface text-on-surface flex items-center justify-center p-gutter-lg">
        <div className="w-[240px] h-10 rounded-full bg-surface-container-low border border-outline-variant" />
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" state={{ from: returnTo }} replace />;
  }

  return (
    <DataProvider>
      <AppShell>
        <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
      </AppShell>
    </DataProvider>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot" element={<ForgotPasswordPage />} />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <HomePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/focus"
                element={
                  <ProtectedRoute>
                    <FocusPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/goals"
                element={
                  <ProtectedRoute>
                    <GoalsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/progress"
                element={
                  <ProtectedRoute>
                    <ProgressPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/revision"
                element={
                  <ProtectedRoute>
                    <RevisionPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/subjects"
                element={
                  <ProtectedRoute>
                    <SubjectsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
