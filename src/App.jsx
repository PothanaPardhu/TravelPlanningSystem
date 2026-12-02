import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { I18nProvider } from './context/I18nContext.jsx';
import { PlaneTransitionProvider } from './context/PlaneTransitionContext.jsx';
import { AppLayout } from './components/AppLayout.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';

import LandingPage from './pages/LandingPage.jsx';
import DestinationPage from './pages/DestinationPage.jsx';
import { AuthPage } from './pages/AuthPages.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TripPlannerPage from './pages/TripPlannerPage.jsx';
import SharedTripPage from './pages/SharedTripPage.jsx';
import BudgetPlannerPage from './pages/BudgetPlannerPage.jsx';
import HotelsPage from './pages/HotelsPage.jsx';
import PlacesPage from './pages/PlacesPage.jsx';
import TranslatorPage from './pages/TranslatorPage.jsx';
import EmergencyPage from './pages/EmergencyPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminPage from './pages/AdminPage.jsx';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading TravelGenie...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return (
    <AppLayout>
      <ErrorBoundary title="Page Error">{children}</ErrorBoundary>
    </AppLayout>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/destinations/:slug" element={<DestinationPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
      <Route path="/share/:shareId" element={<SharedTripPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/planner"
        element={
          <ProtectedRoute>
            <TripPlannerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/budget"
        element={
          <ProtectedRoute>
            <BudgetPlannerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/hotels"
        element={
          <ProtectedRoute>
            <HotelsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/places"
        element={
          <ProtectedRoute>
            <PlacesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/translator"
        element={
          <ProtectedRoute>
            <TranslatorPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/emergency"
        element={
          <ProtectedRoute>
            <EmergencyPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOnly>
            <AdminPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary title="Application Error">
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <PlaneTransitionProvider>
                  <AppRoutes />
                </PlaneTransitionProvider>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
