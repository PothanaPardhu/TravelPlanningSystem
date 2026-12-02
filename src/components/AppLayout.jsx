import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Plane,
  Wallet,
  Building2,
  MapPin,
  Languages,
  ShieldAlert,
  User,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  MoreHorizontal,
  X,
  Search,
  Volume2,
  VolumeX,
  Globe2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { isSoundEnabled, setSoundEnabled, playClickChime } from '../utils/sound.js';
import { ChatbotWidget } from './ChatbotWidget.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallBanner.jsx';

export function AppLayout({ children }) {
  const { user, trips, activeTripId, setActiveTripId, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, setLang, t, languages } = useI18n();
  const location = useLocation();
  const planeNavigate = usePlaneNavigate();
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Cache trips offline cleanly for PWA offline resilience
  useEffect(() => {
    if (trips?.length) {
      try {
        localStorage.setItem('tg_offline_trips', JSON.stringify(trips));
      } catch {
        // ignore quota errors
      }
    }
  }, [trips]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playClickChime();
  };

  const navItems = [
    { to: '/dashboard', label: t('navDashboard'), shortLabel: 'Home', icon: LayoutDashboard },
    { to: '/planner', label: t('navPlanner'), shortLabel: 'Plan', icon: Plane },
    { to: '/budget', label: t('navBudget'), shortLabel: 'Budget', icon: Wallet },
    { to: '/hotels', label: t('navHotels'), shortLabel: 'Hotels', icon: Building2 },
    { to: '/places', label: t('navPlaces'), shortLabel: 'Places', icon: MapPin },
    { to: '/translator', label: t('navTranslator'), shortLabel: 'Translate', icon: Languages },
    { to: '/emergency', label: t('navEmergency'), shortLabel: 'SOS', icon: ShieldAlert },
    { to: '/profile', label: t('navProfile'), shortLabel: 'Profile', icon: User },
    ...(user?.role === 'admin'
      ? [{ to: '/admin', label: t('navAdmin'), shortLabel: 'Admin', icon: ShieldCheck }]
      : []),
  ];

  const mobilePrimary = navItems.slice(0, 4);
  const mobileSecondary = navItems.slice(4);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 mesh-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-lg z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={(e) => planeNavigate('/dashboard', e, '/dashboard')}
            className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-600 to-teal-500 text-white flex items-center justify-center shadow-sm">
              <Plane className="w-4 h-4" />
            </span>
            {t('appName')}
          </button>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <button
                key={item.to}
                type="button"
                data-plane-target={item.to}
                onClick={(e) => planeNavigate(item.to, e, item.to)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.to === '/emergency' ? 'text-rose-500' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={(e) => planeNavigate('/destinations/goa', e)}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              location.pathname.startsWith('/destinations')
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Globe2 className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span className="truncate">City Guides</span>
          </button>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {languages.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  lang === l.code
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span className="truncate">{theme === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? t('soundOn') : t('soundOff')}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5 text-sky-500" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="truncate">{soundOn ? 'Sound' : 'Muted'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            {t('signOut')}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <OfflineIndicator />

        {/* Top Workspace Header */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display font-bold text-base text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              {t('appName')}
            </span>
            {trips.length > 0 && (
              <label className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="whitespace-nowrap">{t('activeTrip')}:</span>
                <select
                  value={activeTripId || ''}
                  onChange={(e) => setActiveTripId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 max-w-[190px] truncate"
                >
                  {trips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {trip.destination} ({trip.startDate})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open Command Palette"
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-500 dark:text-slate-300 hover:border-sky-400 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{t('quickJump')}</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={(e) => planeNavigate('/planner', e, '/planner')}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 shadow-sm"
            >
              {t('newTrip')}
            </button>

            <button
              type="button"
              onClick={(e) => planeNavigate('/profile', e, '/profile')}
              className="flex items-center gap-2 px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center">
                {(user?.name || 'U')[0].toUpperCase()}
              </span>
              <span className="hidden md:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[100px] truncate">
                {user?.name}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg flex items-center justify-around px-1"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <button
              key={item.to}
              type="button"
              data-plane-target={item.to}
              onClick={(e) => planeNavigate(item.to, e, item.to)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[56px] rounded-xl text-[11px] font-medium ${
                active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[56px] rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          <MoreHorizontal className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMoreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end">
          <div className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between mb-2">
              <span className="font-display font-semibold text-base">All Travel Tools</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex-1">
                {languages.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLang(l.code)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                      lang === l.code ? 'bg-white dark:bg-slate-900 text-sky-600' : 'text-slate-500'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setPaletteOpen(true);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                Jump
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {mobileSecondary.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    type="button"
                    data-plane-target={item.to}
                    onClick={(e) => {
                      setMobileMoreOpen(false);
                      planeNavigate(item.to, e, item.to);
                    }}
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-sm font-medium text-left"
                  >
                    <Icon className={`w-4 h-4 ${item.to === '/emergency' ? 'text-rose-500' : 'text-sky-600'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full mt-2 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-medium"
            >
              {t('signOut')}
            </button>
          </div>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <ChatbotWidget />
    </div>
  );
}
