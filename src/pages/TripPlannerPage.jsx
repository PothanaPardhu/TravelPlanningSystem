import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { jsPDF } from 'jspdf';
import confetti from 'canvas-confetti';
import {
  Plane,
  RefreshCw,
  Save,
  FileDown,
  Share2,
  ThumbsUp,
  ThumbsDown,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Pencil,
  Sparkles,
  Clock,
  Navigation,
  Utensils,
  Luggage,
  Check,
  X,
  CloudRain,
  Umbrella,
  Footprints,
  ImageDown,
  ChevronRight,
  ChevronLeft,
  Compass,
  Award,
  Wallet,
  Heart,
  Flame,
  Coffee,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES, POPULAR_DESTINATIONS, formatMoney, computeDaysBetween } from '../utils/format.js';
import { TravelerFormFields } from '../components/TravelerFormFields.jsx';
import { PlaneTransition } from '../components/PlaneTransition.jsx';
import { DayRouteMap } from '../components/DayRouteMap.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { downloadTripPosterPng } from '../utils/posterCard.js';
import { playCelebrateChime, playClickChime } from '../utils/sound.js';

const INTEREST_OPTIONS = ['nature', 'temples', 'food', 'adventure', 'shopping', 'history', 'nightlife', 'relaxation'];
const SPECIAL_NEEDS_OPTIONS = ['wheelchair access', 'medical needs', 'avoid long walks', 'stroller friendly'];

const VIBE_OPTIONS = [
  { id: 'relaxed', label: 'Relaxed', desc: 'Slow mornings, scenic cafes & breezy pace', icon: Coffee },
  { id: 'adventurous', label: 'Adventurous', desc: 'Trails, viewpoints, water sports & thrills', icon: Flame },
  { id: 'romantic', label: 'Romantic', desc: 'Sunsets, waterfront dining & boutique stays', icon: Heart },
  { id: 'spiritual', label: 'Spiritual', desc: 'Sacred temples, meditation & quiet heritage', icon: Compass },
  { id: 'foodie', label: 'Foodie', desc: 'Street food trails, markets & local kitchens', icon: Utensils },
  { id: 'family', label: 'Family', desc: 'Kid-safe fun, easy transitions & rest stops', icon: Users },
];

const WIZARD_STEPS = [
  { id: 1, title: 'Destination' },
  { id: 2, title: 'Dates' },
  { id: 3, title: 'Travelers' },
  { id: 4, title: 'Budget' },
  { id: 5, title: 'Vibe' },
  { id: 6, title: 'Special Needs' },
];

function todayPlus(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

function fireCelebrationConfetti() {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    confetti({
      particleCount: 70,
      spread: 68,
      origin: { y: 0.65 },
    });
  } catch {
    // ignore confetti error
  }
}

