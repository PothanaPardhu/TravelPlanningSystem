import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Search,
  Route,
  Bookmark,
  Plus,
  Clock,
  Star,
  X,
  Sparkles,
  Accessibility,
  Footprints,
  Globe2,
  PlugZap,
  Car,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { POPULAR_DESTINATIONS, formatMoney } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';
import { SafeImage } from '../components/SafeImage.jsx';

function makeMarkerIcon(color = '#0284c7') {
  return L.divIcon({
    className: 'tg-custom-pin',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function makeClusterIcon(count, color = '#0284c7') {
  return L.divIcon({
    className: 'tg-cluster-pin',
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.35);">${count}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function RecenterMap({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center?.[0] && center?.[1]) {
      map.setView(center, 12, { animate: true });
    }
  }, [center, map]);
  return null;
}

function ClusteredMarkers({ items, defaultCenter, routeStops, tab }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  });

  const clusters = useMemo(() => {
    if (zoom >= 13 || items.length <= 6) {
      return items.map((p) => ({ type: 'single', item: p, lat: p.lat || defaultCenter[0], lng: p.lng || defaultCenter[1] }));
    }
    const cellSize = zoom <= 10 ? 0.06 : 0.025;
    const buckets = new Map();
    items.forEach((p) => {
      const lat = Number(p.lat || defaultCenter[0]);
      const lng = Number(p.lng || defaultCenter[1]);
      const key = `${Math.round(lat / cellSize)}_${Math.round(lng / cellSize)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ ...p, lat, lng });
    });
    const out = [];
    buckets.forEach((group, key) => {
      if (group.length === 1) {
        out.push({ type: 'single', item: group[0], lat: group[0].lat, lng: group[0].lng });
      } else {
        const avgLat = group.reduce((s, g) => s + g.lat, 0) / group.length;
        const avgLng = group.reduce((s, g) => s + g.lng, 0) / group.length;
        out.push({ type: 'cluster', key, items: group, lat: avgLat, lng: avgLng });
      }
    });
    return out;
  }, [items, defaultCenter, zoom]);

  const pinColor = tab === 'local' ? '#0d9488' : '#0284c7';

  return clusters.map((c) => {
    if (c.type === 'cluster') {
      return (
        <Marker
          key={`cluster-${c.key}`}
          position={[c.lat, c.lng]}
          icon={makeClusterIcon(c.items.length, pinColor)}
          eventHandlers={{
            click: () => map.setView([c.lat, c.lng], Math.min(15, zoom + 2), { animate: true }),
          }}
        >
          <Popup>
            <div className="text-xs space-y-1">
              <div className="font-bold">{c.items.length} places nearby</div>
              <div className="text-slate-500">{c.items.slice(0, 3).map((x) => x.name).join(', ')}</div>
            </div>
          </Popup>
        </Marker>
      );
    }

    const p = c.item;
    return (
      <Marker
        key={p.id}
        position={[c.lat, c.lng]}
        icon={makeMarkerIcon(routeStops.some((s) => s.id === p.id) ? '#f97316' : pinColor)}
      >
        <Popup>
          <div className="text-xs space-y-1">
            <div className="font-bold">{p.name}</div>
            <div>{p.openingHours || p.address}</div>
            {p.distanceKm != null && (
              <div className="text-sky-700 font-semibold">
                {p.distanceKm} km · ~{p.walkingMins} min walk
              </div>
            )}
          </div>
        </Popup>
      </Marker>
    );
  });
}

const SIGHT_CATEGORIES = ['all', 'landmarks', 'temples', 'markets', 'parks', 'food spots', 'hidden gems'];
const LOCAL_TYPES = [
  { key: 'food', label: 'Food & Cafes' },
  { key: 'restaurant', label: 'Restaurants' },
  { key: 'market', label: 'Markets' },
  { key: 'atm', label: 'ATMs' },
  { key: 'hospital', label: 'Hospitals' },
  { key: 'pharmacy', label: 'Pharmacies' },
  { key: 'fuel', label: 'Fuel Stations' },
  { key: 'washrooms', label: 'Washrooms' },
];

export default function PlacesPage() {
  const { trips, activeTripId, refreshTrips } = useAuth();
  const { showToast } = useToast();

  const activeTrip = trips.find((t) => t.id === activeTripId) || trips[0] || null;
  const [destination, setDestination] = useState(activeTrip?.destination || 'Jaipur');
  const [tab, setTab] = useState('sightseeing'); // sightseeing | local | gems
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [localType, setLocalType] = useState('food');
  const [wheelchairOnly, setWheelchairOnly] = useState(false);

  const [geo, setGeo] = useState({ lat: 26.9124, lng: 75.7873, name: 'Jaipur' });
  const [places, setPlaces] = useState([]);
  const [localPlaces, setLocalPlaces] = useState([]);
  const [destDetail, setDestDetail] = useState(null);
  const [savedIds, setSavedIds] = useState([]);
  const [loading, setLoading] = useState(true);

  const [routeStops, setRouteStops] = useState([]);
  const [routeLine, setRouteLine] = useState(null);
  const [addModalPlace, setAddModalPlace] = useState(null);
  const [targetTripId, setTargetTripId] = useState(activeTrip?.id || '');
  const [targetDay, setTargetDay] = useState(1);
  const [targetSlot, setTargetSlot] = useState('afternoon');

  const loadSightseeing = async (destName) => {
    setLoading(true);
    setRouteLine(null);
    setRouteStops([]);
    try {
      const target = destName || destination;
      const [sRes, savedRes, detailRes] = await Promise.all([
        api.getSightseeing(target),
        api.getSavedPlaces().catch(() => ({ saved: [] })),
        api.getDestinationDetail(target).catch(() => ({ detail: null })),
      ]);
      if (sRes.geo) setGeo(sRes.geo);
      setPlaces(sRes.places || []);
      setSavedIds((savedRes.saved || []).map((s) => s.itemKey));
      setDestDetail(detailRes?.detail || null);
    } catch (err) {
      showToast(err.message || 'Could not load sightseeing places', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadLocal = async (destName, type, wheelchair = wheelchairOnly) => {
    setLoading(true);
    try {
      const target = destName || destination;
      const res = await api.getLocalPlaces(target, type || localType, wheelchair);
      setLocalPlaces(res.places || []);
    } catch {
      showToast('Failed loading local essentials', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSightseeing(destination);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab === 'local') {
      loadLocal(destination, localType, wheelchairOnly);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, localType, wheelchairOnly]);

  const displayedPlaces = useMemo(() => {
    if (tab === 'local') return localPlaces;
    if (categoryFilter === 'all') return places;
    return places.filter((p) => (p.category || '').toLowerCase() === categoryFilter);
  }, [tab, places, localPlaces, categoryFilter]);

  const toggleRouteStop = (place) => {
    setRouteStops((prev) => {
      const exists = prev.some((p) => p.id === place.id);
      if (exists) return prev.filter((p) => p.id !== place.id);
      if (prev.length >= 5) {
        showToast('Select up to 5 stops for route preview.', 'info');
        return prev;
      }
      return [...prev, place];
    });
  };

  const buildRoute = async () => {
    if (routeStops.length < 2) {
      showToast('Select at least 2 places to draw a route.', 'info');
      return;
    }
    try {
      const res = await api.getRoute(routeStops.map((p) => ({ lat: p.lat, lng: p.lng })));
      setRouteLine(res.route);
      showToast(`Route mapped: ${res.route.distanceKm} km · ~${res.route.durationMins} mins`);
    } catch {
      showToast('Could not calculate route.', 'error');
    }
  };

  const toggleSavePlace = async (place) => {
    try {
      const res = await api.toggleSavePlace(place);
      const key = String(place.id || place.name);
      setSavedIds((prev) => (res.saved ? [...prev, key] : prev.filter((x) => x !== key)));
      showToast(res.saved ? `${place.name} saved` : 'Removed from saved places', res.saved ? 'success' : 'info');
    } catch {
      showToast('Could not update saved places', 'error');
    }
  };

  const handleAddToTrip = async () => {
    if (!targetTripId || !addModalPlace) {
      showToast('Please select a saved trip first.', 'error');
      return;
    }
    try {
      await api.addPlaceToTrip({
        tripId: targetTripId,
        dayNumber: Number(targetDay),
        slot: targetSlot,
        place: addModalPlace,
      });
      await refreshTrips();
      setAddModalPlace(null);
      showToast(`Added ${addModalPlace.name} to Day ${targetDay}!`);
    } catch (err) {
      showToast(err.message || 'Could not add to trip', 'error');
    }
  };

  return (
    <PlaneTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Local Gems, Sightseeing &amp; Essentials
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Clustered OpenStreetMap routes, walking times, wheelchair filters, and country quick facts.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadSightseeing(destination);
            if (tab === 'local') loadLocal(destination, localType, wheelchairOnly);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            list="tg-places-dests"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Search destination..."
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
          <datalist id="tg-places-dests">
            {POPULAR_DESTINATIONS.map((d) => (
              <option key={d.name} value={d.name} />
            ))}
          </datalist>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 flex items-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            Explore
          </button>
        </form>
      </div>

      {/* REST Countries Quick Facts Strip */}
      {destDetail?.countryFacts && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            <Globe2 className="w-3.5 h-3.5 text-sky-600" />
            {destDetail.countryFacts.country} · {destDetail.countryFacts.currency}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
            <PlugZap className="w-3.5 h-3.5 text-amber-500" /> {destDetail.countryFacts.plugType}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-teal-600" /> {destDetail.countryFacts.timezone}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
            <Car className="w-3.5 h-3.5 text-indigo-500" /> Drives {destDetail.countryFacts.drivingSide}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            {destDetail.countryFacts.visaNote}
          </span>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('sightseeing')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'sightseeing'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Attractions &amp; Landmarks
          </button>
          <button
            type="button"
            onClick={() => setTab('local')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'local'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Local Essentials (Food, Fuel, Washrooms)
          </button>
          <button
            type="button"
            onClick={() => setTab('gems')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'gems'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Local Gems &amp; Etiquette
          </button>
        </div>

        {routeStops.length > 0 && tab !== 'gems' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{routeStops.length} stops selected</span>
            <button
              type="button"
              onClick={buildRoute}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
            >
              <Route className="w-3.5 h-3.5" />
              Draw Route
            </button>
          </div>
        )}
      </div>

      {/* Sub-filter bar */}
      {tab !== 'gems' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {tab === 'sightseeing'
              ? SIGHT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                      categoryFilter === cat
                        ? 'bg-sky-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))
              : LOCAL_TYPES.map((lt) => (
                  <button
                    key={lt.key}
                    type="button"
                    onClick={() => setLocalType(lt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      localType === lt.key
                        ? 'bg-teal-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lt.label}
                  </button>
                ))}
          </div>

          {tab === 'local' && (
            <button
              type="button"
              onClick={() => setWheelchairOnly((w) => !w)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                wheelchairOnly
                  ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Accessibility className="w-3.5 h-3.5" />
              Wheelchair Accessible Only
            </button>
          )}
        </div>
      )}

      {/* Local Gems Tab */}
      {tab === 'gems' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {(destDetail?.localGems || []).map((gem) => (
            <div
              key={gem.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 text-xs font-semibold">
                  {gem.type}
                </span>
                <span className="text-xs font-mono text-slate-500">{gem.entryFee}</span>
              </div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">{gem.name}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{gem.description}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {(gem.ageTags || []).map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
                <span className="text-[11px] text-slate-400 ml-auto">{gem.bestTime}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Interactive Leaflet Map with Marker Clustering */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
            <div className="h-80 sm:h-96 w-full relative">
              <MapContainer
                center={[geo.lat || 26.9124, geo.lng || 75.7873]}
                zoom={12}
                className="h-full w-full"
              >
                <RecenterMap center={[geo.lat, geo.lng]} />
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <ClusteredMarkers
                  items={displayedPlaces}
                  defaultCenter={[geo.lat || 26.9124, geo.lng || 75.7873]}
                  routeStops={routeStops}
                  tab={tab}
                />
                {routeLine?.coordinates?.length > 1 && (
                  <Polyline positions={routeLine.coordinates} color="#f97316" weight={4} dashArray="8 6" />
                )}
              </MapContainer>
            </div>
            {routeLine && (
              <div className="px-4 py-2.5 bg-orange-50 dark:bg-orange-950/30 border-t border-orange-200 dark:border-orange-900 text-xs flex items-center justify-between">
                <span>
                  <strong>Active Route:</strong> {routeLine.distanceKm} km · Estimated drive {routeLine.durationMins} mins
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRouteLine(null);
                    setRouteStops([]);
                  }}
                  className="text-orange-700 dark:text-orange-300 font-semibold hover:underline"
                >
                  Clear Route
                </button>
              </div>
            )}
          </div>

          {/* Places Cards */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 rounded-2xl skeleton-shimmer" />
              ))}
            </div>
          ) : displayedPlaces.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
              No places matched your current filter. Try switching categories or disabling the wheelchair filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedPlaces.map((place) => {
                const isSaved = savedIds.includes(String(place.id || place.name));
                const inRoute = routeStops.some((s) => s.id === place.id);
                const fee = place.entryFee;

                return (
                  <div
                    key={place.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    {tab === 'sightseeing' && (
                      <div className="h-40 relative overflow-hidden">
                        <SafeImage
                          src={place.image}
                          alt={place.name}
                          fallbackTitle={place.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSavePlace(place)}
                          aria-label="Save place"
                          className={`absolute top-3 right-3 p-2 rounded-xl backdrop-blur-md ${
                            isSaved
                              ? 'bg-orange-500 text-white'
                              : 'bg-white/85 dark:bg-slate-900/85 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <Bookmark className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                            {place.name}
                          </h3>
                          {place.rating && (
                            <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-amber-600 shrink-0">
                              <Star className="w-3.5 h-3.5 fill-current" />
                              {place.rating}
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-2">
                          <span className="capitalize">{place.category}</span>
                          {place.openingHours && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {place.openingHours}
                              </span>
                            </>
                          )}
                          {place.distanceKm != null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium">
                                <Footprints className="w-3 h-3" /> {place.distanceKm} km (~{place.walkingMins}m)
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {place.description || place.address}
                        </p>

                        {fee && (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 tabular-nums">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              Entry Fee Breakdown
                            </div>
                            <div>
                              Adult: {fee.adult === 0 ? 'Free' : formatMoney(fee.adult, fee.currency)} · Child:{' '}
                              {fee.child === 0 ? 'Free' : formatMoney(fee.child, fee.currency)} · Senior:{' '}
                              {fee.senior === 0 ? 'Free' : formatMoney(fee.senior, fee.currency)}
                            </div>
                            {fee.childFreeUnderAge && (
                              <div className="text-emerald-600 dark:text-emerald-400">
                                Free for children under age {fee.childFreeUnderAge}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-2">
                          {place.kidFriendly && <span className="text-emerald-600">Kid-suitable</span>}
                          {place.seniorFriendly && <span className="text-teal-600">· Senior-suitable</span>}
                          {place.wheelchairAccessible && <span className="text-sky-600">· Wheelchair accessible</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <button
                          type="button"
                          onClick={() => toggleRouteStop(place)}
                          className={`px-3 py-2 rounded-xl border font-medium ${
                            inRoute
                              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5 inline mr-1" />
                          {inRoute ? 'In Route' : 'Route'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddModalPlace(place);
                            setTargetTripId(activeTrip?.id || trips[0]?.id || '');
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-sky-600 text-white font-semibold hover:bg-sky-700"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add to Itinerary
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Add to Itinerary Modal */}
      {addModalPlace && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Add "{addModalPlace.name}" to Trip</h3>
              <button type="button" onClick={() => setAddModalPlace(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            {trips.length === 0 ? (
              <p className="text-xs text-slate-500">
                Save a trip in Trip Planner first before adding attractions.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium mb-1">Select Trip</label>
                  <select
                    value={targetTripId}
                    onChange={(e) => setTargetTripId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  >
                    {trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.destination} ({t.startDate})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Day Number</label>
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={targetDay}
                      onChange={(e) => setTargetDay(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Time Slot</label>
                    <select
                      value={targetSlot}
                      onChange={(e) => setTargetSlot(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    >
                      <option value="morning">Morning</option>
                      <option value="afternoon">Afternoon</option>
                      <option value="evening">Evening</option>
                      <option value="night">Night</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddToTrip}
                  className="w-full py-2.5 rounded-xl bg-sky-600 text-white font-semibold text-sm hover:bg-sky-700"
                >
                  Confirm Add
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}
