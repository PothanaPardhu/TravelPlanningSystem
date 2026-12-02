import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  ShieldAlert,
  Phone,
  LocateFixed,
  Share2,
  Download,
  Hospital,
  Building,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { POPULAR_DESTINATIONS } from '../utils/format.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';

function makeSafetyPin(color, label) {
  return L.divIcon({
    className: 'tg-safety-pin',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function RecenterSafetyMap({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center?.[0] && center?.[1]) {
      map.setView(center, 13, { animate: true });
    }
  }, [center, map]);
  return null;
}

export default function EmergencyPage() {
  const { user, trips, activeTripId } = useAuth();
  const { showToast } = useToast();

  const activeTrip = trips.find((t) => t.id === activeTripId) || trips[0] || null;
  const [destination, setDestination] = useState(activeTrip?.destination || user?.homeCity || 'Goa');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [coords, setCoords] = useState(null);
  const [sosOpen, setSosOpen] = useState(false);

  const loadGuide = async (params) => {
    setLoading(true);
    try {
      const res = await api.getEmergencyGuide({
        nationality: user?.nationality || 'India',
        ...params,
      });
      setData(res);
      try {
        localStorage.setItem('tg_offline_emergency', JSON.stringify(res));
      } catch {
        // ignore storage errors
      }
    } catch {
      try {
        const cached = localStorage.getItem('tg_offline_emergency');
        if (cached) {
          setData(JSON.parse(cached));
          showToast('Loaded offline saved emergency guide.', 'info');
        }
      } catch {
        showToast('Could not load emergency guide.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGuide({ destination });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported in this browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        loadGuide({ lat, lng });
        showToast('Location updated to your current GPS coordinates.');
      },
      () => showToast('Unable to access device location. Check browser permissions.', 'error')
    );
  };

  const handleShareLocation = async () => {
    const lat = coords?.lat ?? data?.location?.lat ?? 0;
    const lng = coords?.lng ?? data?.location?.lng ?? 0;
    const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
    const msg = `TravelGenie Emergency Location (${data?.location?.name || destination}): ${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My Current Location', text: msg, url });
        return;
      } catch {
        // fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(msg);
      showToast('Live location message copied to clipboard!');
    } catch {
      showToast(msg, 'info');
    }
  };

  const handleDownloadOfflineCopy = () => {
    if (!data) return;
    const text = [
      `TRAVELGENIE OFFLINE EMERGENCY CARD - ${data.location?.name} (${data.guide?.country})`,
      `Safety Rating: ${data.safetyRating || 8.5} / 10`,
      `Police: ${data.guide?.police}`,
      `Ambulance: ${data.guide?.ambulance}`,
      `Fire: ${data.guide?.fire}`,
      `Tourist Helpline: ${data.guide?.touristHelpline}`,
      `Embassy: ${data.guide?.embassy?.name} (${data.guide?.embassy?.phone}) - ${data.guide?.embassy?.address}`,
      '',
      'Nearest Hospitals:',
      ...(data.nearbyHospitals || []).map((h) => `- ${h.name} (${h.address}) ${h.phone || ''}`),
      '',
      'Nearest Police Stations:',
      ...(data.nearbyPolice || []).map((p) => `- ${p.name} (${p.address}) ${p.phone || ''}`),
      '',
      'Safety Tips:',
      ...(data.guide?.safetyTips || []).map((t) => `- ${t}`),
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `TravelGenie-Emergency-${(data.location?.name || 'Guide').replace(/\s+/g, '-')}.txt`;
    a.click();
    showToast('Offline emergency card downloaded!');
  };

  const guide = data?.guide;
  const centerLat = coords?.lat ?? data?.location?.lat ?? 15.2993;
  const centerLng = coords?.lng ?? data?.location?.lng ?? 74.124;
  const safetyScore = Number(data?.safetyRating || 8.5);

  return (
    <PlaneTransition className="space-y-6">
      {/* Header + Prominent SOS Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Emergency &amp; Safety Guide
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Local helplines, hospitals &amp; police on live map, safety rating, and offline-ready SOS card.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSosOpen(true)}
          className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-display font-bold text-sm shadow-lg shadow-rose-600/30 inline-flex items-center gap-2 active:scale-95 transition-transform"
        >
          <ShieldAlert className="w-5 h-5" />
          EMERGENCY SOS
        </button>
      </div>

      {/* Location Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadGuide({ destination });
          }}
          className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]"
        >
          <input
            type="text"
            list="tg-emg-dests"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm flex-1 min-w-[160px]"
          />
          <datalist id="tg-emg-dests">
            {POPULAR_DESTINATIONS.map((d) => (
              <option key={d.name} value={d.name} />
            ))}
          </datalist>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
          >
            Load Guide
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LocateFixed className="w-3.5 h-3.5 text-sky-600" />
            Use My Location
          </button>
          <button
            type="button"
            onClick={handleShareLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Share2 className="w-3.5 h-3.5 text-orange-500" />
            Share Live Location
          </button>
          <button
            type="button"
            onClick={handleDownloadOfflineCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5 text-teal-600" />
            Offline Card
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl skeleton-shimmer" />
      ) : (
        guide && (
          <>
            {/* Safety Rating Card + Helplines */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span>Safety Index</span>
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="font-display font-extrabold text-3xl text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {safetyScore.toFixed(1)} <span className="text-sm font-medium">/ 10</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {data?.location?.name}, {guide.country} · {safetyScore >= 8.5 ? 'High traveler safety' : 'Standard urban caution'}
                </p>
              </div>

              <div className="lg:col-span-9 grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Police', num: guide.police, tone: 'text-sky-600' },
                  { label: 'Ambulance', num: guide.ambulance, tone: 'text-rose-600' },
                  { label: 'Fire Brigade', num: guide.fire, tone: 'text-orange-600' },
                  { label: 'Tourist Helpline', num: guide.touristHelpline, tone: 'text-teal-600' },
                ].map((h) => {
                  const dialNum = String(h.num).split('/')[0].replace(/[^0-9+]/g, '');
                  return (
                    <a
                      key={h.label}
                      href={`tel:${dialNum}`}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-rose-400 transition-colors flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{h.label}</span>
                        <Phone className={`w-4 h-4 ${h.tone}`} />
                      </div>
                      <div className="font-display font-bold text-xl tabular-nums text-slate-900 dark:text-white">
                        {h.num}
                      </div>
                      <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        Tap to Call
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Nearest Hospitals & Police Map */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-display font-bold text-sm">
                  Nearest Hospitals (H) &amp; Police Stations (P) Map
                </span>
                <div className="flex items-center gap-4 text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" /> Hospital
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-sky-600 inline-block" /> Police
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> Center / You
                  </span>
                </div>
              </div>
              <div className="h-72 sm:h-80 w-full relative">
                <MapContainer center={[centerLat, centerLng]} zoom={13} className="w-full h-full">
                  <RecenterSafetyMap center={[centerLat, centerLng]} />
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[centerLat, centerLng]} icon={makeSafetyPin('#059669', '★')}>
                    <Popup>
                      <div className="text-xs font-bold">{data?.location?.name} Center</div>
                    </Popup>
                  </Marker>
                  {(data.nearbyHospitals || []).map((h, i) => (
                    <Marker
                      key={`hosp-${i}`}
                      position={[h.lat || centerLat, h.lng || centerLng]}
                      icon={makeSafetyPin('#e11d48', 'H')}
                    >
                      <Popup>
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-rose-600">{h.name}</div>
                          <div>{h.address}</div>
                          {h.distanceKm != null && <div>{h.distanceKm} km away</div>}
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                  {(data.nearbyPolice || []).map((p, i) => (
                    <Marker
                      key={`pol-${i}`}
                      position={[p.lat || centerLat, p.lng || centerLng]}
                      icon={makeSafetyPin('#0284c7', 'P')}
                    >
                      <Popup>
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-sky-600">{p.name}</div>
                          <div>{p.address}</div>
                          {p.distanceKm != null && <div>{p.distanceKm} km away</div>}
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            </div>

            {/* Embassy + Nearest Hospitals & Police */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <Building className="w-4 h-4 text-sky-600" />
                  Embassy / Assistance ({user?.nationality || 'India'})
                </h2>
                <div className="text-sm font-semibold">{guide.embassy?.name}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{guide.embassy?.address}</p>
                <a
                  href={`tel:${String(guide.embassy?.phone || '').replace(/[^0-9+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {guide.embassy?.phone}
                </a>
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <Hospital className="w-4 h-4 text-rose-600" />
                  Nearest Hospitals
                </h2>
                <div className="space-y-2.5 text-xs">
                  {(data.nearbyHospitals || []).map((h, i) => (
                    <div key={i} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0">
                      <div className="font-semibold text-slate-900 dark:text-white">{h.name}</div>
                      <div className="text-slate-500">
                        {h.address} {h.distanceKm != null ? `· ${h.distanceKm} km` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-sky-600" />
                  Nearest Police Stations
                </h2>
                <div className="space-y-2.5 text-xs">
                  {(data.nearbyPolice || []).map((p, i) => (
                    <div key={i} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-2 last:pb-0">
                      <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                      <div className="text-slate-500">
                        {p.address} {p.distanceKm != null ? `· ${p.distanceKm} km` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Safety Tips & Common Scams */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Local Safety Tips ({guide.country})
                </h2>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {(guide.safetyTips || []).map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Common Scams to Avoid
                </h2>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {(guide.commonScams || []).map((scam, i) => (
                    <li key={i}>{scam}</li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )
      )}

      {/* SOS Emergency Modal */}
      {sosOpen && guide && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border-2 border-rose-500 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl text-rose-600 flex items-center gap-2">
                <ShieldAlert className="w-6 h-6" />
                Immediate SOS Actions
              </h3>
              <button type="button" onClick={() => setSosOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Location: <strong>{data?.location?.name}</strong> ({guide.country}) · Safety {safetyScore.toFixed(1)}/10
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              <a
                href={`tel:${String(guide.police).split('/')[0].replace(/[^0-9+]/g, '')}`}
                className="py-3 px-4 rounded-xl bg-rose-600 text-white font-semibold text-sm flex items-center justify-between"
              >
                <span>Call Police ({guide.police})</span>
                <Phone className="w-4 h-4" />
              </a>
              <a
                href={`tel:${String(guide.ambulance).split('/')[0].replace(/[^0-9+]/g, '')}`}
                className="py-3 px-4 rounded-xl bg-orange-600 text-white font-semibold text-sm flex items-center justify-between"
              >
                <span>Call Ambulance ({guide.ambulance})</span>
                <Phone className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={handleShareLocation}
                className="py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm flex items-center justify-between"
              >
                <span>Share Live Coordinates</span>
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </PlaneTransition>
  );
}
