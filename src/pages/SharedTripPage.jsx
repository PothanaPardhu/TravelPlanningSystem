import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plane, Calendar, Users, Clock, Award, Umbrella, ImageDown, Footprints } from 'lucide-react';
import { api } from '../services/api.js';
import { formatMoney, formatDateShort } from '../utils/format.js';
import { DayRouteMap } from '../components/DayRouteMap.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { downloadTripPosterPng } from '../utils/posterCard.js';

export default function SharedTripPage() {
  const { shareId } = useParams();
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getSharedTrip(shareId)
      .then((res) => setTrip(res.trip))
      .catch((err) => setError(err.message || 'Shared itinerary not found.'))
      .finally(() => setLoading(false));
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-sm text-slate-500">Loading shared itinerary...</p>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-4">
        <h1 className="font-display font-bold text-2xl">Itinerary Unavailable</h1>
        <p className="text-sm text-slate-500">{error}</p>
        <Link to="/" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold">
          Go to TravelGenie
        </Link>
      </div>
    );
  }

  const personality = trip.travelPersonality || trip.itinerary?.travelPersonality;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 font-display font-bold text-lg">
            <Plane className="w-5 h-5 text-sky-600" />
            TravelGenie
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTripPosterPng({
                  destination: trip.destination,
                  originCity: trip.originCity,
                  startDate: trip.startDate,
                  endDate: trip.endDate,
                  totalBudget: trip.totalBudget,
                  currency: trip.currency,
                  travelers: trip.travelers,
                  personality,
                  days: trip.itinerary?.days || [],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <ImageDown className="w-3.5 h-3.5 text-amber-500" />
              Poster PNG
            </button>
            <Link to="/register" className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold">
              Plan Your Own Trip
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">{trip.destination} Shared Itinerary</h1>
            {personality?.badge && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                <Award className="w-3.5 h-3.5" />
                {personality.badge}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatDateShort(trip.startDate)} – {formatDateShort(trip.endDate)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {trip.travelers?.adults} Adults · {trip.travelers?.children} Children · {trip.travelers?.seniors} Seniors
            </span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              Budget: {formatMoney(trip.totalBudget, trip.currency)}
            </span>
          </div>
        </div>

        {(trip.itinerary?.days || []).map((day) => (
          <div
            key={day.dayNumber}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg">{day.title}</h2>
                {day.theme && <p className="text-xs font-semibold text-sky-600">{day.theme}</p>}
              </div>
              {day.weatherSummary && (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {day.weatherSummary}
                </span>
              )}
            </div>

            <ErrorBoundary title="Map unavailable">
              <DayRouteMap activities={day.activities || []} destination={trip.destination} />
            </ErrorBoundary>

            {day.planB?.title && (
              <div className="rounded-xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-xs flex items-start gap-2">
                <Umbrella className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Rainy-Day Plan B:</strong> {day.planB.title} — {day.planB.description}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {(day.activities || []).map((act, i) => (
                <div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 space-y-1.5">
                  <div className="text-xs text-sky-600 dark:text-sky-400 flex flex-wrap items-center gap-2">
                    <span className="capitalize font-semibold">{act.slot}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {act.time} ({act.duration})
                    </span>
                    {act.walkingEffort && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400">
                          <Footprints className="w-3 h-3" /> {act.walkingEffort}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="font-semibold text-base">{act.name}</div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{act.description}</p>
                  {act.whyThisPlace && (
                    <p className="text-xs text-sky-700 dark:text-sky-300">
                      <strong>Why:</strong> {act.whyThisPlace}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
