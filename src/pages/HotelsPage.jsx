import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Search,
  Star,
  Bookmark,
  ExternalLink,
  Scale,
  X,
  Check,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES, POPULAR_DESTINATIONS, formatMoney, computeDaysBetween } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';
import { SafeImage } from '../components/SafeImage.jsx';

export default function HotelsPage() {
  const { user, trips, activeTripId } = useAuth();
  const { showToast } = useToast();

  const activeTrip = trips.find((t) => t.id === activeTripId) || trips[0] || null;

  const [destination, setDestination] = useState(activeTrip?.destination || 'Goa');
  const [nights, setNights] = useState(
    activeTrip ? computeDaysBetween(activeTrip.startDate, activeTrip.endDate) : 3
  );
  const [currency, setCurrency] = useState(activeTrip?.currency || user?.currency || 'INR');
  const [travelers, setTravelers] = useState(
    activeTrip?.travelers || user?.defaultTravelers || { adults: 2, children: 0, childAges: [], seniors: 0 }
  );

  const [hotels, setHotels] = useState([]);
  const [roomFit, setRoomFit] = useState(null);
  const [savedIds, setSavedIds] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    maxPrice: '',
    minRating: 0,
    familyFriendly: false,
    seniorFriendly: false,
    breakfastIncluded: false,
    savedOnly: false,
  });

  const [compareList, setCompareList] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const runSearch = async (destOverride) => {
    setLoading(true);
    try {
      const [hRes, savedRes] = await Promise.all([
        api.searchHotels({
          destination: destOverride || destination,
          nights,
          currency,
          adults: travelers.adults,
          children: travelers.children,
          seniors: travelers.seniors,
          childAges: (travelers.childAges || []).join(','),
        }),
        api.getSavedHotels().catch(() => ({ saved: [] })),
      ]);
      const seenIds = new Set();
      const uniqueHotels = (hRes.hotels || []).filter((h) => {
        const key = String(h.id || h.name);
        if (seenIds.has(key)) return false;
        seenIds.add(key);
        return true;
      });
      setHotels(uniqueHotels);
      setRoomFit(hRes.roomFit || null);
      setSavedIds((savedRes.saved || []).map((s) => s.itemKey));
    } catch (err) {
      showToast(err.message || 'Could not load hotels', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredHotels = useMemo(() => {
    return hotels.filter((h) => {
      if (filters.maxPrice && h.pricePerNight > Number(filters.maxPrice)) return false;
      if (filters.minRating && h.rating < filters.minRating) return false;
      if (filters.familyFriendly && !h.familyFriendly) return false;
      if (filters.seniorFriendly && !h.seniorFriendly) return false;
      if (filters.breakfastIncluded && !h.breakfastIncluded) return false;
      if (filters.savedOnly && !savedIds.includes(String(h.id || h.name))) return false;
      return true;
    });
  }, [hotels, filters, savedIds]);

  const toggleSave = async (hotel) => {
    try {
      const res = await api.toggleSaveHotel(hotel);
      const key = String(hotel.id || hotel.name);
      setSavedIds((prev) => (res.saved ? [...prev, key] : prev.filter((x) => x !== key)));
      showToast(res.saved ? `${hotel.name} saved` : 'Removed from saved hotels', res.saved ? 'success' : 'info');
    } catch {
      showToast('Failed to update saved hotels', 'error');
    }
  };

  const toggleCompare = (hotel) => {
    setCompareList((prev) => {
      const exists = prev.some((h) => h.id === hotel.id);
      if (exists) return prev.filter((h) => h.id !== hotel.id);
      if (prev.length >= 3) {
        showToast('You can compare up to 3 hotels at a time.', 'info');
        return prev;
      }
      return [...prev, hotel];
    });
  };

  return (
    <PlaneTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Smart Hotel Finder
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Automatic room-fit calculation for adults, children, and senior accessibility.
          </p>
        </div>

        {compareList.length > 0 && (
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
          >
            <Scale className="w-4 h-4" />
            Compare ({compareList.length}/3)
          </button>
        )}
      </div>

      {/* Search Bar & Group Fit */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Destination</label>
            <input
              type="text"
              list="tg-hotel-dests"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
            <datalist id="tg-hotel-dests">
              {POPULAR_DESTINATIONS.map((d) => (
                <option key={d.name} value={d.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Nights</label>
            <input
              type="number"
              min={1}
              max={30}
              value={nights}
              onChange={(e) => setNights(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Adults / Seniors</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={1}
                value={travelers.adults}
                onChange={(e) => setTravelers({ ...travelers, adults: Number(e.target.value) })}
                title="Adults"
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                value={travelers.seniors}
                onChange={(e) => setTravelers({ ...travelers, seniors: Number(e.target.value) })}
                title="Seniors 60+"
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Children / Currency</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={travelers.children}
                onChange={(e) => setTravelers({ ...travelers, children: Number(e.target.value) })}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm font-mono"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 flex items-center justify-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <input
            type="number"
            placeholder={`Max / night (${currency})`}
            value={filters.maxPrice}
            onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
            className="w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
          />
          <select
            value={filters.minRating}
            onChange={(e) => setFilters({ ...filters, minRating: Number(e.target.value) })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
          >
            <option value={0}>Any rating</option>
            <option value={4.2}>4.2+ rating</option>
            <option value={4.5}>4.5+ rating</option>
            <option value={4.8}>4.8+ rating</option>
          </select>

          {[
            { key: 'familyFriendly', label: 'Family-friendly' },
            { key: 'seniorFriendly', label: 'Senior-friendly (lift/ground)' },
            { key: 'breakfastIncluded', label: 'Breakfast included' },
            { key: 'savedOnly', label: `Saved (${savedIds.length})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilters({ ...filters, [f.key]: !filters[f.key] })}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                filters[f.key]
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </form>

      {roomFit && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 px-4 py-3 text-xs text-sky-900 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Room-Fit Plan:</strong> {roomFit.summary} for {roomFit.totalGuests} guests across {nights} night{nights > 1 ? 's' : ''} (max 2 adults + 1 child per room).
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Prices shown are AI/seed estimates; verify live availability on booking partner.
          </span>
        </div>
      )}

      {/* Hotel Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filteredHotels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium">No hotels match your current filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHotels.map((hotel) => {
            const isSaved = savedIds.includes(String(hotel.id || hotel.name));
            const isCompared = compareList.some((h) => h.id === hotel.id);
            return (
              <div
                key={hotel.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                <div className="h-44 relative overflow-hidden">
                  <SafeImage
                    src={hotel.image}
                    alt={hotel.name}
                    fallbackTitle={hotel.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => toggleSave(hotel)}
                    aria-label={isSaved ? 'Unsave hotel' : 'Save hotel'}
                    className={`absolute top-3 right-3 p-2 rounded-xl backdrop-blur-md transition-colors ${
                      isSaved
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/85 dark:bg-slate-900/85 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display font-bold text-base text-slate-900 dark:text-white leading-snug">
                        {hotel.name}
                      </h2>
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {hotel.rating}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-2">
                      <span>{hotel.distanceKm} km from center</span>
                      {hotel.seniorFriendly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-teal-600 dark:text-teal-400">
                            {hotel.liftAccess ? 'Lift access' : 'Ground floor'}
                          </span>
                        </>
                      )}
                      {hotel.breakfastIncluded && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Breakfast</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {(hotel.amenities || []).join(' · ')}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="font-display font-bold text-lg tabular-nums">
                          {formatMoney(hotel.pricePerNight, hotel.currency)}
                        </span>
                        <span className="text-xs text-slate-500"> / room night</span>
                        <div className="text-[11px] text-slate-400">{hotel.priceLabel}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                          {formatMoney(hotel.totalStayCost, hotel.currency)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {hotel.roomsNeeded} rm × {hotel.nights} nights
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleCompare(hotel)}
                        className={`px-3 py-2 rounded-xl border font-medium ${
                          isCompared
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isCompared ? 'Compared' : 'Compare'}
                      </button>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${hotel.lat}&mlon=${hotel.lng}#map=16/${hotel.lat}/${hotel.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        OSM
                      </a>
                      <a
                        href={`https://www.booking.com/searchresults.html?ss=${encodeURIComponent(
                          `${hotel.name} ${destination}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-sky-600 text-white font-semibold hover:bg-sky-700"
                      >
                        Book <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compare Modal */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Compare Hotels ({compareList.length})</h3>
              <button type="button" onClick={() => setCompareOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-4 text-xs text-slate-500">Criteria</th>
                    {compareList.map((h) => (
                      <th key={h.id} className="py-2 px-3 font-semibold">{h.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Nightly Rate</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3 font-mono font-semibold">
                        {formatMoney(h.pricePerNight, h.currency)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Total Stay ({nights} nights)</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3 font-mono font-semibold text-sky-600">
                        {formatMoney(h.totalStayCost, h.currency)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Rating</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3">{h.rating} / 5</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Senior Friendly (Lift/Ground)</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3">
                        {h.seniorFriendly ? <Check className="w-4 h-4 text-emerald-500" /> : '—'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Breakfast Included</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3">
                        {h.breakfastIncluded ? <Check className="w-4 h-4 text-emerald-500" /> : 'No'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Amenities</td>
                    {compareList.map((h) => (
                      <td key={h.id} className="py-2.5 px-3">{(h.amenities || []).join(', ')}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}
