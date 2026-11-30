import { lazy, Suspense, type ReactElement } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import { getUser } from './lib/auth';

// Code splitting (for Lighthouse performance): the login page is the first page
// everyone sees, so it stays in the main bundle. Every other page is its own small
// file that the browser downloads only when that page is opened. This keeps the
// game screen's code (and the QR code library) off the login page.
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LoginErrorPage = lazy(() => import('./pages/LoginErrorPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const GamePage = lazy(() => import('./pages/GamePage'));

// Keeps logged-out visitors off the main pages.
// If they arrived from a room QR code, remember the code until they log in.
function RequireAuth({ children }: { children: ReactElement }) {
  const location = useLocation();
  if (getUser()) return children;
  const join = new URLSearchParams(location.search).get('join')
    ?? location.pathname.match(/^\/game\/([A-Za-z0-9]+)/)?.[1];
  if (join) {
    try { sessionStorage.setItem('pending_join', join); } catch { /* ignore */ }
  }
  return <Navigate to="/" replace />;
}

function App() {
  return (
    <Router>
      {/* While a page's file downloads (a split second) nothing extra is drawn. */}
      <Suspense fallback={null}>
      <Routes>
        {/* First page on initial access is Login */}
        <Route path="/" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login-error" element={<LoginErrorPage />} />
        <Route path="/verify" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/home" element={<RequireAuth><HomePage /></RequireAuth>} />
        <Route path="/game/:code" element={<RequireAuth><GamePage /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Router>
  );
}

export default App;
