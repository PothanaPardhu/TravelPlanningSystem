import { useEffect, useMemo, useState } from 'react';
import {
  Plane,
  Wallet,
  Building2,
  MapPin,
  CloudSun,
  Calendar,
  ArrowRight,
  Wind,
  Droplets,
  Languages,
  ShieldAlert,
  Award,
  CheckCircle2,
  Circle,
  Luggage,
  FileCheck2,
  Sparkles,
  Navigation,
  Plus,
  Loader2,
  Compass,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { api } from '../services/api.js';
import { formatMoney, formatDateShort, resolveDestinationImage } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';
import { SafeImage } from '../components/SafeImage.jsx';

function AnimatedCounter({ value }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = null;
    const start = performance.now();
    const duration = 550;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      setDisplay(Math.round(target * p));
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target]);

  return <span>{display}</span>;
}

const DEFAULT_DOCUMENTS = [
  { id: 'doc-passport', label: 'Passport / Gov Photo ID', expiryDate: '2028-06-01', checked: true },
  { id: 'doc-tickets', label: 'Flight / Train Booking Confirmation', expiryDate: '', checked: false },
  { id: 'doc-hotel', label: 'Hotel Reservation Vouchers', expiryDate: '', checked: false },
  { id: 'doc-insurance', label: 'Travel & Medical Insurance Card', expiryDate: '2026-12-31', checked: false },
];

