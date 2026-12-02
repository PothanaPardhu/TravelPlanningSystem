import { Minus, Plus, Users } from 'lucide-react';
import { computeRoomFitClient } from '../utils/format.js';

function CounterField({ label, hint, value, min = 0, max = 20, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-3.5 py-2.5">
      <div>
        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400">{hint}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function TravelerFormFields({ travelers, onChange }) {
  const adults = Number(travelers?.adults ?? 2);
  const children = Number(travelers?.children ?? 0);
  const seniors = Number(travelers?.seniors ?? 0);
  const childAges = Array.isArray(travelers?.childAges) ? travelers.childAges : [];

  const handleChildrenChange = (nextCount) => {
    const nextAges = Array.from({ length: nextCount }, (_, i) =>
      childAges[i] !== undefined ? childAges[i] : 6
    );
    onChange({ ...travelers, children: nextCount, childAges: nextAges });
  };

  const handleChildAgeChange = (idx, age) => {
    const nextAges = [...childAges];
    nextAges[idx] = Number(age);
    onChange({ ...travelers, childAges: nextAges });
  };

  const roomFit = computeRoomFitClient({ adults, children, seniors });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          Traveler Composition
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {roomFit.totalGuests} total · {roomFit.summary}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <CounterField
          label="Adults"
          hint="Age 13–59"
          value={adults}
          min={0}
          onChange={(v) => onChange({ ...travelers, adults: v })}
        />
        <CounterField
          label="Children"
          hint="Age 0–12"
          value={children}
          min={0}
          onChange={handleChildrenChange}
        />
        <CounterField
          label="Senior Citizens"
          hint="Age 60+"
          value={seniors}
          min={0}
          onChange={(v) => onChange({ ...travelers, seniors: v })}
        />
      </div>

      {children > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-sky-50/50 dark:bg-sky-950/20 p-3">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Age of each child (0–2 infants free on most transit/entry · 3–12 half fare)
          </div>
          <div className="flex flex-wrap gap-2.5">
            {Array.from({ length: children }, (_, idx) => (
              <label key={idx} className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-600 dark:text-slate-400">Child {idx + 1}:</span>
                <select
                  value={childAges[idx] ?? 6}
                  onChange={(e) => handleChildAgeChange(idx, e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  {Array.from({ length: 13 }, (_, age) => (
                    <option key={age} value={age}>
                      {age <= 2 ? `${age} yr (Infant)` : `${age} yrs`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
