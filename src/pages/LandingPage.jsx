import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Plane,
  ArrowRight,
  MapPin,
  Wallet,
  Languages,
  ShieldAlert,
  Sun,
  Moon,
  Compass,
  Calendar,
  Users,
  Sparkles,
  Volume2,
  VolumeX,
  Star,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { POPULAR_DESTINATIONS } from '../utils/format.js';
import { isSoundEnabled, setSoundEnabled, playClickChime } from '../utils/sound.js';
import { Globe3D } from '../components/Globe3D.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { SafeImage } from '../components/SafeImage.jsx';
import { PWAInstallButton } from '../components/PWAInstallBanner.jsx';

const VIBE_FILTERS = ['All', 'Beach', 'Cultural', 'Romantic', 'Spiritual', 'Foodie', 'Family'];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const { lang, setLang, t, languages } = useI18n();
  const planeNavigate = usePlaneNavigate();

  const [selectedDest, setSelectedDest] = useState('Goa');
  const [searchDates, setSearchDates] = useState('2026-11-12');
  const [searchGuests, setSearchGuests] = useState('2 Adults, 1 Senior');
  const [searchBudget, setSearchBudget] = useState('45000');
  const [vibeFilter, setVibeFilter] = useState('All');
  const [cursorGlow, setCursorGlow] = useState({ x: -200, y: -200 });
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  const filteredDestinations =
    vibeFilter === 'All'
      ? POPULAR_DESTINATIONS
      : POPULAR_DESTINATIONS.filter((d) => d.vibe?.toLowerCase() === vibeFilter.toLowerCase());

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playClickChime();
  };

  const handleQuickPlan = (cityName, event) => {
    const targetCity = cityName || selectedDest || 'Goa';
    const destSlug = `/planner?destination=${encodeURIComponent(targetCity)}&budget=${encodeURIComponent(searchBudget || '45000')}&start=${encodeURIComponent(searchDates)}`;
    const targetRoute = user ? destSlug : `/register?next=${encodeURIComponent(destSlug)}`;
    planeNavigate(targetRoute, event, '/planner');
  };

  return (
    <div
      onMouseMove={(e) => setCursorGlow({ x: e.clientX, y: e.clientY })}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative overflow-x-hidden"
    >
      {/* Subtle Ambient Cursor Glow (desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 hidden lg:block transition-opacity duration-300"
        style={{
          background: `radial-gradient(420px circle at ${cursorGlow.x}px ${cursorGlow.y}px, rgba(14, 165, 233, 0.09), transparent 70%)`,
        }}
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-600 to-teal-500 text-white flex items-center justify-center shadow-sm">
              <Plane className="w-4 h-4" />
            </span>
            {t('appName')}
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#destinations" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              Destinations
            </a>
            <Link to="/destinations/goa" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap">
              City Guides
            </Link>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap"
            >
              {user ? t('navDashboard') : t('signIn')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {/* EN / HI / TE Language Switcher */}
            <div className="hidden sm:flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-0.5">
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    lang === l.code
                      ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label="Toggle UI sound"
              title={soundOn ? t('soundOn') : t('soundOff')}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-sky-500" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color mode"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              data-plane-target="/planner"
              onClick={(e) => handleQuickPlan(selectedDest, e)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 text-white text-sm font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 shadow-md shadow-sky-600/20"
            >
              {user ? t('navPlanner') : t('getStarted')}
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Cinematic Hero with Interactive 3D Globe */}
      <section className="relative overflow-hidden bg-slate-950 text-white border-b border-slate-800">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(14,165,233,0.22),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(20,184,166,0.18),_transparent_55%)]"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:py-16 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-6 z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('heroBadge')}</span>
            </div>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[3.35rem] leading-[1.06] tracking-tight text-balance">
              {t('heroTitle')}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              {t('heroSubtitle')}
            </p>

            {/* Floating Glassmorphism Quick-Plan Search Widget */}
            <div className="rounded-2xl border border-white/15 bg-white/10 backdrop-blur-xl p-3.5 shadow-2xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <label className="rounded-xl bg-slate-900/75 border border-white/10 px-3 py-2 block">
                  <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                    <MapPin className="w-3 h-3" /> Where
                  </span>
                  <input
                    type="text"
                    value={selectedDest}
                    onChange={(e) => setSelectedDest(e.target.value)}
                    placeholder="Goa, Paris, Tokyo..."
                    className="w-full bg-transparent text-sm font-semibold text-white focus:outline-none mt-0.5"
                  />
                </label>

                <label className="rounded-xl bg-slate-900/75 border border-white/10 px-3 py-2 block">
                  <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                    <Calendar className="w-3 h-3" /> When
                  </span>
                  <input
                    type="date"
                    value={searchDates}
                    onChange={(e) => setSearchDates(e.target.value)}
                    className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none mt-1"
                  />
                </label>

                <label className="rounded-xl bg-slate-900/75 border border-white/10 px-3 py-2 block">
                  <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                    <Users className="w-3 h-3" /> Guests
                  </span>
                  <input
                    type="text"
                    value={searchGuests}
                    onChange={(e) => setSearchGuests(e.target.value)}
                    className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none mt-1"
                  />
                </label>

                <label className="rounded-xl bg-slate-900/75 border border-white/10 px-3 py-2 block">
                  <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                    <Wallet className="w-3 h-3" /> Budget (₹)
                  </span>
                  <input
                    type="number"
                    min="5000"
                    step="1000"
                    value={searchBudget}
                    onChange={(e) => setSearchBudget(e.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-white font-mono focus:outline-none mt-0.5"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleQuickPlan(selectedDest, e)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-teal-500 text-white text-sm font-bold hover:opacity-95 transition-opacity shadow-lg shadow-sky-500/25"
                  >
                    <span>{t('startPlanning')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <Link
                    to={`/destinations/${encodeURIComponent((selectedDest || 'goa').toLowerCase().split(',')[0].trim())}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-100 transition-colors"
                  >
                    Explore {selectedDest || 'Goa'} Guide
                  </Link>
                </div>
                <span className="text-[11px] text-slate-400">
                  100% Free Open-Meteo, Frankfurter &amp; OSM
                </span>
              </div>
            </div>
          </div>

          {/* Interactive 3D Three.js Rotating Globe */}
          <div className="lg:col-span-6 relative">
            <ErrorBoundary title="3D Globe fell back to city selector">
              <Globe3D
                selectedDestination={selectedDest}
                onSelectDestination={(city) => {
                  playClickChime();
                  setSelectedDest(city.name);
                }}
              />
            </ErrorBoundary>
          </div>
        </div>
      </section>

      {/* 4-column Capability Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Curated Destinations', value: '17+ Cities', note: 'India & Global hubs' },
            { label: 'Age-Aware Pricing', value: '0–2 / 3–12 / 60+', note: 'Exact fares & rooms' },
            { label: 'Weather + Plan B', value: 'Open-Meteo 7-Day', note: 'Rain-smart indoor swaps' },
            { label: 'Live Currency & Voice', value: 'Frankfurter FX', note: 'EN / HI / TE + 30 langs' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
              <div className="font-display font-bold text-xl text-slate-900 dark:text-white mt-1 tabular-nums">
                {item.value}
              </div>
              <div className="text-xs text-sky-600 dark:text-sky-400 mt-1">{item.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Asymmetric Bento Grid Capabilities */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white tracking-tight text-balance">
            Built for real-world families, solo explorers, and senior travelers.
          </h2>
          <p className="text-slate-600 dark:text-slate-300 mt-2">
            Every recommendation adapts to traveler ages, mobility preferences, live weather alerts, and real-time exchange rates.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">01. Live-Streamed AI Trip Wizard</p>
                <h3 className="font-display font-bold text-xl mt-1">
                  Day-by-Day Streaming Itineraries with Rainy-Day Plan B
                </h3>
              </div>
              <Compass className="w-6 h-6 text-sky-600 shrink-0" />
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Watch your itinerary stream live day by day with numbered Leaflet map stops, walking effort badges, why-this-place context, one-tap AI refinements (cheaper, relaxed, more food), confetti launch, shareable poster card, and branded PDF export.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">02. Group Budget &amp; Splits</p>
                <h3 className="font-display font-bold text-xl mt-1">Live Simulator + Receipt Snapshots</h3>
              </div>
              <Wallet className="w-6 h-6 text-orange-500 shrink-0" />
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Simulate stay, food &amp; transport sliders, track receipts, settle who-owes-whom balances, and convert currencies live via Frankfurter.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-teal-600 dark:text-teal-400">03. Local Gems &amp; Maps</p>
                <h3 className="font-display font-bold text-xl mt-1">Hidden Spots, Fuel &amp; Restrooms</h3>
              </div>
              <MapPin className="w-6 h-6 text-teal-600 shrink-0" />
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Discover curated street food, festivals, etiquette, wheelchair-accessible essentials, and walking time from city center.
            </p>
          </div>

          <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">04. Offline PWA, Voice &amp; SOS</p>
                <h3 className="font-display font-bold text-xl mt-1">
                  Installable PWA, Voice Chatbot &amp; One-Tap Emergency SOS
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Languages className="w-5 h-5 text-sky-600" />
                <ShieldAlert className="w-5 h-5 text-rose-500" />
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Speak directly to TravelGenie Assistant to rearrange stops or adjust budgets, use Today Mode with AI packing &amp; document checklists, and access hospitals, police &amp; saved phrases even offline.
            </p>
          </div>
        </div>
      </section>

      {/* Trending Destinations Bento + Vibe Filters */}
      <section id="destinations" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white tracking-tight">
              Explore {POPULAR_DESTINATIONS.length} Curated Destinations
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Click any city for its Wikimedia photo gallery, 12-month climate chart, REST Countries facts, and Local Gems.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VIBE_FILTERS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVibeFilter(v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  vibeFilter === v
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDestinations.map((dest) => (
            <motion.div
              key={dest.id}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2 }}
              className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-lg transition-shadow"
            >
              <Link to={`/destinations/${dest.id}`} className="block relative aspect-[4/3] overflow-hidden">
                <SafeImage
                  src={dest.image}
                  alt={dest.name}
                  fallbackTitle={dest.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent flex items-end p-4">
                  <div className="w-full flex items-end justify-between gap-2 text-white">
                    <div>
                      <span className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider">
                        {dest.country} · {dest.vibe}
                      </span>
                      <h3 className="font-display font-bold text-lg leading-tight">{dest.name}</h3>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/45 text-xs font-semibold">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      {dest.rating}
                    </span>
                  </div>
                </div>
              </Link>
              <div className="p-4 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">{dest.tag} · {dest.idealDays}</span>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/destinations/${dest.id}`}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400"
                  >
                    Guide
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => handleQuickPlan(dest.name, e)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition-colors"
                  >
                    Plan
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>TravelGenie — Generative AI Smart Travel Planning System</span>
          <span>Powered by Gemini, OpenStreetMap, Geoapify, Open-Meteo, Frankfurter &amp; REST Countries</span>
        </div>
      </footer>
    </div>
  );
}
