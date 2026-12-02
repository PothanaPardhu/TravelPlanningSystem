import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Wallet,
  Plus,
  Trash2,
  Pencil,
  AlertTriangle,
  Sparkles,
  Save,
  Loader2,
  SlidersHorizontal,
  ArrowRightLeft,
  Receipt,
  Users,
  X,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES, formatMoney, computeDaysBetween } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';

const CATEGORY_LABELS = {
  accommodation: 'Accommodation',
  transport: 'Intercity Transport',
  food: 'Food & Dining',
  sightseeing: 'Sightseeing & Entry',
  localTransport: 'Local Transit',
  shopping: 'Shopping',
  emergencyBuffer: 'Emergency Buffer',
  others: 'Others',
};

const PIE_COLORS = ['#0284c7', '#0d9488', '#f97316', '#6366f1', '#ec4899', '#eab308', '#ef4444', '#64748b'];

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        resolve(compressed);
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function buildDefaultMembers(trip) {
  const adults = Math.max(1, Number(trip?.travelers?.adults || 2));
  const members = [];
  for (let i = 1; i <= Math.min(adults, 6); i += 1) {
    members.push(`Traveler ${i}`);
  }
  return members;
}

export default function BudgetPlannerPage() {
  const { trips, activeTripId, setActiveTripId } = useAuth();
  const { showToast } = useToast();
  const planeNavigate = usePlaneNavigate();

  const [budget, setBudget] = useState(null);
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingCats, setSavingCats] = useState(false);
  const [aiTips, setAiTips] = useState([]);
  const [loadingAi, setLoadingAi] = useState(false);

  // Live Budget Simulator state
  const [simStay, setSimStay] = useState(2); // 1 Budget, 2 Mid, 3 Luxury
  const [simFood, setSimFood] = useState(2); // 1 Street, 2 Casual, 3 Fine
  const [simTransport, setSimTransport] = useState(2); // 1 Transit, 2 Cab, 3 Private
  const [simActivity, setSimActivity] = useState(2); // 1 Light, 2 Balanced, 3 Packed

  // Frankfurter Currency Converter state
  const [fxAmount, setFxAmount] = useState(10000);
  const [fxFrom, setFxFrom] = useState('INR');
  const [fxTo, setFxTo] = useState('USD');
  const [fxResult, setFxResult] = useState(null);
  const [fxLoading, setFxLoading] = useState(false);

  // Group Splitting Members
  const [membersInput, setMembersInput] = useState('Traveler 1, Traveler 2');
  const [receiptPreview, setReceiptPreview] = useState(null);

  const members = useMemo(
    () =>
      membersInput
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
    [membersInput]
  );

  const [expenseForm, setExpenseForm] = useState({
    id: null,
    title: '',
    category: 'food',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
    paidBy: 'Traveler 1',
    splitBetween: ['Traveler 1', 'Traveler 2'],
    receiptImage: '',
  });

  const selectedTripId = activeTripId || trips[0]?.id || null;

  useEffect(() => {
    if (!selectedTripId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .getBudget(selectedTripId)
      .then((res) => {
        setBudget(res.budget);
        setTrip(res.trip);
        setFxFrom(res.budget?.currency || res.trip?.currency || 'INR');
        const defaultM = buildDefaultMembers(res.trip);
        setMembersInput(defaultM.join(', '));
        setExpenseForm((prev) => ({
          ...prev,
          paidBy: defaultM[0] || 'Traveler 1',
          splitBetween: defaultM,
        }));
      })
      .catch((err) => showToast(err.message || 'Could not load budget', 'error'))
      .finally(() => setLoading(false));
  }, [selectedTripId, showToast]);

  const actualByCategory = useMemo(() => {
    const map = {};
    Object.keys(CATEGORY_LABELS).forEach((k) => {
      map[k] = 0;
    });
    (budget?.expenses || []).forEach((e) => {
      map[e.category] = (map[e.category] || 0) + Number(e.amount || 0);
    });
    return map;
  }, [budget]);

  const totalPlanned = useMemo(() => {
    if (!budget?.categories) return 0;
    return Object.values(budget.categories).reduce((s, v) => s + Number(v || 0), 0);
  }, [budget]);

  const totalSpent = useMemo(() => {
    return (budget?.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
  }, [budget]);

  const currency = budget?.currency || trip?.currency || 'INR';
  const totalBudget = Number(budget?.totalBudget || trip?.totalBudget || 0);
  const remaining = totalBudget - totalSpent;
  const overBudget = remaining < 0 || totalPlanned > totalBudget;

  // Budget Health Meter (Green <= 80%, Yellow 80-100%, Red > 100%)
  const healthRatio = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
  const healthTone =
    healthRatio > 100
      ? { label: 'Over Budget', bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400', badge: 'bg-rose-50 dark:bg-rose-950/40' }
      : healthRatio >= 80
      ? { label: 'Watch Spending', bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', badge: 'bg-amber-50 dark:bg-amber-950/40' }
      : { label: 'Healthy Pace', bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-50 dark:bg-emerald-950/40' };

  // Simulated Budget Computation
  const simulatedBudget = useMemo(() => {
    const baseCats = budget?.categories || {};
    const stayMult = simStay === 1 ? 0.68 : simStay === 3 ? 1.65 : 1;
    const foodMult = simFood === 1 ? 0.65 : simFood === 3 ? 1.6 : 1;
    const transMult = simTransport === 1 ? 0.6 : simTransport === 3 ? 1.45 : 1;
    const actMult = simActivity === 1 ? 0.7 : simActivity === 3 ? 1.45 : 1;

    const cats = {
      accommodation: Math.round(Number(baseCats.accommodation || 12000) * stayMult),
      transport: Math.round(Number(baseCats.transport || 9000) * transMult),
      food: Math.round(Number(baseCats.food || 6500) * foodMult),
      sightseeing: Math.round(Number(baseCats.sightseeing || 4500) * actMult),
      localTransport: Math.round(Number(baseCats.localTransport || 2500) * transMult),
      shopping: Math.round(Number(baseCats.shopping || 2500) * actMult),
      emergencyBuffer: Math.round(Number(baseCats.emergencyBuffer || 3000)),
      others: Math.round(Number(baseCats.others || 1500)),
    };
    const sum = Object.values(cats).reduce((a, b) => a + b, 0);
    return { categories: cats, total: sum };
  }, [budget?.categories, simStay, simFood, simTransport, simActivity]);

  // Daily Spending Forecast
  const dailyForecastData = useMemo(() => {
    const daysCount = Math.max(1, computeDaysBetween(trip?.startDate, trip?.endDate) || 3);
    const plannedPerDay = Math.round(totalBudget / daysCount);
    const startMs = trip?.startDate ? new Date(trip.startDate).getTime() : Date.now();
    const list = [];
    for (let i = 0; i < Math.min(daysCount, 14); i += 1) {
      const dayIso = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
      const dayActual = (budget?.expenses || [])
        .filter((e) => e.date === dayIso)
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      const multiplier = i === 0 ? 1.25 : i === daysCount - 1 ? 0.85 : 0.96;
      list.push({
        day: `Day ${i + 1}`,
        forecast: Math.round(plannedPerDay * multiplier),
        actual: dayActual,
      });
    }
    return list;
  }, [trip, totalBudget, budget?.expenses]);

  // Group Expense Splitter Settle-Up Summary
  const splitSummary = useMemo(() => {
    const balances = {};
    members.forEach((m) => {
      balances[m] = 0;
    });
    (budget?.expenses || []).forEach((exp) => {
      const amt = Number(exp.amount || 0);
      const payer = exp.paidBy || members[0] || 'Traveler 1';
      const splitList =
        Array.isArray(exp.splitBetween) && exp.splitBetween.length > 0 ? exp.splitBetween : members;
      if (!splitList.length || amt <= 0) return;
      balances[payer] = (balances[payer] || 0) + amt;
      const share = amt / splitList.length;
      splitList.forEach((m) => {
        balances[m] = (balances[m] || 0) - share;
      });
    });

    const debtors = [];
    const creditors = [];
    Object.entries(balances).forEach(([person, bal]) => {
      if (bal < -0.5) debtors.push({ person, amt: -bal });
      else if (bal > 0.5) creditors.push({ person, amt: bal });
    });

    const settlements = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const give = Math.min(debtors[i].amt, creditors[j].amt);
      if (give >= 1) {
        settlements.push({
          from: debtors[i].person,
          to: creditors[j].person,
          amount: Math.round(give),
        });
      }
      debtors[i].amt -= give;
      creditors[j].amt -= give;
      if (debtors[i].amt < 0.5) i += 1;
      if (creditors[j].amt < 0.5) j += 1;
    }

    return { balances, settlements };
  }, [budget?.expenses, members]);

  const chartData = Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
    key,
    name: label,
    planned: Number(budget?.categories?.[key] || 0),
    actual: Number(actualByCategory[key] || 0),
  }));

  const handleApplySimulated = async () => {
    if (!selectedTripId || !budget) return;
    setSavingCats(true);
    try {
      const res = await api.updateBudget(selectedTripId, {
        totalBudget: simulatedBudget.total,
        categories: simulatedBudget.categories,
      });
      setBudget(res.budget);
      showToast('Simulated budget applied and saved!');
    } catch (err) {
      showToast(err.message || 'Could not apply simulated budget', 'error');
    } finally {
      setSavingCats(false);
    }
  };

  const handleSaveCategories = async () => {
    if (!selectedTripId || !budget) return;
    setSavingCats(true);
    try {
      const res = await api.updateBudget(selectedTripId, {
        totalBudget: Number(budget.totalBudget),
        categories: budget.categories,
      });
      setBudget(res.budget);
      showToast('Budget allocation saved!');
    } catch (err) {
      showToast(err.message || 'Failed to save budget', 'error');
    } finally {
      setSavingCats(false);
    }
  };

  const handleCurrencyConvert = async (e) => {
    if (e) e.preventDefault();
    setFxLoading(true);
    try {
      const res = await api.convertCurrency(fxFrom, fxTo, Number(fxAmount || 0));
      setFxResult(res);
    } catch (err) {
      showToast(err.message || 'Currency conversion unavailable', 'error');
    } finally {
      setFxLoading(false);
    }
  };

  const handleReceiptUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 420000) {
        showToast('Image is too large even after compression; pick a smaller photo.', 'error');
        return;
      }
      setExpenseForm((prev) => ({ ...prev, receiptImage: dataUrl }));
      showToast('Receipt photo attached!');
    } catch {
      showToast('Could not process receipt image.', 'error');
    }
  };

  const handleExpenseSubmit = async (e) => {
    e.preventDefault();
    if (!selectedTripId) return;
    const amt = Number(expenseForm.amount);
    if (!expenseForm.title.trim() || Number.isNaN(amt) || amt <= 0) {
      showToast('Enter a valid expense title and positive amount.', 'error');
      return;
    }
    const payload = {
      title: expenseForm.title.trim(),
      category: expenseForm.category,
      amount: amt,
      date: expenseForm.date,
      note: expenseForm.note,
      paidBy: expenseForm.paidBy || members[0] || 'Traveler 1',
      splitBetween:
        expenseForm.splitBetween?.length > 0 ? expenseForm.splitBetween : members,
      receiptImage: expenseForm.receiptImage || '',
    };
    try {
      if (expenseForm.id) {
        const res = await api.updateExpense(selectedTripId, expenseForm.id, payload);
        setBudget(res.budget);
        showToast('Expense updated');
      } else {
        const res = await api.addExpense(selectedTripId, payload);
        setBudget(res.budget);
        showToast('Expense added');
      }
      setExpenseForm({
        id: null,
        title: '',
        category: 'food',
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        note: '',
        paidBy: members[0] || 'Traveler 1',
        splitBetween: members,
        receiptImage: '',
      });
    } catch (err) {
      showToast(err.message || 'Could not save expense', 'error');
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    try {
      const res = await api.deleteExpense(selectedTripId, expenseId);
      setBudget(res.budget);
      showToast('Expense removed', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete expense', 'error');
    }
  };

  const handleOptimize = async () => {
    if (!selectedTripId) return;
    setLoadingAi(true);
    try {
      const res = await api.optimizeBudget(selectedTripId);
      setAiTips(res.suggestions || []);
      showToast('Cost-saving recommendations ready!');
    } catch (err) {
      showToast(err.message || 'Optimization unavailable', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  if (!trips.length && !loading) {
    return (
      <PlaneTransition className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
        <Wallet className="w-9 h-9 text-orange-500 mx-auto" />
        <h1 className="font-display font-bold text-xl">No Trips Found for Budgeting</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Create and save a trip in the Trip Planner first so TravelGenie can calculate age-weighted category budgets automatically.
        </p>
        <button
          type="button"
          onClick={(e) => planeNavigate('/planner', e, '/planner')}
          className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold"
        >
          Go to Trip Planner
        </button>
      </PlaneTransition>
    );
  }

  return (
    <PlaneTransition className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Smart Group Budget
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live budget simulator, health meter, Frankfurter currency FX, receipts, and group settle-up.
          </p>
        </div>

        <select
          value={selectedTripId || ''}
          onChange={(e) => setActiveTripId(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium"
        >
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.destination} ({t.startDate})
            </option>
          ))}
        </select>
      </div>

      {overBudget && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-center gap-3 text-sm text-rose-800 dark:text-rose-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
          <div>
            <strong>Over-budget warning:</strong>{' '}
            {remaining < 0
              ? `Actual spending exceeds total budget by ${formatMoney(Math.abs(remaining), currency)}.`
              : `Planned allocations (${formatMoney(totalPlanned, currency)}) exceed your target budget (${formatMoney(totalBudget, currency)}).`}
          </div>
        </div>
      )}

      {budget && (
        <>
          {/* Summary KPIs + Budget Health Meter */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs text-slate-500">Total Group Budget</div>
              <div className="font-display font-bold text-2xl mt-1 tabular-nums">
                {formatMoney(totalBudget, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {budget.groupBreakdown?.totalHeadcount || 1} travelers · {budget.roomFit?.summary}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs text-slate-500">Per-Person Average</div>
              <div className="font-display font-bold text-2xl mt-1 tabular-nums text-sky-600">
                {formatMoney(
                  Math.round(totalBudget / Math.max(1, budget.groupBreakdown?.totalHeadcount || 1)),
                  currency
                )}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Infants 0–2 free · Kids 3–12 half-fare
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs text-slate-500">Actual Spent</div>
              <div className="font-display font-bold text-2xl mt-1 tabular-nums text-orange-500">
                {formatMoney(totalSpent, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {(budget.expenses || []).length} logged entries
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Budget Health</span>
                <span className={`px-2 py-0.5 rounded-md font-semibold ${healthTone.badge} ${healthTone.text}`}>
                  {healthTone.label} ({healthRatio}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${healthTone.bar}`}
                  style={{ width: `${Math.min(100, Math.max(4, healthRatio))}%` }}
                />
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Remaining: <strong className={remaining < 0 ? 'text-rose-600' : 'text-emerald-600'}>{formatMoney(remaining, currency)}</strong>
              </div>
            </div>
          </div>

          {/* Live Budget Simulator + Currency Converter */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-semibold text-base flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-sky-600" />
                    Live Budget Simulator
                  </h2>
                  <p className="text-xs text-slate-500">
                    Slide your stay, food, transit, and activity styles to preview impact instantly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApplySimulated}
                  disabled={savingCats}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                >
                  Apply Simulated ({formatMoney(simulatedBudget.total, currency)})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="flex justify-between font-medium mb-1">
                    <span>Stay Quality</span>
                    <span className="text-sky-600">{simStay === 1 ? 'Budget Hostel' : simStay === 3 ? 'Luxury Resort' : 'Comfort Hotel'}</span>
                  </div>
                  <input type="range" min={1} max={3} step={1} value={simStay} onChange={(e) => setSimStay(Number(e.target.value))} className="w-full accent-sky-600" />
                </div>
                <div>
                  <div className="flex justify-between font-medium mb-1">
                    <span>Food Style</span>
                    <span className="text-teal-600">{simFood === 1 ? 'Street Food' : simFood === 3 ? 'Fine Dining' : 'Casual Local'}</span>
                  </div>
                  <input type="range" min={1} max={3} step={1} value={simFood} onChange={(e) => setSimFood(Number(e.target.value))} className="w-full accent-teal-600" />
                </div>
                <div>
                  <div className="flex justify-between font-medium mb-1">
                    <span>Transport Mode</span>
                    <span className="text-amber-600">{simTransport === 1 ? 'Public Transit' : simTransport === 3 ? 'Private Chauffeur' : 'Cabs & Train'}</span>
                  </div>
                  <input type="range" min={1} max={3} step={1} value={simTransport} onChange={(e) => setSimTransport(Number(e.target.value))} className="w-full accent-amber-500" />
                </div>
                <div>
                  <div className="flex justify-between font-medium mb-1">
                    <span>Activities &amp; Shopping</span>
                    <span className="text-indigo-600">{simActivity === 1 ? 'Light & Free' : simActivity === 3 ? 'Packed Experiences' : 'Balanced'}</span>
                  </div>
                  <input type="range" min={1} max={3} step={1} value={simActivity} onChange={(e) => setSimActivity(Number(e.target.value))} className="w-full accent-indigo-600" />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Simulated Total: <strong className="font-mono text-sm">{formatMoney(simulatedBudget.total, currency)}</strong>
                </span>
                <span className="text-slate-500 tabular-nums">
                  Per Traveler: {formatMoney(Math.round(simulatedBudget.total / Math.max(1, budget.groupBreakdown?.totalHeadcount || 1)), currency)}
                </span>
              </div>
            </div>

            {/* Frankfurter Live Currency Converter */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-teal-600" />
                  Live Currency Converter
                </h2>
                <p className="text-xs text-slate-500">Powered by Frankfurter ECB live exchange rates (free, no key).</p>
              </div>
              <form onSubmit={handleCurrencyConvert} className="space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={fxAmount}
                    onChange={(e) => setFxAmount(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm"
                  />
                  <select
                    value={fxFrom}
                    onChange={(e) => setFxFrom(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={fxTo}
                    onChange={(e) => setFxTo(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={fxLoading}
                  className="w-full py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
                >
                  {fxLoading ? 'Converting...' : 'Convert Live Rate'}
                </button>
              </form>
              {fxResult && (
                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900 p-3 text-xs space-y-1">
                  <div className="font-mono font-bold text-base text-teal-800 dark:text-teal-200 tabular-nums">
                    {formatMoney(fxResult.amount, fxResult.from)} = {formatMoney(fxResult.converted, fxResult.to)}
                  </div>
                  <div className="text-slate-500">
                    1 {fxResult.from} = {fxResult.rate} {fxResult.to} · {fxResult.date}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Charts: Donut + Planned vs Actual + Daily Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Planned Allocation Split</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="planned"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {chartData.map((entry, idx) => (
                        <Cell key={entry.key} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatMoney(val, currency)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Planned vs. Actual</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={55} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(val) => formatMoney(val, currency)} />
                    <Legend />
                    <Bar dataKey="planned" name="Planned" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="Actual" fill="#f97316" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display font-semibold text-base mb-4">Daily Spending Forecast</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyForecastData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(val) => formatMoney(val, currency)} />
                    <Area type="monotone" dataKey="forecast" name="Forecast" stroke="#0d9488" fill="#0d9488" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="actual" name="Logged" stroke="#f97316" fill="#f97316" fillOpacity={0.35} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Editable Category Allocations + AI Optimization */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display font-semibold text-base">
                  Category Allocations ({currency})
                </h2>
                <button
                  type="button"
                  onClick={handleSaveCategories}
                  disabled={savingCats}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingCats ? 'Saving...' : 'Save Budget'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <label
                    key={key}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        Actual: {formatMoney(actualByCategory[key] || 0, currency)}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={budget.categories?.[key] ?? 0}
                      onChange={(e) =>
                        setBudget({
                          ...budget,
                          categories: { ...budget.categories, [key]: Number(e.target.value) },
                        })
                      }
                      className="w-28 text-right rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-sm font-mono tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* AI Cost-Cutting Suggestions */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-semibold text-base">AI Savings Advisor</h2>
                <button
                  type="button"
                  onClick={handleOptimize}
                  disabled={loadingAi}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
                >
                  {loadingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Suggest Savings
                </button>
              </div>

              {aiTips.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Click "Suggest Savings" to analyze your group composition, room occupancy, and ticket discounts for personalized budget cuts.
                </p>
              ) : (
                <div className="space-y-3">
                  {aiTips.map((tip, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {tip.title}
                        </span>
                        <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          Save {formatMoney(tip.estimatedSavings, currency)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{tip.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Group Expense Splitting + Receipt Photo Tracker */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-600" />
                  Expenses, Receipts &amp; Group Split
                </h2>
                <p className="text-xs text-slate-500">
                  Attach receipt photos, track who paid, and see instant settle-up balances.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Split Members:</span>
                <input
                  type="text"
                  value={membersInput}
                  onChange={(e) => setMembersInput(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs w-56"
                  placeholder="Alex, Priya, Sam"
                />
              </div>
            </div>

            <form onSubmit={handleExpenseSubmit} className="space-y-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 p-4 border border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  placeholder="Expense description (e.g. Heritage Train Tickets)"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  className="sm:col-span-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Amount"
                  min={1}
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="date"
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-sm"
                />
                <select
                  value={expenseForm.paidBy}
                  onChange={(e) => setExpenseForm({ ...expenseForm, paidBy: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-medium"
                >
                  {members.map((m) => (
                    <option key={m} value={m}>
                      Paid by {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Split between:</span>
                  {members.map((m) => {
                    const checked = (expenseForm.splitBetween || []).includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          const cur = expenseForm.splitBetween || [];
                          setExpenseForm({
                            ...expenseForm,
                            splitBetween: checked ? cur.filter((x) => x !== m) : [...cur, m],
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-medium ${
                          checked
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer hover:bg-slate-50">
                    <Receipt className="w-3.5 h-3.5 text-teal-600" />
                    <span>{expenseForm.receiptImage ? 'Receipt Attached' : 'Upload Receipt'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="submit"
                    className="rounded-xl bg-sky-600 text-white text-xs font-semibold py-2 px-4 flex items-center justify-center gap-1 hover:bg-sky-700"
                  >
                    <Plus className="w-4 h-4" />
                    {expenseForm.id ? 'Save Expense' : 'Add Expense'}
                  </button>
                </div>
              </div>
            </form>

            {/* Settle-Up Summary */}
            {(budget.expenses || []).length > 0 && (
              <div className="rounded-2xl border border-teal-200 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Who Owes Whom (Settle-Up Summary)
                </div>
                {splitSummary.settlements.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300">All group expenses are settled evenly.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {splitSummary.settlements.map((s, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-xs font-medium"
                      >
                        <strong>{s.from}</strong> owes <strong>{s.to}</strong>{' '}
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                          {formatMoney(s.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(budget.expenses || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                No expenses logged yet. Add your bookings or daily spending above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Description</th>
                      <th className="py-2.5 pr-4">Category</th>
                      <th className="py-2.5 pr-4">Paid By</th>
                      <th className="py-2.5 pr-4">Receipt</th>
                      <th className="py-2.5 pr-4 text-right">Amount</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {budget.expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2.5 pr-4 text-xs text-slate-500 tabular-nums">{exp.date}</td>
                        <td className="py-2.5 pr-4 font-medium">{exp.title}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500">
                          {CATEGORY_LABELS[exp.category] || exp.category}
                        </td>
                        <td className="py-2.5 pr-4 text-xs">{exp.paidBy || members[0] || 'Traveler 1'}</td>
                        <td className="py-2.5 pr-4 text-xs">
                          {exp.receiptImage ? (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(exp)}
                              className="inline-flex items-center gap-1 text-sky-600 hover:underline font-medium"
                            >
                              <Receipt className="w-3.5 h-3.5" /> View
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono font-semibold tabular-nums">
                          {formatMoney(exp.amount, currency)}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpenseForm({
                                  ...exp,
                                  paidBy: exp.paidBy || members[0] || 'Traveler 1',
                                  splitBetween: exp.splitBetween?.length ? exp.splitBetween : members,
                                  receiptImage: exp.receiptImage || '',
                                })
                              }
                              aria-label="Edit expense"
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp.id)}
                              aria-label="Delete expense"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Receipt Photo Lightbox Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Receipt: {receiptPreview.title}</h3>
              <button type="button" onClick={() => setReceiptPreview(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={receiptPreview.receiptImage}
              alt={receiptPreview.title}
              className="w-full max-h-[65vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}
