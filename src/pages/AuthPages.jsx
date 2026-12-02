import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plane, Loader2, ArrowLeft, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';

export function AuthPage({ mode = 'login' }) {
  const { login, register, healthInfo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    homeCity: 'Mumbai',
    nationality: 'India',
    resetCode: '',
    newPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetStep, setResetStep] = useState('request'); // request | verify
  const [demoCode, setDemoCode] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
        showToast('Welcome back to TravelGenie!');
        navigate('/dashboard');
      } else if (mode === 'register') {
        if (form.password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await register({
          name: form.name,
          email: form.email,
          password: form.password,
          homeCity: form.homeCity,
          nationality: form.nationality,
        });
        showToast('Account created! Let us plan your first trip.');
        navigate('/dashboard');
      } else if (mode === 'forgot') {
        if (resetStep === 'request') {
          const res = await api.forgotPassword(form.email);
          if (res.demoResetCode) setDemoCode(res.demoResetCode);
          setResetStep('verify');
          showToast('Verification code ready.', 'info');
        } else {
          await api.resetPassword({
            email: form.email,
            token: form.resetCode,
            newPassword: form.newPassword,
          });
          showToast('Password updated! Please sign in.');
          navigate('/login');
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to home
          </Link>
          <span className="inline-flex items-center gap-1.5 font-display font-bold text-base text-slate-900 dark:text-white">
            <Plane className="w-4 h-4 text-sky-600" />
            TravelGenie
          </span>
        </div>

        {healthInfo && !healthInfo.features?.geminiConfigured && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Setup notice:</strong> Gemini AI key is not detected yet—curated destination fallbacks and free OpenStreetMap data remain active.
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm space-y-5">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {mode === 'login'
                ? 'Sign in to TravelGenie'
                : mode === 'register'
                ? 'Create your TravelGenie account'
                : 'Reset your password'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {mode === 'login'
                ? 'Access your saved itineraries, budgets, and emergency cards.'
                : mode === 'register'
                ? 'Start planning personalized multi-generational journeys.'
                : 'Recover access to your travel planner account.'}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {demoCode && mode === 'forgot' && (
            <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs text-sky-800 dark:text-sky-200">
              Reset verification code: <strong className="font-mono">{demoCode}</strong>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <Link to="/forgot-password" className="text-xs text-sky-600 dark:text-sky-400 hover:underline">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Home City
                  </label>
                  <input
                    type="text"
                    value={form.homeCity}
                    onChange={(e) => setForm({ ...form, homeCity: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nationality
                  </label>
                  <input
                    type="text"
                    value={form.nationality}
                    onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {mode === 'forgot' && resetStep === 'verify' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    6-Digit Reset Code
                  </label>
                  <input
                    type="text"
                    required
                    value={form.resetCode}
                    onChange={(e) => setForm({ ...form, resetCode: e.target.value })}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={form.newPassword}
                    onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 text-white font-semibold text-sm hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : resetStep === 'request'
                ? 'Generate Reset Code'
                : 'Update Password'}
            </button>
          </form>

          <div className="text-center text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            {mode === 'login' ? (
              <>
                New to TravelGenie?{' '}
                <Link to="/register" className="text-sky-600 dark:text-sky-400 font-semibold hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link to="/login" className="text-sky-600 dark:text-sky-400 font-semibold hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
