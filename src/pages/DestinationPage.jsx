import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowLeft,
  Calendar,
  Compass,
  Globe2,
  MapPin,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
  CloudRain,
  Sun,
  Plane,
  Clock,
  Car,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlaneNavigate } from '../context/PlaneTransitionContext.jsx';
import { formatMoney } from '../utils/format.js';
import { SafeImage } from '../components/SafeImage.jsx';

export default function DestinationPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const planeNavigate = usePlaneNavigate();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activePhoto, setActivePhoto] = useState(0);
  const heroRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallax = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);

  useEffect(() => {
    setLoading(true);
    setActivePhoto(0);
    api
      .getDestinationDetail(slug || 'goa')
      .then((res) => setDetail(res.detail))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [slug]);

  const handlePlanHere = (e) => {
    const destName = detail?.name || slug || 'Goa';
    const nextUrl = `/planner?destination=${encodeURIComponent(destName)}`;
    planeNavigate(user ? nextUrl : `/register?next=${encodeURIComponent(nextUrl)}`, e);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 max-w-7xl mx-auto space-y-6">
        <div className="h-80 rounded-3xl skeleton-shimmer" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-24 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
        <div className="h-64 rounded-2xl skeleton-shimmer" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-3">
        <h1 className="font-display font-bold text-2xl">Destination Guide Unavailable</h1>
        <Link to="/" className="text-sm font-semibold text-sky-600 hover:underline">
          ← Return to Home
        </Link>
      </div>
    );
  }

  const gallery = detail.gallery?.length ? detail.gallery : [{ url: detail.image, caption: detail.name }];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link
            to={user ? '/dashboard' : '/'}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-600"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
          <span className="font-display font-bold text-base truncate">
            {detail.name}, {detail.country}
          </span>
          <button
            type="button"
            onClick={handlePlanHere}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 text-white text-xs font-semibold shadow-sm"
          >
            <Plane className="w-3.5 h-3.5" />
            <span>Plan Trip</span>
          </button>
        </div>
      </header>

      {/* Parallax Hero */}
      <section ref={heroRef} className="relative h-[420px] sm:h-[480px] overflow-hidden border-b border-slate-200 dark:border-slate-800">
        <motion.div style={{ y: heroParallax }} className="absolute inset-0 -top-10 -bottom-10">
          <SafeImage
            src={gallery[activePhoto]?.url || detail.image}
            alt={detail.name}
            fallbackTitle={detail.name}
            className="w-full h-full object-cover"
          />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/20 flex items-end">
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pb-8 text-white flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/15 backdrop-blur-md text-xs font-semibold text-sky-200">
                <Globe2 className="w-3.5 h-3.5" />
                <span>{detail.country} · Safety {detail.safetyRating}/10</span>
              </div>
              <h1 className="font-display font-extrabold text-4xl sm:text-5xl tracking-tight">
                {detail.name}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">{detail.summary}</p>
            </div>
            <button
              type="button"
              onClick={handlePlanHere}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-teal-500 text-white font-bold text-sm shadow-xl hover:opacity-95 transition-opacity self-start lg:self-end"
            >
              <Sparkles className="w-4 h-4" />
              <span>Plan Trip to {detail.name}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Animated KPI Stats Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Best Season', value: detail.bestTime, icon: Calendar, color: 'text-sky-600' },
            { label: 'Avg Daily Cost', value: formatMoney(detail.avgDailyCostINR, 'INR'), icon: Wallet, color: 'text-teal-600' },
            { label: 'Ideal Duration', value: detail.idealDays, icon: Compass, color: 'text-amber-600' },
            { label: 'Traveler Rating', value: `${detail.rating} / 5.0`, icon: Star, color: 'text-orange-500' },
          ].map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06 }}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3 shadow-xs"
              >
                <div className={`w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 ${stat.color} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate tabular-nums">
                    {stat.value}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Wikimedia Photo Gallery */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-lg">Wikimedia Destination Gallery</h2>
              <p className="text-xs text-slate-500">Click any frame to preview in the hero banner</p>
            </div>
            <span className="text-xs text-slate-400">{gallery.length} photos</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {gallery.map((photo, idx) => (
              <button
                key={`${photo.url}-${idx}`}
                type="button"
                onClick={() => setActivePhoto(idx)}
                className={`group relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all ${
                  activePhoto === idx ? 'border-sky-500 ring-2 ring-sky-500/30' : 'border-transparent'
                }`}
              >
                <SafeImage
                  src={photo.url}
                  alt={photo.caption || detail.name}
                  fallbackTitle={detail.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </button>
            ))}
          </div>
        </section>

        {/* Climate & 7-Day Forecast + REST Countries Quick Facts */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg">Best Time to Visit (Monthly Climate)</h2>
                <p className="text-xs text-slate-500">Temperature (°C) vs. Rainfall (mm) &amp; seasonal crowds</p>
              </div>
              {detail.weather && (
                <div className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" />
                  Now: {detail.weather.temperatureC}°C · {detail.weather.condition}
                </div>
              )}
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={detail.monthlyClimate || []}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} unit="°" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="mm" />
                  <Tooltip />
                  <Bar yAxisId="right" dataKey="rainMm" name="Rain (mm)" fill="#38bdf8" radius={[4, 4, 0, 0]} opacity={0.55} />
                  <Line yAxisId="left" type="monotone" dataKey="tempC" name="Temp (°C)" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* 7-day forecast strip */}
            {detail.weather?.daily?.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {detail.weather.daily.map((d) => (
                  <div
                    key={d.date}
                    className={`rounded-xl p-2 text-center border text-xs ${
                      d.rainFlag
                        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <p className="text-[10px] text-slate-500">{d.date.slice(5)}</p>
                    <div className="my-1 flex justify-center">
                      {d.rainFlag ? <CloudRain className="w-4 h-4 text-sky-600" /> : <Sun className="w-4 h-4 text-amber-500" />}
                    </div>
                    <p className="font-mono font-bold text-slate-900 dark:text-white">{d.maxC}°/{d.minC}°</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* REST Countries Quick Facts Card */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Country &amp; Travel Quick Facts</h2>
              {detail.countryFacts?.flagUrl && (
                <img
                  src={detail.countryFacts.flagUrl}
                  alt={detail.country}
                  className="w-8 h-5 object-cover rounded shadow-xs border border-slate-200"
                />
              )}
            </div>

            <div className="space-y-3 text-sm">
              {[
                { icon: Wallet, label: 'Currency', val: detail.countryFacts?.currency || detail.currency },
                { icon: Globe2, label: 'Languages', val: detail.countryFacts?.languages || detail.language },
                { icon: PlugZap, label: 'Plug & Voltage', val: detail.countryFacts?.plugType },
                { icon: Clock, label: 'Timezone', val: detail.countryFacts?.timezone },
                { icon: Car, label: 'Driving Side', val: detail.countryFacts?.drivingSide },
                { icon: ShieldCheck, label: 'Visa & Entry Note', val: detail.countryFacts?.visaNote },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.label}
                    className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <Icon className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{row.label}</p>
                      <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">{row.val || '—'}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Local Gems & Cultural Etiquette */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg">Local Gems, Street Food &amp; Etiquette</h2>
              <p className="text-xs text-slate-500">Tagged by age suitability and entry pricing</p>
            </div>
            <Link
              to={`/places`}
              className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              Open Interactive Map
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(detail.localGems || []).map((gem) => (
              <div
                key={gem.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[11px] font-semibold">
                    {gem.type}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{gem.entryFee}</span>
                </div>
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">{gem.name}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{gem.description}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(gem.ageTags || []).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                  <span className="text-[10px] text-slate-400 ml-auto">{gem.bestTime}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
