import { useState } from 'react';
import { Save, KeyRound, Trash2, Sun, Moon, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES } from '../utils/format.js';
import { TravelerFormFields } from '../components/TravelerFormFields.jsx';
import { PlaneTransition } from '../components/PlaneTransition.jsx';

const MOBILITY_OPTIONS = ['wheelchair access', 'avoid long walks', 'medical needs', 'ground floor room'];

export default function ProfilePage() {
  const { user, updateUserLocal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: user?.name || '',
    photo: user?.photo || '',
    phone: user?.phone || '',
    homeCity: user?.homeCity || 'Mumbai',
    nationality: user?.nationality || 'India',
    language: user?.language || 'en',
    currency: user?.currency || 'INR',
    dietaryPreference: user?.dietaryPreference || 'veg',
    mobilityNeeds: user?.mobilityNeeds || [],
    defaultTravelers: user?.defaultTravelers || { adults: 2, children: 0, childAges: [], seniors: 0 },
    notifications: user?.notifications || {
      tripReminders: true,
      budgetAlerts: true,
      weatherUpdates: true,
    },
  });

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile(form);
      updateUserLocal(res.user);
      showToast('Profile & travel preferences saved!');
    } catch (err) {
      showToast(err.message || 'Could not update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    try {
      await api.changePassword(passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      showToast('Password updated successfully!');
    } catch (err) {
      showToast(err.message || 'Password change failed', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await api.deleteAccount();
      await logout();
      showToast('Your account has been deleted.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not delete account', 'error');
    }
  };

  const toggleMobility = (item) => {
    setForm((prev) => ({
      ...prev,
      mobilityNeeds: prev.mobilityNeeds.includes(item)
        ? prev.mobilityNeeds.filter((x) => x !== item)
        : [...prev.mobilityNeeds, item],
    }));
  };

  return (
    <PlaneTransition className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
          Profile &amp; Travel Preferences
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Manage your default group composition, currency, accessibility preferences, and account security.
        </p>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Phone Number</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Home City</label>
            <input
              type="text"
              value={form.homeCity}
              onChange={(e) => setForm({ ...form, homeCity: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Nationality (for Embassy lookup)</label>
            <input
              type="text"
              value={form.nationality}
              onChange={(e) => setForm({ ...form, nationality: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Default Currency</label>
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Dietary Preference</label>
            <select
              value={form.dietaryPreference}
              onChange={(e) => setForm({ ...form, dietaryPreference: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            >
              <option value="veg">Vegetarian</option>
              <option value="non-veg">Non-Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="Jain">Jain</option>
            </select>
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500 mb-2">Mobility &amp; Special Needs</div>
          <div className="flex flex-wrap gap-2">
            {MOBILITY_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => toggleMobility(opt)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize ${
                  form.mobilityNeeds.includes(opt)
                    ? 'bg-orange-500 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <TravelerFormFields
          travelers={form.defaultTravelers}
          onChange={(defaultTravelers) => setForm({ ...form, defaultTravelers })}
        />

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap gap-4 text-xs">
            {[
              { key: 'tripReminders', label: 'Trip reminders' },
              { key: 'budgetAlerts', label: 'Budget alerts' },
              { key: 'weatherUpdates', label: 'Weather updates' },
            ].map((n) => (
              <label key={n.key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.notifications?.[n.key])}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      notifications: { ...form.notifications, [n.key]: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300"
                />
                <span>{n.label}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      {/* Appearance & Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display font-semibold text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-600" />
            Change Password
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-3 text-sm">
            <input
              type="password"
              required
              placeholder="Current password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
            <input
              type="password"
              required
              placeholder="New password (min 6 chars)"
              value={passwords.newPassword}
              onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
            >
              Update Password
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="font-display font-semibold text-base">Theme &amp; Account</h2>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
            >
              <span>Appearance: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Account
              </button>
            ) : (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3 space-y-2">
                <div className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  This permanently deletes your trips and budgets.
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </PlaneTransition>
  );
}
