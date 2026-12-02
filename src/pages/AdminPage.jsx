import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  ShieldCheck,
  Users,
  Plane,
  MessageSquare,
  Settings,
  Database,
  Trash2,
  Plus,
  FileDown,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';

const SENTIMENT_COLORS = ['#10b981', '#64748b', '#f43f5e'];

export default function AdminPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [newCatalog, setNewCatalog] = useState({
    kind: 'destinations',
    name: '',
    country: 'India',
    destination: 'Goa',
    pricePerNight: 4500,
    category: 'landmarks',
    summary: '',
  });
  const [replyMap, setReplyMap] = useState({});

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.adminOverview();
      setData(res);
    } catch (err) {
      showToast(err.message || 'Admin access required', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleUserActive = async (u) => {
    try {
      await api.adminUpdateUser(u.id, { active: u.active === false });
      await loadOverview();
      showToast(`User ${u.active === false ? 'enabled' : 'disabled'}`);
    } catch (err) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const deleteUser = async (id) => {
    try {
      await api.adminDeleteUser(id);
      await loadOverview();
      showToast('User deleted', 'info');
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  const handleAddCatalog = async (e) => {
    e.preventDefault();
    if (!newCatalog.name.trim()) return;
    try {
      const payload =
        newCatalog.kind === 'destinations'
          ? {
              name: newCatalog.name.trim(),
              country: newCatalog.country,
              lat: 20.59,
              lng: 78.96,
              currency: 'INR',
              summary: newCatalog.summary || 'Curated travel destination',
            }
          : newCatalog.kind === 'hotels'
          ? {
              name: newCatalog.name.trim(),
              destination: newCatalog.destination,
              pricePerNight: Number(newCatalog.pricePerNight || 4500),
              currency: 'INR',
              rating: 4.5,
              distanceKm: 1.5,
              familyFriendly: true,
              seniorFriendly: true,
              breakfastIncluded: true,
              amenities: ['Wi-Fi', 'Breakfast'],
            }
          : {
              name: newCatalog.name.trim(),
              destination: newCatalog.destination,
              category: newCatalog.category,
              description: newCatalog.summary || 'Notable sightseeing landmark',
              openingHours: '09:00 – 18:00',
              entryFee: { adult: 50, child: 0, senior: 25, childFreeUnderAge: 12, currency: 'INR' },
              kidFriendly: true,
              seniorFriendly: true,
            };

      await api.adminSaveCatalogItem(newCatalog.kind, payload);
      setNewCatalog({ ...newCatalog, name: '', summary: '' });
      await loadOverview();
      showToast('Catalog entry added!');
    } catch (err) {
      showToast(err.message || 'Could not add item', 'error');
    }
  };

  const deleteCatalog = async (kind, id) => {
    try {
      await api.adminDeleteCatalogItem(kind, id);
      await loadOverview();
      showToast('Item removed from catalog', 'info');
    } catch {
      showToast('Failed to remove item', 'error');
    }
  };

  const sendFeedbackReply = async (id) => {
    try {
      await api.adminReplyFeedback(id, { adminReply: replyMap[id] || 'Reviewed and resolved.', status: 'resolved' });
      await loadOverview();
      showToast('Feedback updated');
    } catch {
      showToast('Failed to update feedback', 'error');
    }
  };

  const saveSettings = async (updates) => {
    try {
      await api.adminSaveSettings(updates);
      await loadOverview();
      showToast('System settings saved');
    } catch {
      showToast('Failed saving settings', 'error');
    }
  };

  const handleExportCsv = async (type) => {
    try {
      await api.adminDownloadCsv(type);
      showToast(`Exported ${type} CSV!`);
    } catch (err) {
      showToast(err.message || `Failed exporting ${type}`, 'error');
    }
  };

  if (loading && !data) {
    return <div className="h-64 rounded-2xl skeleton-shimmer" />;
  }

  if (!data) return null;

  return (
    <PlaneTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-sky-600" />
            Admin Control Console
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Users, destination catalog, live sentiment charts, CSV exports, and system configuration.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl text-xs font-semibold">
          {[
            { id: 'overview', label: 'Analytics' },
            { id: 'users', label: `Users (${data.users.length})` },
            { id: 'catalog', label: 'Catalog' },
            { id: 'feedback', label: `Feedback (${data.feedback.length})` },
            { id: 'settings', label: 'Settings' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview KPIs, Export CSV & Live Charts */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Users', value: data.stats.totalUsers, icon: Users },
              { label: 'Trips Created', value: data.stats.totalTrips, icon: Plane },
              { label: 'Catalog Entries', value: data.stats.catalogDestinations + data.stats.catalogHotels + data.stats.catalogAttractions, icon: Database },
              { label: 'Feedback Items', value: data.stats.totalFeedback, icon: MessageSquare },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div
                  key={k.label}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{k.label}</span>
                    <Icon className="w-4 h-4 text-sky-600" />
                  </div>
                  <div className="font-display font-bold text-2xl mt-2 tabular-nums">{k.value}</div>
                </div>
              );
            })}
          </div>

          {/* Export CSV Bar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-sm">Export Platform Data (CSV)</h2>
              <p className="text-xs text-slate-500">Sanitized spreadsheets for reporting and backups.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {['users', 'trips', 'feedback', 'catalog'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => handleExportCsv(kind)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold capitalize hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileDown className="w-3.5 h-3.5 text-sky-600" />
                  Export {kind}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Popular Destinations</h2>
              <div className="h-64">
                {data.popularDestinations.length === 0 ? (
                  <p className="text-xs text-slate-400 pt-10 text-center">No trip destinations recorded yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.popularDestinations}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="tripsCount" name="Trips" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Module Usage Analytics</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.moduleUsage}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="module" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="hits" name="Requests" fill="#f97316" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Feedback Sentiment Analysis</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.feedbackSentiment || []}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {(data.feedbackSentiment || []).map((entry, idx) => (
                        <Cell key={entry.name} fill={SENTIMENT_COLORS[idx % SENTIMENT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Users Management */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-4 font-medium">{u.name}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-500">{u.email}</td>
                  <td className="py-2.5 pr-4 text-xs capitalize">{u.role}</td>
                  <td className="py-2.5 pr-4 text-xs">
                    <span className={u.active !== false ? 'text-emerald-600' : 'text-rose-500'}>
                      {u.active !== false ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      {u.active !== false ? 'Disable' : 'Enable'}
                    </button>
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => deleteUser(u.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                        aria-label="Delete user"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Catalog Management */}
      {tab === 'catalog' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddCatalog}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <select
              value={newCatalog.kind}
              onChange={(e) => setNewCatalog({ ...newCatalog, kind: e.target.value })}
              className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium"
            >
              <option value="destinations">Destination</option>
              <option value="hotels">Hotel</option>
              <option value="attractions">Attraction</option>
            </select>
            <input
              type="text"
              placeholder="Name"
              required
              value={newCatalog.name}
              onChange={(e) => setNewCatalog({ ...newCatalog, name: e.target.value })}
              className="sm:col-span-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder={newCatalog.kind === 'destinations' ? 'Country' : 'Destination city'}
              value={newCatalog.kind === 'destinations' ? newCatalog.country : newCatalog.destination}
              onChange={(e) =>
                newCatalog.kind === 'destinations'
                  ? setNewCatalog({ ...newCatalog, country: e.target.value })
                  : setNewCatalog({ ...newCatalog, destination: e.target.value })
              }
              className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Summary / notes"
              value={newCatalog.summary}
              onChange={(e) => setNewCatalog({ ...newCatalog, summary: e.target.value })}
              className="sm:col-span-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-xl bg-sky-600 text-white text-xs font-semibold py-2 flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Entry
            </button>
          </form>

          {['destinations', 'hotels', 'attractions'].map((kind) => (
            <div
              key={kind}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h3 className="font-display font-semibold text-sm capitalize">
                {kind} ({(data.catalog[kind] || []).length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {(data.catalog[kind] || []).slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className="text-slate-500 truncate">
                        {item.destination || item.country}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCatalog(kind, item.id)}
                      className="text-rose-500 p-1 shrink-0"
                      aria-label="Delete catalog item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Feedback & Support */}
      {tab === 'feedback' && (
        <div className="space-y-3">
          {data.feedback.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              No user feedback submitted yet.
            </div>
          ) : (
            data.feedback.map((f) => (
              <div
                key={f.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">
                    {f.userName || f.userEmail} · {f.destination || 'General'} · Rating: {f.rating === 'up' ? 'Thumbs Up' : 'Thumbs Down'}
                  </span>
                  <span className="capitalize text-slate-500">Status: {f.status}</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{f.comment || 'No comment provided.'}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Write admin response..."
                    value={replyMap[f.id] ?? f.adminReply ?? ''}
                    onChange={(e) => setReplyMap({ ...replyMap, [f.id]: e.target.value })}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => sendFeedbackReply(f.id)}
                    className="px-4 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* System Settings */}
      {tab === 'settings' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-xl">
          <h2 className="font-display font-semibold text-base flex items-center gap-2">
            <Settings className="w-4 h-4 text-sky-600" />
            Platform Configuration
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span>Database Storage Mode</span>
              <span className="font-mono text-xs font-semibold uppercase text-sky-600">
                {data.stats.dbMode}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Cache Hit Rate</span>
              <span className="font-mono text-xs font-semibold">
                {data.stats.cache.hitRate}% ({data.stats.cache.entries} entries)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Default Currency</span>
              <select
                value={data.settings.defaultCurrency}
                onChange={(e) => saveSettings({ defaultCurrency: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => saveSettings({ clearCacheNow: true })}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Clear API &amp; AI Cache
              </button>
            </div>
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}