export default function TripPlannerPage() {
  const { user, trips, activeTripId, setActiveTripId, refreshTrips } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    originCity: user?.homeCity || 'Mumbai',
    destination: 'Jaipur',
    startDate: todayPlus(14),
    endDate: todayPlus(17),
    totalBudget: 45000,
    currency: user?.currency || 'INR',
    travelStyle: 'Comfort',
    vibe: 'family',
    transportPreference: 'flight',
    foodPreference: user?.dietaryPreference || 'veg',
    interests: ['history', 'food', 'shopping'],
    specialNeeds: user?.mobilityNeeds || [],
    travelers: user?.defaultTravelers || { adults: 2, children: 0, childAges: [], seniors: 0 },
  });

  const [currentTripId, setCurrentTripId] = useState(null);
  const [shareId, setShareId] = useState(null);
  const [itinerary, setItinerary] = useState(null);

  const [generating, setGenerating] = useState(false);
  const [streamProgress, setStreamProgress] = useState(0);
  const [streamMessage, setStreamMessage] = useState('');
  const [streamDays, setStreamDays] = useState([]);

  const [saving, setSaving] = useState(false);
  const [refiningAction, setRefiningAction] = useState('');
  const [replacingKey, setReplacingKey] = useState(null);
  const [editingActivity, setEditingActivity] = useState(null);
  const [dragInfo, setDragInfo] = useState(null);
  const [feedbackSent, setFeedbackSent] = useState(null);

  // Handle URL query prefill (?destination=Goa&budget=60000&start=2026-...)
  useEffect(() => {
    const qDest = searchParams.get('destination');
    const qBudget = searchParams.get('budget');
    const qStart = searchParams.get('start');
    if (qDest || qBudget || qStart) {
      setActiveTripId(null);
      setCurrentTripId(null);
      setShareId(null);
      setItinerary(null);
      setForm((prev) => {
        const startDate = qStart || prev.startDate;
        const startMs = new Date(startDate).getTime();
        const endDate = Number.isFinite(startMs)
          ? new Date(startMs + 3 * 86400000).toISOString().slice(0, 10)
          : prev.endDate;
        return {
          ...prev,
          destination: qDest || prev.destination,
          totalBudget: qBudget ? Number(qBudget) || prev.totalBudget : prev.totalBudget,
          startDate,
          endDate,
        };
      });
      setStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load active trip if selected
  useEffect(() => {
    if (!activeTripId) return;
    if (searchParams.get('destination')) return;
    const found = trips.find((t) => t.id === activeTripId);
    if (found) {
      setCurrentTripId(found.id);
      setShareId(found.shareId || null);
      setForm({
        originCity: found.originCity || 'Mumbai',
        destination: found.destination || 'Jaipur',
        startDate: found.startDate || todayPlus(14),
        endDate: found.endDate || todayPlus(17),
        totalBudget: found.totalBudget || 45000,
        currency: found.currency || 'INR',
        travelStyle: found.travelStyle || 'Comfort',
        vibe: found.vibe || 'family',
        transportPreference: found.transportPreference || 'flight',
        foodPreference: found.foodPreference || 'veg',
        interests: found.interests || [],
        specialNeeds: found.specialNeeds || [],
        travelers: found.travelers || { adults: 2, children: 0, childAges: [], seniors: 0 },
      });
      setItinerary(found.itinerary || null);
    }
  }, [activeTripId, trips, searchParams]);

  const toggleArrayValue = (field, val) => {
    setForm((prev) => {
      const list = prev[field] || [];
      return {
        ...prev,
        [field]: list.includes(val) ? list.filter((x) => x !== val) : [...list, val],
      };
    });
  };

  const handleGenerate = async (e) => {
    if (e) e.preventDefault();
    const totalCount =
      Number(form.travelers.adults) +
      Number(form.travelers.children) +
      Number(form.travelers.seniors);
    if (totalCount < 1) {
      showToast('Please include at least 1 traveler.', 'error');
      setStep(3);
      return;
    }
    if (!form.originCity.trim() || !form.destination.trim()) {
      showToast('Please specify both origin city and destination.', 'error');
      setStep(1);
      return;
    }
    if (new Date(form.endDate) < new Date(form.startDate)) {
      showToast('End date must be on or after start date.', 'error');
      setStep(2);
      return;
    }
    if (Number(form.totalBudget) <= 0) {
      showToast('Total budget must be greater than 0.', 'error');
      setStep(4);
      return;
    }

    if (searchParams.get('destination')) {
      setSearchParams({});
    }

    setGenerating(true);
    setStreamProgress(10);
    setStreamMessage(`Preparing flight route to ${form.destination}...`);
    setStreamDays([]);
    setItinerary(null);
    setFeedbackSent(null);
    playClickChime();

    try {
      let receivedComplete = false;
      await api.streamItinerary(
        {
          ...form,
          totalBudget: Number(form.totalBudget),
        },
        {
          onProgress: ({ progress, message }) => {
            if (typeof progress === 'number') setStreamProgress(progress);
            if (message) setStreamMessage(message);
          },
          onDay: (day, dayIndex, totalDays) => {
            setStreamMessage(`Streaming Day ${dayIndex + 1} of ${totalDays}: ${day.theme || day.title}`);
            setStreamDays((prev) => {
              const filtered = prev.filter((d) => d.dayNumber !== day.dayNumber);
              return [...filtered, day].sort((a, b) => a.dayNumber - b.dayNumber);
            });
          },
          onComplete: (finalItinerary) => {
            receivedComplete = true;
            setStreamProgress(100);
            setItinerary(finalItinerary);
            fireCelebrationConfetti();
            playCelebrateChime();
            showToast(
              finalItinerary?.source === 'fallback'
                ? 'Itinerary ready (curated offline fallback).'
                : 'AI itinerary streamed for your group!'
            );
          },
          onError: (errMsg) => {
            throw new Error(errMsg);
          },
        }
      );

      if (!receivedComplete) {
        const res = await api.generateItinerary({
          ...form,
          totalBudget: Number(form.totalBudget),
        });
        setItinerary(res.itinerary);
        fireCelebrationConfetti();
        playCelebrateChime();
      }
    } catch (err) {
      showToast(err.message || 'Failed to generate itinerary.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveTrip = async () => {
    setSaving(true);
    try {
      const res = await api.saveTrip({
        id: currentTripId || undefined,
        title: `${form.destination} (${computeDaysBetween(form.startDate, form.endDate)}D)`,
        ...form,
        totalBudget: Number(form.totalBudget),
        travelPersonality: itinerary?.travelPersonality || undefined,
        itinerary,
      });
      setCurrentTripId(res.trip.id);
      setShareId(res.trip.shareId);
      setActiveTripId(res.trip.id);
      await refreshTrips();
      fireCelebrationConfetti();
      playCelebrateChime();
      showToast('Trip & group budget saved!');
    } catch (err) {
      showToast(err.message || 'Could not save trip.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRefine = async (action, dayNumber = 1) => {
    if (!itinerary) return;
    const key = `${action}-${dayNumber}`;
    setRefiningAction(key);
    try {
      const inlineTrip = {
        ...form,
        id: currentTripId || undefined,
        totalBudget: Number(form.totalBudget),
        itinerary,
      };
      const res = await api.refineItinerary({
        tripId: currentTripId || undefined,
        action,
        dayNumber,
        trip: inlineTrip,
      });
      setItinerary(res.itinerary);
      if (currentTripId) await refreshTrips();
      const labels = {
        regenerate_day: `Day ${dayNumber} regenerated!`,
        cheaper: 'Adjusted stops for lower budget.',
        relaxed: 'Paced schedule for a calmer day.',
        more_food: 'Added local culinary spots!',
        swap_rainy_day: `Swapped Day ${dayNumber} to indoor Rain Plan B!`,
      };
      showToast(labels[action] || 'Itinerary refined!');
    } catch (err) {
      showToast(err.message || 'Refinement failed', 'error');
    } finally {
      setRefiningAction('');
    }
  };

  const handleReplaceActivity = async (dayIdx, actIdx) => {
    const day = itinerary.days[dayIdx];
    const act = day.activities[actIdx];
    const key = `${dayIdx}-${actIdx}`;
    setReplacingKey(key);
    try {
      const res = await api.replaceActivity({
        destination: form.destination,
        dayNumber: day.dayNumber,
        slot: act.slot,
        currentName: act.name,
        travelers: form.travelers,
        foodPreference: form.foodPreference,
        currency: form.currency,
        specialNeeds: form.specialNeeds,
      });
      setItinerary((prev) => {
        const nextDays = prev.days.map((d, dI) =>
          dI === dayIdx
            ? {
                ...d,
                activities: d.activities.map((a, aI) => (aI === actIdx ? res.activity : a)),
              }
            : d
        );
        return { ...prev, days: nextDays };
      });
      showToast('Activity replaced with a fresh suggestion');
    } catch (err) {
      showToast(err.message || 'Failed to replace activity', 'error');
    } finally {
      setReplacingKey(null);
    }
  };

  const moveActivity = (dayIdx, fromIdx, toIdx) => {
    setItinerary((prev) => {
      const days = [...prev.days];
      const acts = [...days[dayIdx].activities];
      if (toIdx < 0 || toIdx >= acts.length) return prev;
      const [moved] = acts.splice(fromIdx, 1);
      acts.splice(toIdx, 0, moved);
      days[dayIdx] = { ...days[dayIdx], activities: acts };
      return { ...prev, days };
    });
  };

  const handleDropActivity = (targetDayIdx, targetActIdx) => {
    if (!dragInfo) return;
    const { dayIdx: srcDayIdx, actIdx: srcActIdx } = dragInfo;
    if (srcDayIdx === targetDayIdx && srcActIdx === targetActIdx) return;

    setItinerary((prev) => {
      const days = prev.days.map((d) => ({ ...d, activities: [...d.activities] }));
      const [moved] = days[srcDayIdx].activities.splice(srcActIdx, 1);
      days[targetDayIdx].activities.splice(targetActIdx, 0, moved);
      return { ...prev, days };
    });
    setDragInfo(null);
  };

  const saveEditedActivity = () => {
    if (!editingActivity) return;
    const { dayIdx, actIdx, data } = editingActivity;
    setItinerary((prev) => ({
      ...prev,
      days: prev.days.map((d, dI) =>
        dI === dayIdx
          ? { ...d, activities: d.activities.map((a, aI) => (aI === actIdx ? data : a)) }
          : d
      ),
    }));
    setEditingActivity(null);
    showToast('Activity updated');
  };

  const handleExportPdf = async () => {
    if (!itinerary) return;
    let budgetSummary = null;
    if (currentTripId) {
      try {
        const bRes = await api.getBudget(currentTripId);
        budgetSummary = bRes.budget;
      } catch {
        // optional
      }
    }

    const doc = new jsPDF();
    let y = 16;
    doc.setFontSize(18);
    doc.text(`TravelGenie: ${form.destination} (${form.vibe?.toUpperCase() || 'CUSTOM'})`, 14, y);
    y += 8;
    doc.setFontSize(10);
    doc.text(
      `From ${form.originCity} | ${form.startDate} to ${form.endDate} | Target Budget: ${formatMoney(
        form.totalBudget,
        form.currency
      )}`,
      14,
      y
    );
    y += 6;
    doc.text(
      `Group: ${form.travelers.adults} Adults, ${form.travelers.children} Children, ${form.travelers.seniors} Seniors`,
      14,
      y
    );
    y += 6;
    if (itinerary.travelPersonality?.badge) {
      doc.text(`Travel Personality: ${itinerary.travelPersonality.badge}`, 14, y);
      y += 7;
    }

    if (budgetSummary?.categories) {
      doc.setFontSize(11);
      doc.text('Budget Allocation Summary:', 14, y);
      y += 5;
      doc.setFontSize(9);
      Object.entries(budgetSummary.categories).forEach(([cat, amt]) => {
        doc.text(`• ${cat}: ${formatMoney(amt, budgetSummary.currency || form.currency)}`, 16, y);
        y += 4.5;
      });
      y += 4;
    }

    (itinerary.days || []).forEach((day) => {
      if (y > 260) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(13);
      doc.text(`${day.title || `Day ${day.dayNumber}`} ${day.theme ? `- ${day.theme}` : ''}`, 14, y);
      y += 6;
      doc.setFontSize(9);
      (day.activities || []).forEach((act) => {
        if (y > 268) {
          doc.addPage();
          y = 16;
        }
        doc.text(
          `${act.time || act.slot}: ${act.name} (${act.duration}) - ${formatMoney(
            act.estimatedGroupCost,
            form.currency
          )}`,
          16,
          y
        );
        y += 4.5;
        const lines = doc.splitTextToSize(act.description || '', 175);
        doc.text(lines, 18, y);
        y += lines.length * 4.2 + 3;
      });
      if (day.planB?.title) {
        doc.text(`Rainy-Day Plan B: ${day.planB.title} - ${day.planB.description || ''}`, 16, y);
        y += 6;
      }
      y += 4;
    });

    doc.save(`TravelGenie-${form.destination.replace(/\s+/g, '-')}.pdf`);
    showToast('Branded PDF (Itinerary + Budget) downloaded!');
  };

  const handleDownloadPoster = () => {
    if (!itinerary) return;
    downloadTripPosterPng({
      destination: form.destination,
      originCity: form.originCity,
      startDate: form.startDate,
      endDate: form.endDate,
      totalBudget: form.totalBudget,
      currency: form.currency,
      travelers: form.travelers,
      personality: itinerary.travelPersonality,
      days: itinerary.days || [],
    });
    showToast('Shareable PNG trip poster downloaded!');
  };

  const handleShareLink = async () => {
    if (!shareId) {
      showToast('Save the trip first to generate a shareable link.', 'info');
      return;
    }
    const url = `${window.location.origin}/share/${shareId}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Shareable itinerary link copied to clipboard!');
    } catch {
      showToast(`Share URL: ${url}`, 'info');
    }
  };

  const sendFeedback = async (rating) => {
    try {
      await api.submitFeedback({
        tripId: currentTripId || undefined,
        destination: form.destination,
        rating,
        comment: `${form.travelStyle} ${form.vibe} trip (${form.travelers.adults}A/${form.travelers.children}C/${form.travelers.seniors}S)`,
      });
      setFeedbackSent(rating);
      showToast('Thanks! Future AI itineraries will learn from your preference.');
    } catch {
      showToast('Could not submit feedback.', 'error');
    }
  };

  const daysCount = computeDaysBetween(form.startDate, form.endDate);

  return (
    <PlaneTransition className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white tracking-tight">
            AI Trip Wizard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            6-step smart wizard with live day-by-day streaming, weather Plan B, and per-age cost splits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCurrentTripId(null);
            setActiveTripId(null);
            setItinerary(null);
            setShareId(null);
            setStep(1);
            setSearchParams({});
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Start Fresh Wizard
        </button>
      </div>

      {/* 6-Step Animated AI Trip Wizard */}
      <form
        onSubmit={handleGenerate}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-6 shadow-xs"
      >
        {/* Step Navigation Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 border-b border-slate-100 dark:border-slate-800">
          {WIZARD_STEPS.map((s) => {
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  playClickChime();
                  setStep(s.id);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : completed
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-lg flex items-center justify-center text-[11px] font-bold ${
                    active ? 'bg-white/20 text-white' : completed ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  {completed ? <Check className="w-3 h-3" /> : s.id}
                </span>
                <span>{s.title}</span>
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Where are you flying from and heading to?</h2>
                <p className="text-xs text-slate-500">Pick one of 17+ curated destinations or type any city globally.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Origin City
                  </label>
                  <input
                    type="text"
                    required
                    value={form.originCity}
                    onChange={(e) => setForm({ ...form, originCity: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Destination City
                  </label>
                  <input
                    type="text"
                    list="tg-destinations-list"
                    required
                    value={form.destination}
                    onChange={(e) => setForm({ ...form, destination: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  />
                  <datalist id="tg-destinations-list">
                    {POPULAR_DESTINATIONS.map((d) => (
                      <option key={d.name} value={d.name} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {POPULAR_DESTINATIONS.slice(0, 10).map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => setForm({ ...form, destination: d.name })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      form.destination.toLowerCase() === d.name.toLowerCase()
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-800 hover:border-sky-300'
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Choose your travel dates &amp; transport</h2>
                <p className="text-xs text-slate-500">We map real 7-day Open-Meteo weather forecasts directly onto your dates.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Transport Preference
                  </label>
                  <select
                    value={form.transportPreference}
                    onChange={(e) => setForm({ ...form, transportPreference: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  >
                    <option value="flight">Flight</option>
                    <option value="train">Train</option>
                    <option value="bus">Bus</option>
                    <option value="car">Car / Road Trip</option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Who is traveling together?</h2>
                <p className="text-xs text-slate-500">Child ages &amp; senior counts personalize ticket splits, nap windows, and walking effort.</p>
              </div>
              <TravelerFormFields
                travelers={form.travelers}
                onChange={(travelers) => setForm({ ...form, travelers })}
              />
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Set your total group budget &amp; comfort tier</h2>
                <p className="text-xs text-slate-500">TravelGenie splits activity budgets automatically across adults, children, and seniors.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Total Group Budget
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2.5 text-sm font-medium"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={500}
                      required
                      value={form.totalBudget}
                      onChange={(e) => setForm({ ...form, totalBudget: e.target.value })}
                      className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Stay &amp; Travel Style
                  </label>
                  <select
                    value={form.travelStyle}
                    onChange={(e) => setForm({ ...form, travelStyle: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  >
                    <option value="Budget">Budget</option>
                    <option value="Comfort">Comfort</option>
                    <option value="Luxury">Luxury</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Dietary Preference
                  </label>
                  <select
                    value={form.foodPreference}
                    onChange={(e) => setForm({ ...form, foodPreference: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="non-veg">Non-Vegetarian</option>
                    <option value="vegan">Vegan</option>
                    <option value="Jain">Jain</option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}

          {step === 5 && (
            <motion.div
              key="step5"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Choose your trip vibe &amp; interests</h2>
                <p className="text-xs text-slate-500">Select a primary travel vibe and optional interest tags.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {VIBE_OPTIONS.map((v) => {
                  const Icon = v.icon;
                  const active = form.vibe === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setForm({ ...form, vibe: v.id })}
                      className={`text-left rounded-2xl border p-3.5 transition-all ${
                        active
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 ring-2 ring-sky-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display font-bold text-sm">
                        <Icon className={`w-4 h-4 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                        <span>{v.label}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{v.desc}</p>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                  Interests
                </div>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = form.interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleArrayValue('interests', item)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize transition-colors ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {step === 6 && (
            <motion.div
              key="step6"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div>
                <h2 className="font-display font-bold text-lg">Accessibility &amp; Special Needs</h2>
                <p className="text-xs text-slate-500">Ensures step-free venues, low walking distances, and comfortable breaks.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SPECIAL_NEEDS_OPTIONS.map((item) => {
                  const active = form.specialNeeds.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleArrayValue('specialNeeds', item)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${
                        active
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-6 gap-y-2">
                <span><strong>Route:</strong> {form.originCity} → {form.destination}</span>
                <span><strong>Duration:</strong> {daysCount} days</span>
                <span><strong>Budget:</strong> {formatMoney(form.totalBudget, form.currency)}</span>
                <span><strong>Vibe:</strong> <span className="capitalize">{form.vibe}</span></span>
                <span><strong>Party:</strong> {form.travelers.adults}A · {form.travelers.children}C · {form.travelers.seniors}S</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Wizard Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </button>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Step {step} of 6 · {daysCount} days · {form.originCity} → {form.destination}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {step < 6 && (
              <button
                type="button"
                onClick={() => {
                  playClickChime();
                  setStep((s) => Math.min(6, s + 1));
                }}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-sky-600 text-sky-600 dark:text-sky-400 text-xs font-semibold hover:bg-sky-50 dark:hover:bg-sky-950/30"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 shadow-md"
            >
              <Plane className="w-4 h-4" />
              {itinerary ? 'Stream New Itinerary' : 'Generate Live Itinerary'}
            </button>
          </div>
        </div>
      </form>

      {/* Live Plane Flight Streaming Progress + Partial Days */}
      {generating && (
        <div className="rounded-3xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Streaming {form.destination} Expedition
              </h3>
              <p className="text-xs text-sky-600 dark:text-sky-400">{streamMessage}</p>
            </div>
            <span className="font-mono font-bold text-sm text-sky-600 tabular-nums">{streamProgress}%</span>
          </div>

          {/* Animated Plane Flight Route Track */}
          <div className="relative h-10 flex items-center px-3">
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-sky-500 via-teal-400 to-amber-400"
                animate={{ width: `${streamProgress}%` }}
                transition={{ duration: 0.35 }}
              />
            </div>
            <motion.div
              animate={{ left: `calc(${Math.min(96, Math.max(2, streamProgress))}% - 16px)` }}
              transition={{ duration: 0.35 }}
              className="absolute w-8 h-8 rounded-full bg-sky-600 text-white flex items-center justify-center shadow-lg"
            >
              <Plane className="w-4 h-4 rotate-45" />
            </motion.div>
          </div>

          {streamDays.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {streamDays.map((d) => (
                <motion.div
                  key={d.dayNumber}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs space-y-1"
                >
                  <div className="font-bold text-sky-600 dark:text-sky-400">{d.title}</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{d.theme}</div>
                  <div className="text-slate-500">{(d.activities || []).length} stops scheduled</div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Generated Itinerary Display */}
      {!generating && itinerary && (
        <div className="space-y-6">
          {itinerary.aiNotice && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
              {itinerary.aiNotice}
            </div>
          )}

          {/* Travel Personality Result Card */}
          {itinerary.travelPersonality && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-gradient-to-r from-amber-50 via-white to-sky-50 dark:from-amber-950/30 dark:via-slate-900 dark:to-sky-950/30 p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Your Group Travel Personality
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {itinerary.travelPersonality.badge}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {itinerary.travelPersonality.summary}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold capitalize">
                Vibe: {form.vibe}
              </span>
            </motion.div>
          )}

          {/* Action + One-Tap AI Refinement Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {form.destination} Itinerary
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Best time: {itinerary.bestTimeToVisit} · Drag or use arrows to reorder activities
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveTrip}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Trip'}
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ImageDown className="w-3.5 h-3.5 text-amber-500" />
                  Share Poster PNG
                </button>
                <button
                  type="button"
                  onClick={handleShareLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share Link
                </button>
                <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-2">
                  <button
                    type="button"
                    onClick={() => sendFeedback('up')}
                    aria-label="Like itinerary"
                    className={`p-2 rounded-lg ${
                      feedbackSent === 'up'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => sendFeedback('down')}
                    aria-label="Dislike itinerary"
                    className={`p-2 rounded-lg ${
                      feedbackSent === 'down'
                        ? 'bg-rose-100 text-rose-700'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* One-Tap AI Refinement Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                One-Tap AI Refine:
              </span>
              {[
                { action: 'cheaper', label: 'Make it Cheaper', icon: Wallet },
                { action: 'relaxed', label: 'Make More Relaxed', icon: Coffee },
                { action: 'more_food', label: 'Add More Food Spots', icon: Utensils },
              ].map((btn) => {
                const Icon = btn.icon;
                const busy = refiningAction === `${btn.action}-1`;
                return (
                  <button
                    key={btn.action}
                    type="button"
                    disabled={Boolean(refiningAction)}
                    onClick={() => handleRefine(btn.action, 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
                  >
                    <Icon className={`w-3.5 h-3.5 text-sky-600 ${busy ? 'animate-spin' : ''}`} />
                    {busy ? 'Refining...' : btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day-by-Day Timeline with Scroll-Following Plane */}
          <ItineraryTimeline
            days={itinerary.days || []}
            destination={form.destination}
            currency={form.currency}
            replacingKey={replacingKey}
            refiningAction={refiningAction}
            onRefineDay={handleRefine}
            setDragInfo={setDragInfo}
            handleDropActivity={handleDropActivity}
            moveActivity={moveActivity}
            setEditingActivity={setEditingActivity}
            handleReplaceActivity={handleReplaceActivity}
          />

          {/* Local Tips, Packing List, Food Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-display font-semibold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                Local Tips
              </h3>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-4">
                {(itinerary.localTips || []).map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-display font-semibold text-base flex items-center gap-2">
                <Luggage className="w-4 h-4 text-orange-500" />
                Packing Checklist
              </h3>
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-4">
                {(itinerary.packingList || []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-display font-semibold text-base flex items-center gap-2">
                <Utensils className="w-4 h-4 text-teal-600" />
                Food Recommendations
              </h3>
              <div className="space-y-3">
                {(itinerary.foodRecommendations || []).map((f, i) => (
                  <div key={i} className="text-sm border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0">
                    <div className="font-medium text-slate-900 dark:text-white">{f.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {f.dietaryNote} · Est. {formatMoney(f.estimatedGroupCost, form.currency)}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{f.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Activity Modal */}
      {editingActivity && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Edit Activity</h3>
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium mb-1">Activity Name</label>
                <input
                  type="text"
                  value={editingActivity.data.name || ''}
                  onChange={(e) =>
                    setEditingActivity({
                      ...editingActivity,
                      data: { ...editingActivity.data, name: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Time</label>
                  <input
                    type="text"
                    value={editingActivity.data.time || ''}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        data: { ...editingActivity.data, time: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Est. Group Cost</label>
                  <input
                    type="number"
                    value={editingActivity.data.estimatedGroupCost ?? 0}
                    onChange={(e) =>
                      setEditingActivity({
                        ...editingActivity,
                        data: { ...editingActivity.data, estimatedGroupCost: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingActivity.data.description || ''}
                  onChange={(e) =>
                    setEditingActivity({
                      ...editingActivity,
                      data: { ...editingActivity.data, description: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingActivity(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEditedActivity}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}

function ItineraryTimeline({
  days,
  destination,
  currency,
  replacingKey,
  refiningAction,
  onRefineDay,
  setDragInfo,
  handleDropActivity,
  moveActivity,
  setEditingActivity,
  handleReplaceActivity,
}) {
  const timelineRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ['start center', 'end center'],
  });
  const planeY = useTransform(scrollYProgress, [0, 1], ['0%', '92%']);

  return (
    <div ref={timelineRef} className="relative pl-8 sm:pl-10 space-y-8">
      <div
        className="absolute left-3 sm:left-4 top-2 bottom-2 w-px border-l-2 border-dashed border-sky-300 dark:border-sky-800"
        aria-hidden="true"
      />
      <motion.div
        style={{ top: planeY }}
        className="absolute left-[3px] sm:left-[7px] z-10 w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center shadow"
        aria-hidden="true"
      >
        <Plane className="w-3.5 h-3.5 rotate-[135deg]" />
      </motion.div>

      {days.map((day, dayIdx) => {
        const isRegenerating = refiningAction === `regenerate_day-${day.dayNumber}`;
        const isSwappingRain = refiningAction === `swap_rainy_day-${day.dayNumber}`;
        return (
          <motion.div
            key={day.dayNumber}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: dayIdx * 0.08, duration: 0.35 }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                  {day.title || `Day ${day.dayNumber}`}
                </h3>
                {day.theme && (
                  <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 mt-0.5">
                    Theme: {day.theme}
                  </p>
                )}
                {day.paceNote && (
                  <p className="text-xs text-teal-600 dark:text-teal-400 mt-0.5">{day.paceNote}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {day.weatherSummary && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
                    {day.rainAlert && <CloudRain className="w-3.5 h-3.5 text-amber-500" />}
                    {day.weatherSummary}
                  </span>
                )}
                <button
                  type="button"
                  disabled={Boolean(refiningAction)}
                  onClick={() => onRefineDay('regenerate_day', day.dayNumber)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isRegenerating ? 'animate-spin' : ''}`} />
                  {isRegenerating ? 'Regenerating...' : 'Regenerate Day'}
                </button>
              </div>
            </div>

            {/* Weather Rain Alert + One-Click Plan B Swap */}
            {(day.rainAlert || day.planB) && (
              <div
                className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                  day.rainAlert
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100'
                    : 'border-sky-200 dark:border-sky-900/50 bg-sky-50/60 dark:bg-sky-950/20 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-start gap-2.5 max-w-2xl">
                  <Umbrella className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">
                      {day.rainAlert ? 'Rain Alert — Plan B Ready: ' : 'Rainy-Day Plan B: '}
                    </span>
                    <span>{day.planB?.title || 'Indoor Museum & Heritage Food Hall'}</span>
                    {day.planB?.description && (
                      <p className="text-[11px] opacity-80 mt-0.5">{day.planB.description}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(refiningAction)}
                  onClick={() => onRefineDay('swap_rainy_day', day.dayNumber)}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-semibold hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {isSwappingRain ? 'Swapping...' : 'Swap to Rain Plan B'}
                </button>
              </div>
            )}

            {/* Per-Day Route Map */}
            <ErrorBoundary title="Route map unavailable">
              <DayRouteMap activities={day.activities || []} destination={destination} />
            </ErrorBoundary>

            <div className="space-y-3">
              {(day.activities || []).map((act, actIdx) => {
                const isReplacing = replacingKey === `${dayIdx}-${actIdx}`;
                return (
                  <div
                    key={`${dayIdx}-${actIdx}-${act.name}`}
                    draggable
                    onDragStart={() => setDragInfo({ dayIdx, actIdx })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropActivity(dayIdx, actIdx)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className="mt-1 text-slate-400 cursor-grab shrink-0"
                        title="Drag to reorder"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="w-5 h-5 rounded-full bg-sky-600 text-white text-[11px] font-bold inline-flex items-center justify-center">
                            {actIdx + 1}
                          </span>
                          <span className="capitalize font-semibold text-sky-700 dark:text-sky-400">
                            {act.slot}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {act.time} ({act.duration})
                          </span>
                          {act.walkingEffort && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium">
                                <Footprints className="w-3 h-3" /> {act.walkingEffort} effort
                              </span>
                            </>
                          )}
                          {act.distanceFromPrevious && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Navigation className="w-3 h-3" /> {act.distanceFromPrevious} ({act.travelTimeFromPrevious})
                              </span>
                            </>
                          )}
                        </div>

                        <h4 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                          {act.name}
                        </h4>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {act.description}
                        </p>

                        {act.whyThisPlace && (
                          <p className="text-xs text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30 rounded-lg px-2.5 py-1.5">
                            <strong>Why this place:</strong> {act.whyThisPlace}
                          </p>
                        )}

                        {act.weatherWarning && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                            Weather note: {act.weatherWarning}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            Est. {formatMoney(act.estimatedGroupCost, currency)} group
                          </span>
                          {act.costBreakdown && (
                            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                              (Adult {formatMoney(act.costBreakdown.adultCost, currency)} · Child{' '}
                              {formatMoney(act.costBreakdown.childCost, currency)} · Senior{' '}
                              {formatMoney(act.costBreakdown.seniorCost, currency)})
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{act.category}</span>
                          {act.kidFriendly && (
                            <span className="text-emerald-600 dark:text-emerald-400">· Kid-friendly</span>
                          )}
                          {act.seniorFriendly && (
                            <span className="text-teal-600 dark:text-teal-400">· Senior-friendly</span>
                          )}
                          {act.wheelchairAccessible && (
                            <span className="text-sky-600 dark:text-sky-400">· Accessible</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveActivity(dayIdx, actIdx, actIdx - 1)}
                          disabled={actIdx === 0}
                          aria-label="Move activity up"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveActivity(dayIdx, actIdx, actIdx + 1)}
                          disabled={actIdx === day.activities.length - 1}
                          aria-label="Move activity down"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingActivity({ dayIdx, actIdx, data: { ...act } })}
                          aria-label="Edit activity"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleReplaceActivity(dayIdx, actIdx)}
                        disabled={isReplacing}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3 h-3 ${isReplacing ? 'animate-spin' : ''}`} />
                        {isReplacing ? 'Replacing...' : 'Replace'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