export default function DashboardPage() {
  const { user, trips, activeTripId, setActiveTripId, refreshTrips } = useAuth();
  const { showToast } = useToast();
  const planeNavigate = usePlaneNavigate();

  const [savedHotels, setSavedHotels] = useState([]);
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [packingLoading, setPackingLoading] = useState(false);

  const [newPackingText, setNewPackingText] = useState('');
  const [newDocLabel, setNewDocLabel] = useState('');
  const [newDocExpiry, setNewDocExpiry] = useState('');

  const upcomingTrips = useMemo(
    () => [...trips].sort((a, b) => (a.startDate || '').localeCompare(b.startDate || '')),
    [trips]
  );
  const nextTrip = useMemo(
    () => upcomingTrips.find((t) => t.id === activeTripId) || upcomingTrips[0] || null,
    [upcomingTrips, activeTripId]
  );

  // Local fallbacks when no trip is saved yet
  const [localPacking, setLocalPacking] = useState([]);
  const [localDocs, setLocalDocs] = useState(DEFAULT_DOCUMENTS);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [hRes, pRes, wRes] = await Promise.all([
          api.getSavedHotels().catch(() => ({ saved: [] })),
          api.getSavedPlaces().catch(() => ({ saved: [] })),
          api.getWeather(nextTrip?.destination || user?.homeCity || 'Goa').catch(() => ({ weather: null })),
        ]);
        if (!mounted) return;
        setSavedHotels(hRes.saved || []);
        setSavedPlaces(pRes.saved || []);
        setWeather(wRes.weather || null);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [nextTrip?.destination, user?.homeCity]);

  const totalBudgetSum = trips.reduce((acc, t) => acc + Number(t.totalBudget || 0), 0);
  const displayCurrency = nextTrip?.currency || user?.currency || 'INR';

  const daysUntilNext = nextTrip?.startDate
    ? Math.max(0, Math.ceil((new Date(nextTrip.startDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;

  // Gamification & Travel Stats
  const uniqueDestinations = useMemo(
    () => new Set(trips.map((t) => (t.destination || '').trim().toLowerCase()).filter(Boolean)).size,
    [trips]
  );
  const visitedStopsCount = useMemo(
    () => trips.reduce((s, t) => s + (t.completedStopIds?.length || 0), 0) + savedPlaces.length,
    [trips, savedPlaces.length]
  );
  const estimatedSavings = Math.round(totalBudgetSum * 0.12);

  const badges = useMemo(() => {
    const out = [];
    if (trips.length >= 1) out.push({ name: 'First Horizon', desc: 'Created your first itinerary' });
    if (uniqueDestinations >= 2) out.push({ name: 'Multi-City Explorer', desc: `${uniqueDestinations} destinations planned` });
    if (trips.some((t) => (t.travelers?.children || 0) > 0 || (t.travelers?.seniors || 0) > 0)) {
      out.push({ name: 'Family Architect', desc: 'Planned multi-age accessible travel' });
    }
    if (visitedStopsCount >= 3) out.push({ name: 'Trailblazer', desc: 'Checked off & saved 3+ landmarks' });
    if (out.length === 0) out.push({ name: 'Ready to Fly', desc: 'Save your first trip to unlock badges' });
    return out;
  }, [trips, uniqueDestinations, visitedStopsCount]);

  // "Today" Mode calculation for nextTrip
  const todayPlan = useMemo(() => {
    const days = nextTrip?.itinerary?.days || [];
    if (!days.length) return null;
    const startMs = nextTrip?.startDate ? new Date(nextTrip.startDate).getTime() : Date.now();
    const diffDays = Math.floor((Date.now() - startMs) / 86400000);
    const dayIdx = diffDays >= 0 && diffDays < days.length ? diffDays : 0;
    const activeDay = days[dayIdx];
    const completed = new Set(nextTrip.completedStopIds || []);
    const stops = (activeDay?.activities || []).map((a, idx) => {
      const stopId = `d${activeDay.dayNumber}-s${idx}`;
      return { ...a, stopId, done: completed.has(stopId) };
    });
    const nextUnvisited = stops.find((s) => !s.done) || null;
    return { activeDay, stops, nextUnvisited, isLiveToday: diffDays >= 0 && diffDays < days.length };
  }, [nextTrip]);

  const packingList = useMemo(() => {
    if (nextTrip?.packingChecklist?.length) return nextTrip.packingChecklist;
    if (nextTrip?.itinerary?.packingList?.length) {
      return nextTrip.itinerary.packingList.map((item, idx) =>
        typeof item === 'string'
          ? { id: `pack-${idx}`, label: item, category: 'Essentials', checked: false }
          : item
      );
    }
    return localPacking;
  }, [nextTrip, localPacking]);

  const documentsList = useMemo(() => {
    if (nextTrip?.documentsChecklist?.length) return nextTrip.documentsChecklist;
    return localDocs;
  }, [nextTrip, localDocs]);

  const persistTripPatch = async (patch) => {
    if (!nextTrip?.id) return;
    try {
      await api.updateTrip(nextTrip.id, patch);
      await refreshTrips();
    } catch {
      showToast('Saved locally; sync failed.', 'error');
    }
  };

  const toggleStopVisited = async (stopId) => {
    if (!nextTrip?.id) return;
    const cur = new Set(nextTrip.completedStopIds || []);
    if (cur.has(stopId)) cur.delete(stopId);
    else cur.add(stopId);
    await persistTripPatch({ completedStopIds: Array.from(cur) });
  };

  const handleGeneratePacking = async () => {
    const targetDest = nextTrip?.destination || user?.homeCity || 'Goa';
    setPackingLoading(true);
    try {
      const res = await api.generatePackingList({
        destination: targetDest,
        startDate: nextTrip?.startDate,
        endDate: nextTrip?.endDate,
        travelers: nextTrip?.travelers || user?.defaultTravelers,
        specialNeeds: nextTrip?.specialNeeds || user?.mobilityNeeds || [],
      });
      const items = (res.items || []).map((it, idx) => ({
        id: `ai-pack-${Date.now()}-${idx}`,
        label: it.label || String(it),
        category: it.category || 'Smart Gear',
        checked: false,
      }));
      if (nextTrip?.id) {
        await persistTripPatch({ packingChecklist: items });
      } else {
        setLocalPacking(items);
      }
      showToast(`Weather & age-aware packing list ready for ${targetDest}!`);
    } catch (err) {
      showToast(err.message || 'Could not generate packing list', 'error');
    } finally {
      setPackingLoading(false);
    }
  };

  const togglePackingItem = async (id) => {
    const updated = packingList.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item
    );
    if (nextTrip?.id) await persistTripPatch({ packingChecklist: updated });
    else setLocalPacking(updated);
  };

  const addPackingItem = async (e) => {
    e.preventDefault();
    if (!newPackingText.trim()) return;
    const updated = [
      ...packingList,
      { id: `pack-${Date.now()}`, label: newPackingText.trim(), category: 'Custom', checked: false },
    ];
    setNewPackingText('');
    if (nextTrip?.id) await persistTripPatch({ packingChecklist: updated });
    else setLocalPacking(updated);
  };

  const toggleDocument = async (id) => {
    const updated = documentsList.map((d) =>
      d.id === id ? { ...d, checked: !d.checked } : d
    );
    if (nextTrip?.id) await persistTripPatch({ documentsChecklist: updated });
    else setLocalDocs(updated);
  };

  const addDocument = async (e) => {
    e.preventDefault();
    if (!newDocLabel.trim()) return;
    const updated = [
      ...documentsList,
      { id: `doc-${Date.now()}`, label: newDocLabel.trim(), expiryDate: newDocExpiry, checked: false },
    ];
    setNewDocLabel('');
    setNewDocExpiry('');
    if (nextTrip?.id) await persistTripPatch({ documentsChecklist: updated });
    else setLocalDocs(updated);
  };

  const packingDoneCount = packingList.filter((i) => i.checked).length;
  const packingPercent = packingList.length
    ? Math.round((packingDoneCount / packingList.length) * 100)
    : 0;

  return (
    <PlaneTransition className="space-y-8">
      {/* Greeting + Countdown Hero */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-sky-600 via-sky-700 to-teal-700 text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-sky-100">
            Welcome back, {user?.name || 'Traveler'}
            {nextTrip?.travelPersonality?.badge ? ` · ${nextTrip.travelPersonality.badge}` : ''}
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            {nextTrip ? `Next up: ${nextTrip.destination}` : 'Ready to plan your next trip?'}
          </h1>
          <p className="text-sm text-sky-100/90 max-w-xl">
            {nextTrip
              ? `${formatDateShort(nextTrip.startDate)} – ${formatDateShort(nextTrip.endDate)} · ${
                  daysUntilNext === 0
                    ? 'Departing today'
                    : `${daysUntilNext} day${daysUntilNext === 1 ? '' : 's'} remaining`
                }`
              : 'Create an age-aware itinerary with dynamic budgets, room-fit hotels, and interactive sightseeing routes.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            type="button"
            onClick={(e) => planeNavigate('/planner', e, '/planner')}
            className="px-5 py-2.5 rounded-xl bg-white text-sky-800 text-sm font-semibold hover:bg-sky-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plane className="w-4 h-4" />
            Plan New Trip
          </button>
          {nextTrip && (
            <button
              type="button"
              onClick={(e) => {
                setActiveTripId(nextTrip.id);
                planeNavigate('/budget', e, '/budget');
              }}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              View Budget
            </button>
          )}
        </div>
      </div>

      {/* Animated Gamification & Travel KPI Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Trips Planned', raw: trips.length, isMoney: false, icon: Plane, to: '/planner', color: 'text-sky-600' },
          { label: 'Destinations Explored', raw: uniqueDestinations, isMoney: false, icon: Compass, to: '/places', color: 'text-teal-600' },
          { label: 'Places Visited / Saved', raw: visitedStopsCount, isMoney: false, icon: MapPin, to: '/places', color: 'text-indigo-500' },
          { label: 'Estimated Smart Savings', raw: estimatedSavings, isMoney: true, icon: Wallet, to: '/budget', color: 'text-orange-500' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={(e) => planeNavigate(stat.to, e, stat.to)}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-sky-300 dark:hover:border-sky-700 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{stat.label}</span>
                <Icon className={`w-4 h-4 ${stat.color}`} />
              </div>
              <div className="font-display font-bold text-2xl mt-2 tabular-nums text-slate-900 dark:text-white">
                {loading ? (
                  '—'
                ) : stat.isMoney ? (
                  formatMoney(stat.raw, displayCurrency)
                ) : (
                  <AnimatedCounter value={stat.raw} />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Gamification Badges Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          <Award className="w-4 h-4" />
          <span>Earned Travel Badges</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {badges.map((b) => (
            <div
              key={b.name}
              title={b.desc}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-xs font-semibold text-amber-800 dark:text-amber-200"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{b.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* "Today" Mode + Weather Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today Mode Card */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base flex items-center gap-2">
                <Navigation className="w-4 h-4 text-sky-600" />
                {todayPlan?.isLiveToday ? 'Today Mode — Live Stops' : 'Today Mode — Next Trip Day 1 Preview'}
              </h2>
              <p className="text-xs text-slate-500">
                {nextTrip ? `${nextTrip.destination} · ${todayPlan?.activeDay?.title || 'Day 1'}` : 'Save an itinerary to activate Today Mode'}
              </p>
            </div>
            {todayPlan?.nextUnvisited && (
              <button
                type="button"
                onClick={(e) => planeNavigate('/places', e, '/places')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
              >
                <Navigation className="w-3.5 h-3.5" />
                Next: {todayPlan.nextUnvisited.name}
              </button>
            )}
          </div>

          {!todayPlan ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
              Generate and save a trip in AI Trip Wizard to see live stops and next-stop navigation here.
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayPlan.stops.map((s) => (
                <div
                  key={s.stopId}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                    s.done
                      ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleStopVisited(s.stopId)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1"
                  >
                    {s.done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold truncate ${s.done ? 'line-through text-slate-400' : ''}`}>
                        {s.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <Clock className="w-3 h-3" /> {s.time || s.slot} · {s.travelTimeFromPrevious || s.duration}
                      </div>
                    </div>
                  </button>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 capitalize">
                    {s.done ? 'Visited' : s.slot}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Weather Snapshot */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Destination Weather Snapshot
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                7-day Open-Meteo forecast for {weather?.city || nextTrip?.destination || 'Goa'}
              </p>
            </div>
            <CloudSun className="w-6 h-6 text-orange-500" />
          </div>

          {weather ? (
            <>
              <div className="flex items-baseline justify-between py-2 border-y border-slate-100 dark:border-slate-800">
                <div>
                  <span className="font-display font-bold text-4xl tabular-nums">
                    {weather.temperatureC}°C
                  </span>
                  <span className="ml-2 text-sm text-slate-600 dark:text-slate-300">
                    {weather.condition}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" /> {weather.humidity}%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" /> {weather.windKmh} km/h
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 text-center">
                {(weather.daily || []).slice(0, 7).map((d) => (
                  <div
                    key={d.date}
                    className={`rounded-xl p-2 text-xs ${
                      d.rainFlag
                        ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800'
                        : 'bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                      {new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' })}
                    </div>
                    <div className="font-mono font-semibold mt-1 tabular-nums text-[11px]">
                      {d.maxC}°/{d.minC}°
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-32 rounded-xl skeleton-shimmer" />
          )}
        </div>
      </div>

      {/* Travel Tools: AI Smart Packing Checklist + Documents Expiry Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base flex items-center gap-2">
                <Luggage className="w-4 h-4 text-orange-500" />
                AI Smart Packing Checklist
              </h2>
              <p className="text-xs text-slate-500">
                Weather &amp; age-aware gear · {packingDoneCount}/{packingList.length} packed ({packingPercent}%)
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePacking}
              disabled={packingLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-60"
            >
              {packingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              AI Smart Pack
            </button>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${packingPercent}%` }} />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {packingList.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Click "AI Smart Pack" to generate tailored essentials for your destination weather and ages.
              </p>
            ) : (
              packingList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => togglePackingItem(item.id)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {item.checked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={item.checked ? 'line-through text-slate-400' : 'font-medium'}>
                      {item.label}
                    </span>
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">{item.category}</span>
                </button>
              ))
            )}
          </div>

          <form onSubmit={addPackingItem} className="flex gap-2">
            <input
              type="text"
              placeholder="Add custom packing item..."
              value={newPackingText}
              onChange={(e) => setNewPackingText(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Documents Checklist with Expiry Reminders */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="font-display font-semibold text-base flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-teal-600" />
              Documents &amp; Expiry Reminders
            </h2>
            <p className="text-xs text-slate-500">
              Keep passports, visas, tickets, and insurance ready before departure.
            </p>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {documentsList.map((doc) => {
              const daysLeft = doc.expiryDate
                ? Math.ceil((new Date(doc.expiryDate).getTime() - Date.now()) / 86400000)
                : null;
              const expiringSoon = daysLeft != null && daysLeft <= 180;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDocument(doc.id)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {doc.checked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={doc.checked ? 'line-through text-slate-400' : 'font-medium'}>
                      {doc.label}
                    </span>
                  </span>
                  {doc.expiryDate && (
                    <span
                      className={`text-[11px] font-mono shrink-0 px-2 py-0.5 rounded-md ${
                        expiringSoon
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      {daysLeft <= 0 ? 'Expired!' : `Exp ${doc.expiryDate}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <form onSubmit={addDocument} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="Document (e.g. Schengen Visa)"
              value={newDocLabel}
              onChange={(e) => setNewDocLabel(e.target.value)}
              className="sm:col-span-6 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
            />
            <input
              type="date"
              value={newDocExpiry}
              onChange={(e) => setNewDocExpiry(e.target.value)}
              className="sm:col-span-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="sm:col-span-2 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold flex items-center justify-center">
              Add
            </button>
          </form>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
          Quick Actions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { title: 'AI Trip Wizard', desc: 'Build age-paced day plans', to: '/planner', icon: Plane },
            { title: 'Budget & Group Split', desc: 'Simulator, receipts & settle-up', to: '/budget', icon: Wallet },
            { title: 'Hotel Room-Fit Search', desc: 'Match rooms to adults & kids', to: '/hotels', icon: Building2 },
            { title: 'Local Gems & Map', desc: 'Clustered routes & essentials', to: '/places', icon: MapPin },
            { title: 'Live Translator', desc: '30+ languages & voice audio', to: '/translator', icon: Languages },
            { title: 'Emergency SOS Guide', desc: 'Helplines, hospitals & safety', to: '/emergency', icon: ShieldAlert },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.to}
                type="button"
                onClick={(e) => planeNavigate(act.to, e, act.to)}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-sky-400 dark:hover:border-sky-600 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${act.to === '/emergency' ? 'text-rose-500' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {act.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {act.desc}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Upcoming Trips & Recent Activity */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            Your Trips &amp; Itineraries
          </h2>
          <button
            type="button"
            onClick={(e) => planeNavigate('/planner', e, '/planner')}
            className="text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline"
          >
            + Create trip
          </button>
        </div>

        {upcomingTrips.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
            <Calendar className="w-8 h-8 text-sky-500 mx-auto" />
            <h3 className="font-display font-semibold text-lg">No trips saved yet</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Start in the AI Trip Wizard to generate a customized day-by-day itinerary with automatic group budgeting.
            </p>
            <button
              type="button"
              onClick={(e) => planeNavigate('/planner', e, '/planner')}
              className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 transition-colors"
            >
              Launch Trip Wizard
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {upcomingTrips.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                <div className="h-36 overflow-hidden relative">
                  <SafeImage
                    src={resolveDestinationImage(t.destination)}
                    alt={t.destination}
                    fallbackTitle={t.destination}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end p-4">
                    <div className="text-white">
                      <div className="font-display font-bold text-lg">{t.destination}</div>
                      <div className="text-xs text-slate-200">
                        {formatDateShort(t.startDate)} – {formatDateShort(t.endDate)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                  <div className="text-slate-600 dark:text-slate-300 space-y-1">
                    <div>
                      Group: {t.travelers?.adults || 0} adults · {t.travelers?.children || 0} children · {t.travelers?.seniors || 0} seniors
                    </div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      Budget: {formatMoney(t.totalBudget, t.currency)} · {t.travelStyle}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={(e) => {
                        setActiveTripId(t.id);
                        planeNavigate('/planner', e, '/planner');
                      }}
                      className="flex-1 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-100 transition-colors"
                    >
                      Open Itinerary
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        setActiveTripId(t.id);
                        planeNavigate('/budget', e, '/budget');
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Budget
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PlaneTransition>
  );
}
