import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Plane,
  Wallet,
  Building2,
  MapPin,
  Languages,
  ShieldAlert,
  LayoutDashboard,
  User,
  Globe2,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { POPULAR_DESTINATIONS } from '../utils/format.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';

const MODULE_ITEMS = [
  { id: 'mod-dash', label: 'Dashboard & Today Mode', sub: 'Overview, packing list & documents', route: '/dashboard', icon: LayoutDashboard },
  { id: 'mod-plan', label: 'AI Trip Wizard', sub: 'Streamed day-by-day itineraries & Plan B', route: '/planner', icon: Plane },
  { id: 'mod-budg', label: 'Smart Budget & Splits', sub: 'Simulator, receipts & live FX', route: '/budget', icon: Wallet },
  { id: 'mod-hot', label: 'Hotel Finder', sub: 'Age-aware stays & room fit', route: '/hotels', icon: Building2 },
  { id: 'mod-pla', label: 'Sightseeing & Local Gems', sub: 'Attractions, street food & nearby map', route: '/places', icon: MapPin },
  { id: 'mod-tra', label: 'Translator & Phrasebook', sub: 'Voice translation & audio cards', route: '/translator', icon: Languages },
  { id: 'mod-emg', label: 'Emergency & SOS Guide', sub: 'Hospitals, police & safety ratings', route: '/emergency', icon: ShieldAlert },
  { id: 'mod-pro', label: 'Profile & Settings', sub: 'Traveler defaults & accessibility', route: '/profile', icon: User },
];

export function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const { theme, toggleTheme } = useTheme();
  const planeNavigate = usePlaneNavigate();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      }
      if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MODULE_ITEMS;
    return MODULE_ITEMS.filter(
      (m) => m.label.toLowerCase().includes(q) || m.sub.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? POPULAR_DESTINATIONS.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.country.toLowerCase().includes(q) ||
            d.tag.toLowerCase().includes(q)
        )
      : POPULAR_DESTINATIONS.slice(0, 6);
    return list.slice(0, 6);
  }, [query]);

  const go = (route) => {
    onClose();
    planeNavigate(route, null, route);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to module, destination guide, or action..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
              {filteredModules.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Modules & Tools
                  </p>
                  <div className="space-y-1">
                    {filteredModules.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => go(item.route)}
                          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-950/40 text-left transition-colors"
                        >
                          <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.label}</p>
                            <p className="text-xs text-slate-500 truncate">{item.sub}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredCities.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Destination Pages
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {filteredCities.map((city) => (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => go(`/destinations/${city.id}`)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 text-left transition-colors"
                      >
                        <Globe2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {city.name}, {city.country}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{city.tag}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
                </button>
                <span className="text-[11px] text-slate-400 font-mono">ESC to close</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
