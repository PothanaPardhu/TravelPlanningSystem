import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';
import { getCache, setCache } from './cache.js';
import { SEED_DESTINATIONS } from '../data/seedData.js';
import { computeGroupMultipliers, computeTripDays, calculateRoomFit } from '../utils/pricing.js';
import { getWeatherSnapshot } from './placesService.js';

let aiClient = null;

function getAI() {
  if (!env.GEMINI_API_KEY) {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

const PRIMARY_MODEL = 'gemini-2.5-flash';
const BACKUP_MODEL = 'gemini-4-hydrogen';

function withTimeout(promise, ms = 15000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function callWithRetry(fn, timeoutMs = 15000) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await withTimeout(fn(PRIMARY_MODEL), timeoutMs);
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      if (msg === 'AI_TIMEOUT') {
        throw err;
      }
      if (msg.includes('404') || msg.includes('NOT_FOUND')) {
        try {
          return await withTimeout(fn(BACKUP_MODEL), timeoutMs);
        } catch (backupErr) {
          lastError = backupErr;
        }
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

export function deriveTravelPersonality({ vibe, travelStyle, interests = [], travelers = {} }) {
  const v = String(vibe || interests?.[0] || '').toLowerCase();
  if (v.includes('food')) {
    return {
      badge: 'Culinary Nomad',
      title: 'Street-to-Table Gastronomy Explorer',
      tagline: 'You discover every city through local kitchens, markets, and neighborhood cafés.',
      traits: ['Local Markets', 'Hidden Eateries', 'Sensory Experiences'],
    };
  }
  if (v.includes('spirit') || v.includes('temple')) {
    return {
      badge: 'Soulful Pilgrim',
      title: 'Heritage & Serenity Seeker',
      tagline: 'Drawn to sacred architecture, quiet sunrise rituals, and timeless cultural craft.',
      traits: ['Morning Tranquility', 'Sacred Heritage', 'Mindful Pacing'],
    };
  }
  if (v.includes('adventur')) {
    return {
      badge: 'Horizon Chaser',
      title: 'Active Panorama Trailblazer',
      tagline: 'Thrives on scenic ridge walks, boat crossings, and spontaneous side-street finds.',
      traits: ['High Energy', 'Scenic Viewpoints', 'Outdoor Trails'],
    };
  }
  if (v.includes('romant')) {
    return {
      badge: 'Sunset Curator',
      title: 'Golden-Hour Storyteller',
      tagline: 'Prioritizes unhurried waterfront strolls, intimate dining, and timeless viewpoints.',
      traits: ['Golden Hour', 'Boutique Stays', 'Scenic Cafés'],
    };
  }
  if (Number(travelers.children || 0) > 0 || Number(travelers.seniors || 0) > 0 || v.includes('family')) {
    return {
      badge: 'Harmony Captain',
      title: 'Multi-Generational Comfort Strategist',
      tagline: 'Balances wonder for kids, effortless comfort for elders, and memorable shared meals.',
      traits: ['Step-Free Routes', 'Balanced Rest', 'Shared Joy'],
    };
  }
  if (travelStyle === 'Luxury') {
    return {
      badge: 'Connoisseur',
      title: 'Curated Heritage Aficionado',
      tagline: 'Appreciates bespoke stays, private museum windows, and refined cultural immersion.',
      traits: ['Heritage Luxury', 'Zero-Queue Access', 'Curated Dining'],
    };
  }
  return {
    badge: 'Culture Explorer',
    title: 'Curious Architecture & Rhythm Traveler',
    tagline: 'Blends iconic landmarks with quiet local alleys, bakeries, and authentic city life.',
    traits: ['Hidden Gems', 'Balanced Pacing', 'Local Flavor'],
  };
}

function splitCostForGroup(totalCost, travelers = {}) {
  const mult = computeGroupMultipliers(travelers);
  const weightSum = Math.max(1, mult.adultCount + mult.seniorCount * 0.8 + mult.kids3to12 * 0.5);
  const adultUnit = Math.round(totalCost / weightSum);
  return {
    adult: adultUnit * mult.adultCount,
    child: Math.round(adultUnit * 0.5) * mult.kids3to12,
    senior: Math.round(adultUnit * 0.8) * mult.seniorCount,
  };
}

function enrichItineraryWithWeatherAndCoords(itinerary, params, weather) {
  const destKey = (params.destination || '').trim().toLowerCase();
  const seed =
    SEED_DESTINATIONS.find((d) => d.name.toLowerCase() === destKey || destKey.includes(d.name.toLowerCase())) ||
    SEED_DESTINATIONS[0];
  const baseLat = weather?.lat || seed.lat || 20.5937;
  const baseLng = weather?.lng || seed.lng || 78.9629;
  const dailyForecast = weather?.daily || [];

  const days = (itinerary.days || []).map((day, dIdx) => {
    const dayWeather = dailyForecast[dIdx] || null;
    const isRainy = Boolean(dayWeather?.rainFlag);
    const activities = (day.activities || []).map((act, aIdx) => {
      const cat = String(act.category || '').toLowerCase();
      const matchedSeed = (seed.attractions || []).find((a) =>
        act.name?.toLowerCase().includes(a.name.toLowerCase().split(' ')[0])
      );
      const isOutdoor =
        typeof act.isOutdoor === 'boolean'
          ? act.isOutdoor
          : ['parks', 'landmarks', 'beach', 'sightseeing', 'markets'].some((k) => cat.includes(k)) &&
            !String(act.name || '').toLowerCase().includes('museum');

      const estCost = Number(act.estimatedGroupCost || 0);
      return {
        ...act,
        id: act.id || `act-${dIdx + 1}-${aIdx + 1}`,
        walkingEffort:
          act.walkingEffort ||
          (act.wheelchairAccessible === false ? 'moderate' : cat.includes('food') ? 'low' : 'moderate'),
        whyThisPlace:
          act.whyThisPlace ||
          `Chosen for your ${params.vibe || params.travelStyle || 'curated'} pace with smooth route flow.`,
        isOutdoor,
        weatherWarning: isRainy && isOutdoor ? `Rain expected (${dayWeather.condition}) — indoor Plan B available.` : '',
        lat: Number(act.lat || matchedSeed?.lat || baseLat + (aIdx - 1) * 0.012 + dIdx * 0.004),
        lng: Number(act.lng || matchedSeed?.lng || baseLng + (aIdx - 1) * 0.014 - dIdx * 0.003),
        costBreakdown: act.costBreakdown || splitCostForGroup(estCost, params.travelers),
      };
    });

    return {
      ...day,
      theme: day.theme || (dIdx === 0 ? 'Heritage Welcome' : dIdx === (itinerary.days?.length || 1) - 1 ? 'Markets & Keepsakes' : 'Culture & Local Flavors'),
      weather: dayWeather,
      rainAlert: isRainy,
      planB: day.planB || {
        title: `Indoor Cultural & Café Plan B for ${params.destination}`,
        indoorSpot: `${seed.name || params.destination} Heritage Museum, Covered Crafts Pavilion & Cozy Regional Café`,
        description: `Swap outdoor stops for sheltered gallery tours, artisan workshops, and a warm multi-course tasting meal.`,
        estimatedGroupCost: Math.round((Number(params.totalBudget || 40000) / Math.max(1, (itinerary.days || []).length)) * 0.35),
      },
      activities,
    };
  });

  return {
    ...itinerary,
    travelPersonality: itinerary.travelPersonality || deriveTravelPersonality(params),
    weatherSnapshot: weather || null,
    days,
  };
}

function buildSeededItineraryFallback(params, reason) {
  const daysCount = computeTripDays(params.startDate, params.endDate);
  const mult = computeGroupMultipliers(params.travelers);
  const destKey = (params.destination || '').trim().toLowerCase();
  const seed =
    SEED_DESTINATIONS.find((d) => d.name.toLowerCase() === destKey || destKey.includes(d.name.toLowerCase())) ||
    SEED_DESTINATIONS[0];
  const hasSeniorsOrInfants = mult.seniorCount > 0 || mult.infants > 0;
  const attractions = seed.attractions || [];

  const days = Array.from({ length: daysCount }, (_, i) => {
    const a1 = attractions[i % attractions.length] || attractions[0];
    const a2 = attractions[(i + 1) % attractions.length] || attractions[0];
    const isGentle = hasSeniorsOrInfants || params.vibe === 'relaxed';
    const perSlotCost = Math.round((Number(params.totalBudget || 45000) / daysCount) * 0.22);

    const slots = [
      {
        slot: 'morning',
        name: a1 ? a1.name : `${params.destination} Heritage Morning`,
        description: a1
          ? `${a1.description} Scheduled early for cooler temperatures and gentle pacing.`
          : `Relaxed morning exploration of ${params.destination}'s historic heart.`,
        whyThisPlace: `Morning visit avoids peak midday crowds and offers optimal natural light.`,
        walkingEffort: a1?.wheelchairAccessible === false ? 'moderate' : 'low',
        isOutdoor: true,
        lat: a1?.lat,
        lng: a1?.lng,
        time: '09:00 AM',
        duration: isGentle ? '1.5 hrs' : '2 hrs',
        estimatedGroupCost: Math.round(perSlotCost * 0.8),
        costBreakdown: splitCostForGroup(Math.round(perSlotCost * 0.8), params.travelers),
        distanceFromPrevious: i === 0 ? '2.5 km from hotel' : '3.2 km from hotel',
        travelTimeFromPrevious: '15 mins by cab',
        category: a1?.category || 'sightseeing',
        kidFriendly: a1?.kidFriendly ?? true,
        seniorFriendly: a1?.seniorFriendly ?? true,
        wheelchairAccessible: a1?.wheelchairAccessible ?? true,
      },
      {
        slot: 'afternoon',
        name: `Local ${params.foodPreference || 'Traditional'} Lunch & Rest Break`,
        description: isGentle
          ? `Seated lunch featuring ${params.foodPreference || 'regional'} dishes followed by an hour of midday rest.`
          : `Authentic regional cuisine stop and shaded promenade walk.`,
        whyThisPlace: `Hand-picked for clean seating, customizable spice levels, and proximity to morning stops.`,
        walkingEffort: 'low',
        isOutdoor: false,
        time: '01:00 PM',
        duration: '2 hrs',
        estimatedGroupCost: Math.round(perSlotCost * 1.1),
        costBreakdown: splitCostForGroup(Math.round(perSlotCost * 1.1), params.travelers),
        distanceFromPrevious: '1.8 km',
        travelTimeFromPrevious: '10 mins',
        category: 'food',
        kidFriendly: true,
        seniorFriendly: true,
        wheelchairAccessible: true,
      },
      {
        slot: 'evening',
        name: a2 ? a2.name : `${params.destination} Sunset Waterfront`,
        description: a2
          ? `${a2.description} Ideal golden-hour stop with seating areas.`
          : `Scenic evening stroll and artisan market browsing.`,
        whyThisPlace: `Golden-hour atmosphere with convenient café seating and calm viewpoints.`,
        walkingEffort: a2?.wheelchairAccessible ? 'low' : 'moderate',
        isOutdoor: true,
        lat: a2?.lat,
        lng: a2?.lng,
        time: '04:45 PM',
        duration: '2 hrs',
        estimatedGroupCost: Math.round(perSlotCost * 0.9),
        costBreakdown: splitCostForGroup(Math.round(perSlotCost * 0.9), params.travelers),
        distanceFromPrevious: '4.1 km',
        travelTimeFromPrevious: '18 mins',
        category: a2?.category || 'culture',
        kidFriendly: a2?.kidFriendly ?? true,
        seniorFriendly: a2?.seniorFriendly ?? true,
        wheelchairAccessible: a2?.wheelchairAccessible ?? true,
      },
    ];

    if (!isGentle) {
      slots.push({
        slot: 'night',
        name: `${params.destination} Night Market & Dinner`,
        description: `Lively evening dining and local dessert tasting tailored to ${params.foodPreference || 'your group'}.`,
        whyThisPlace: `Vibrant evening food scene offering classic local specialties in one walkable hub.`,
        walkingEffort: 'moderate',
        isOutdoor: false,
        time: '08:00 PM',
        duration: '1.5 hrs',
        estimatedGroupCost: Math.round(perSlotCost * 0.9),
        costBreakdown: splitCostForGroup(Math.round(perSlotCost * 0.9), params.travelers),
        distanceFromPrevious: '2.2 km',
        travelTimeFromPrevious: '12 mins',
        category: 'food',
        kidFriendly: true,
        seniorFriendly: false,
        wheelchairAccessible: true,
      });
    }

    return {
      dayNumber: i + 1,
      title: `Day ${i + 1}: ${i === 0 ? 'Arrival & Landmarks' : i === daysCount - 1 ? 'Local Markets & Departure' : 'Culture, Flavors & Scenic Rest'}`,
      theme: i === 0 ? 'Signature First Impressions' : i === daysCount - 1 ? 'Artisan Keepsakes & Farewell' : 'Neighborhood Discovery',
      paceNote: hasSeniorsOrInfants
        ? 'Gentle pace with seated breaks and minimal stair climbs for seniors and young children.'
        : 'Balanced exploration pace with optimized route clustering.',
      planB: {
        title: `Rainy-Day Indoor Swap · Day ${i + 1}`,
        indoorSpot: `${seed.name} Heritage Museum, Covered Craft Pavilion & Traditional Tea Room`,
        description: `Keeps your group dry with sheltered cultural exhibits, indoor artisan demos, and warm local snacks.`,
        estimatedGroupCost: Math.round(perSlotCost * 1.4),
      },
      activities: slots,
    };
  });

  return {
    source: 'fallback',
    aiNotice: reason,
    bestTimeToVisit: seed.bestTime || 'October – March',
    travelPersonality: deriveTravelPersonality(params),
    localTips: [
      `Book monument tickets online ahead of time for ${params.destination}.`,
      hasSeniorsOrInfants
        ? 'Request ground-floor seating and carry hydration + compact sun hats for kids and seniors.'
        : 'Start outdoor sightseeing before 10:00 AM to beat midday crowds.',
      'Keep offline emergency contacts saved before heading into markets.',
    ],
    packingList: [
      'Breathable cotton layers & comfortable cushioned walking shoes',
      'Refillable water bottles & personal prescriptions',
      'Portable power bank & digital copies of IDs',
      ...(mult.infants > 0 ? ['Lightweight foldable stroller & baby snacks'] : []),
      ...(mult.seniorCount > 0 ? ['Joint support / folding walking stick & daily meds organizer'] : []),
    ],
    foodRecommendations: [
      {
        name: `${seed.name} Regional Thali / Tasting Platter`,
        dietaryNote: params.foodPreference || 'veg',
        estimatedGroupCost: Math.round(600 * mult.foodFactor),
        reason: 'Customizable spice levels suitable for every age group.',
      },
      {
        name: 'Fresh Seasonal Juice & Local Street Bakery',
        dietaryNote: 'All diets',
        estimatedGroupCost: Math.round(250 * mult.foodFactor),
        reason: 'Quick kid-friendly and senior-friendly refreshment stop.',
      },
    ],
    days,
  };
}

export async function generateItineraryAI(params, feedbackContext = []) {
  const weather = await getWeatherSnapshot(params.destination).catch(() => null);
  const cacheKey = `itinerary2:${JSON.stringify({
    d: params.destination,
    o: params.originCity,
    s: params.startDate,
    e: params.endDate,
    b: params.totalBudget,
    c: params.currency,
    st: params.travelStyle,
    v: params.vibe,
    tr: params.travelers,
    i: params.interests,
    f: params.foodPreference,
    tp: params.transportPreference,
    sp: params.specialNeeds,
  })}`;

  const cached = getCache(cacheKey);
  if (cached) {
    return enrichItineraryWithWeatherAndCoords({ ...cached, cached: true }, params, weather);
  }

  const ai = getAI();
  if (!ai) {
    const fb = buildSeededItineraryFallback(
      params,
      'GEMINI_API_KEY is not configured — showing curated destination itinerary.'
    );
    return enrichItineraryWithWeatherAndCoords(fb, params, weather);
  }

  const daysCount = computeTripDays(params.startDate, params.endDate);
  const mult = computeGroupMultipliers(params.travelers);
  const roomFit = calculateRoomFit(params.travelers);
  const hasVulnerableAges = mult.seniorCount > 0 || mult.infants > 0 || mult.kids3to12 > 0;

  const feedbackSummary =
    feedbackContext.length > 0
      ? `Recent user feedback on past itineraries (apply continuous learning): ${feedbackContext
          .slice(0, 5)
          .map((f) => `[${f.rating === 'up' ? 'Liked' : 'Disliked'}: ${f.comment || f.destination}]`)
          .join('; ')}`
      : '';

  const prompt = `Create a realistic, detailed, day-by-day travel itinerary from ${params.originCity} to ${params.destination} (${daysCount} days: ${params.startDate} to ${params.endDate}).

EXACT GROUP COMPOSITION (critical for pacing & pricing):
- Adults (age 13–59): ${mult.adultCount}
- Children (age 0–12): ${mult.childCount} (ages: ${(params.travelers.childAges || []).join(', ') || 'none'}; infants 0-2: ${mult.infants}, kids 3-12: ${mult.kids3to12})
- Senior citizens (60+): ${mult.seniorCount}
- Total guests: ${mult.totalHeadcount} (${roomFit.summary})

PREFERENCES & CONSTRAINTS:
- Total Budget: ${params.totalBudget} ${params.currency}
- Travel Style: ${params.travelStyle}
- Primary Trip Vibe: ${params.vibe || 'Balanced'}
- Transport Preference: ${params.transportPreference}
- Food Preference: ${params.foodPreference}
- Interests: ${(params.interests || []).join(', ') || 'Sightseeing, Food, Culture'}
- Special Needs: ${(params.specialNeeds || []).join(', ') || 'None'}
${feedbackSummary}

RULES:
1. All estimatedGroupCost values MUST be in ${params.currency} for the ENTIRE group (${mult.totalHeadcount} travelers, factoring children under 5 free, children 5-12 half fare, and senior discounts).
2. ${hasVulnerableAges ? 'Include more rest breaks, shaded/seated lunch spots, and avoid back-to-back strenuous walks because children or seniors are traveling.' : 'Balance energetic exploration with memorable local experiences.'}
3. Every day must include theme, morning/afternoon/evening slots (optional night slot), plus a rainy-day indoor Plan B (planB).
4. For each activity provide: walkingEffort ('low'|'moderate'|'high'), whyThisPlace (1 sentence), isOutdoor boolean, realistic distanceFromPrevious, travelTimeFromPrevious, lat, lng, and kidFriendly/seniorFriendly/wheelchairAccessible booleans.`;

  try {
    const response = await callWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are TravelGenie, a seasoned travel planner who optimizes itineraries for multi-generational groups, exact budgets, and zero-stress pacing.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bestTimeToVisit: { type: Type.STRING },
              localTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              packingList: { type: Type.ARRAY, items: { type: Type.STRING } },
              foodRecommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    dietaryNote: { type: Type.STRING },
                    estimatedGroupCost: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                },
              },
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dayNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    theme: { type: Type.STRING },
                    paceNote: { type: Type.STRING },
                    planB: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        indoorSpot: { type: Type.STRING },
                        description: { type: Type.STRING },
                        estimatedGroupCost: { type: Type.NUMBER },
                      },
                    },
                    activities: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          slot: { type: Type.STRING },
                          name: { type: Type.STRING },
                          description: { type: Type.STRING },
                          whyThisPlace: { type: Type.STRING },
                          walkingEffort: { type: Type.STRING },
                          isOutdoor: { type: Type.BOOLEAN },
                          lat: { type: Type.NUMBER },
                          lng: { type: Type.NUMBER },
                          time: { type: Type.STRING },
                          duration: { type: Type.STRING },
                          estimatedGroupCost: { type: Type.NUMBER },
                          distanceFromPrevious: { type: Type.STRING },
                          travelTimeFromPrevious: { type: Type.STRING },
                          category: { type: Type.STRING },
                          kidFriendly: { type: Type.BOOLEAN },
                          seniorFriendly: { type: Type.BOOLEAN },
                          wheelchairAccessible: { type: Type.BOOLEAN },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text || '{}').trim());
    const result = enrichItineraryWithWeatherAndCoords({ source: 'gemini', ...parsed }, params, weather);
    setCache(cacheKey, result, 1000 * 60 * 60);
    return result;
  } catch (err) {
    console.warn('[Gemini Itinerary] Falling back due to API error:', err.message);
    const fb = buildSeededItineraryFallback(
      params,
      `Live AI temporarily unavailable (${err.message}). Showing curated fallback itinerary.`
    );
    return enrichItineraryWithWeatherAndCoords(fb, params, weather);
  }
}

export async function refineItineraryAI({ trip, action, dayNumber }) {
  const days = (trip?.itinerary?.days || []).map((d) => ({
    ...d,
    activities: [...(d.activities || [])],
  }));
  const targetDayIdx = days.findIndex((d) => Number(d.dayNumber) === Number(dayNumber || 1));
  const ai = getAI();

  if (action === 'swap_rainy_day' && targetDayIdx !== -1) {
    const day = days[targetDayIdx];
    const planB = day.planB || {
      title: `Indoor Museum & Café Day`,
      indoorSpot: `${trip.destination} Heritage Museum & Covered Crafts Market`,
      description: 'Sheltered itinerary tailored to rainy weather.',
      estimatedGroupCost: 1200,
    };
    const updatedDay = {
      ...day,
      title: `${day.title.split('·')[0].trim()} · Rain Plan B`,
      paceNote: `Swapped outdoor stops to sheltered indoor venues (${planB.indoorSpot}).`,
      rainAlert: false,
      activities: (day.activities || []).map((act, idx) =>
        act.isOutdoor
          ? {
              ...act,
              name: idx === 0 ? planB.indoorSpot : `${trip.destination} Covered Market & Cozy Café`,
              description: planB.description,
              whyThisPlace: 'Rainy-day indoor alternative keeping your group comfortable and dry.',
              walkingEffort: 'low',
              isOutdoor: false,
              weatherWarning: '',
              wheelchairAccessible: true,
            }
          : { ...act, weatherWarning: '' }
      ),
    };
    days[targetDayIdx] = updatedDay;
    return { ...(trip.itinerary || {}), days };
  }

  if (ai && targetDayIdx !== -1) {
    try {
      const currentDay = days[targetDayIdx];
      const directiveMap = {
        regenerate_day: `Create a fresh, exciting replacement schedule for Day ${currentDay.dayNumber} in ${trip.destination} with different landmarks and food spots.`,
        cheaper: `Optimize Day ${currentDay.dayNumber} in ${trip.destination} to reduce estimatedGroupCost by ~35% using free parks, public promenades, and value local eateries.`,
        relaxed: `Make Day ${currentDay.dayNumber} in ${trip.destination} much more relaxed with low walkingEffort, extra café breaks, and senior/kid-friendly pacing.`,
        more_food: `Enrich Day ${currentDay.dayNumber} in ${trip.destination} with iconic local street food markets, heritage tea/coffee spots, and ${trip.foodPreference || 'regional'} tastings.`,
      };
      const directive = directiveMap[action] || directiveMap.regenerate_day;

      const response = await callWithRetry((model) =>
        ai.models.generateContent({
          model,
          contents: `${directive}
Trip Context: ${trip.destination}, ${trip.currency}, Travelers: ${JSON.stringify(trip.travelers)}.
Current Day JSON: ${JSON.stringify(currentDay)}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                dayNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                theme: { type: Type.STRING },
                paceNote: { type: Type.STRING },
                activities: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      slot: { type: Type.STRING },
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                      whyThisPlace: { type: Type.STRING },
                      walkingEffort: { type: Type.STRING },
                      isOutdoor: { type: Type.BOOLEAN },
                      time: { type: Type.STRING },
                      duration: { type: Type.STRING },
                      estimatedGroupCost: { type: Type.NUMBER },
                      distanceFromPrevious: { type: Type.STRING },
                      travelTimeFromPrevious: { type: Type.STRING },
                      category: { type: Type.STRING },
                      kidFriendly: { type: Type.BOOLEAN },
                      seniorFriendly: { type: Type.BOOLEAN },
                      wheelchairAccessible: { type: Type.BOOLEAN },
                    },
                  },
                },
              },
            },
          },
        })
      );

      const newDay = JSON.parse((response.text || '{}').trim());
      if (Array.isArray(newDay.activities) && newDay.activities.length > 0) {
        days[targetDayIdx] = {
          ...days[targetDayIdx],
          ...newDay,
          dayNumber: days[targetDayIdx].dayNumber,
          activities: newDay.activities.map((a, idx) => ({
            ...a,
            id: `ref-${days[targetDayIdx].dayNumber}-${idx}-${Date.now()}`,
            costBreakdown: splitCostForGroup(Number(a.estimatedGroupCost || 0), trip.travelers),
          })),
        };
        return { ...(trip.itinerary || {}), days };
      }
    } catch {
      // fall through to deterministic refinement
    }
  }

  // Deterministic refinement fallback so buttons always deliver instant value
  if (targetDayIdx !== -1) {
    const cur = days[targetDayIdx];
    let nextActivities = [...(cur.activities || [])];
    if (action === 'cheaper') {
      nextActivities = nextActivities.map((a) => {
        const discounted = Math.round(Number(a.estimatedGroupCost || 0) * 0.65);
        return {
          ...a,
          estimatedGroupCost: discounted,
          costBreakdown: splitCostForGroup(discounted, trip.travelers),
          whyThisPlace: `Budget-optimized option saving ~35% while keeping the essence of ${trip.destination}.`,
        };
      });
    } else if (action === 'relaxed') {
      nextActivities = nextActivities.slice(0, 3).map((a) => ({
        ...a,
        walkingEffort: 'low',
        seniorFriendly: true,
        kidFriendly: true,
        whyThisPlace: `Adjusted for an unhurried, low-effort pace with seated rest breaks.`,
      }));
    } else if (action === 'more_food') {
      nextActivities.push({
        id: `food-extra-${Date.now()}`,
        slot: 'evening',
        name: `${trip.destination} Local Street-Food & Dessert Walk`,
        description: `Sample regional ${trip.foodPreference || 'signature'} delicacies and artisan sweets.`,
        whyThisPlace: `Added to highlight authentic neighborhood culinary culture.`,
        walkingEffort: 'low',
        isOutdoor: false,
        time: '06:45 PM',
        duration: '1.5 hrs',
        estimatedGroupCost: 650,
        costBreakdown: splitCostForGroup(650, trip.travelers),
        distanceFromPrevious: '1.4 km',
        travelTimeFromPrevious: '8 mins',
        category: 'food',
        kidFriendly: true,
        seniorFriendly: true,
        wheelchairAccessible: true,
      });
    } else {
      nextActivities = nextActivities.map((a, i) => ({
        ...a,
        name: i === 0 ? `${trip.destination} Hidden Heritage Courtyard` : i === 1 ? `Artisan Quarter & Regional Café` : `${trip.destination} Scenic Evening Promenade`,
        whyThisPlace: `Refreshed stop offering a fresh angle on ${trip.destination}.`,
      }));
    }
    days[targetDayIdx] = {
      ...cur,
      paceNote:
        action === 'relaxed'
          ? 'Refined for unhurried, low-walking comfort.'
          : action === 'cheaper'
          ? 'Refined for smart savings without compromising highlights.'
          : cur.paceNote,
      activities: nextActivities,
    };
  }

  return { ...(trip.itinerary || {}), days };
}

export async function generatePackingListAI({ destination, startDate, endDate, travelers = {}, specialNeeds = [] }) {
  const weather = await getWeatherSnapshot(destination).catch(() => null);
  const mult = computeGroupMultipliers(travelers);
  const avgTemp = weather?.temperatureC ?? 26;
  const hasRain = (weather?.daily || []).some((d) => d.rainFlag);

  const items = [
    { id: 'pack-1', category: 'Documents & Money', label: 'Government ID / Passports & digital backup', essentialFor: 'Everyone', checked: false },
    { id: 'pack-2', category: 'Documents & Money', label: 'Hotel confirmations, tickets & emergency card', essentialFor: 'Everyone', checked: false },
    { id: 'pack-3', category: 'Health & Comfort', label: 'Refillable water bottles & hand sanitizer', essentialFor: 'Everyone', checked: false },
    { id: 'pack-4', category: 'Tech & Power', label: 'Power bank, universal plug adapter & charging cables', essentialFor: 'Everyone', checked: false },
    { id: 'pack-5', category: 'Clothing', label: avgTemp < 16 ? 'Layered warm fleece/jacket & thermal socks' : 'Breathable cotton outfits & comfortable walking shoes', essentialFor: 'Weather', checked: false },
  ];

  if (hasRain || (weather?.humidity ?? 50) > 75) {
    items.push({ id: 'pack-rain', category: 'Weather Gear', label: 'Compact windproof umbrellas & quick-dry rain ponchos', essentialFor: 'Rain Alert', checked: false });
  } else {
    items.push({ id: 'pack-sun', category: 'Weather Gear', label: 'UV sunglasses, SPF 50 sunscreen & sun hats', essentialFor: 'Sunny Weather', checked: false });
  }

  if (mult.infants > 0 || mult.kids3to12 > 0) {
    items.push({ id: 'pack-kids', category: 'Kids & Baby', label: mult.infants > 0 ? 'Foldable travel stroller, diapers & baby wipes' : 'Kids travel snacks, spare tee & coloring kit', essentialFor: 'Children', checked: false });
  }
  if (mult.seniorCount > 0) {
    items.push({ id: 'pack-senior', category: 'Senior Care', label: '7-day pill organizer, prescription copies & joint balm', essentialFor: 'Seniors', checked: false });
  }
  if ((specialNeeds || []).some((s) => s.toLowerCase().includes('wheelchair'))) {
    items.push({ id: 'pack-acc', category: 'Accessibility', label: 'Wheelchair cushion, rain cover & portable ramp info', essentialFor: 'Accessibility', checked: false });
  }

  const ai = getAI();
  if (!ai) {
    return { items, weatherSummary: weather ? `${weather.temperatureC}°C · ${weather.condition}` : 'Seasonal climate', source: 'smart-rules' };
  }

  try {
    const response = await callWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: `Generate 8 concise, practical packing checklist items for ${destination} (${startDate} to ${endDate}).
Forecast: ${weather ? `${weather.temperatureC}°C, ${weather.condition}, rain days: ${hasRain}` : 'Mild'}.
Travelers: ${mult.adultCount} adults, ${mult.childCount} children (infants: ${mult.infants}), ${mult.seniorCount} seniors.
Special Needs: ${(specialNeeds || []).join(', ') || 'None'}.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    label: { type: Type.STRING },
                    essentialFor: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      })
    );
    const parsed = JSON.parse((response.text || '{}').trim());
    if (Array.isArray(parsed.items) && parsed.items.length > 0) {
      return {
        items: parsed.items.map((it, idx) => ({
          id: `ai-pack-${idx + 1}`,
          category: it.category || 'Essentials',
          label: it.label,
          essentialFor: it.essentialFor || 'Group',
          checked: false,
        })),
        weatherSummary: weather ? `${weather.temperatureC}°C · ${weather.condition}` : 'Seasonal climate',
        source: 'gemini',
      };
    }
  } catch {
    // keep rules fallback
  }

  return { items, weatherSummary: weather ? `${weather.temperatureC}°C · ${weather.condition}` : 'Seasonal climate', source: 'smart-rules' };
}

export async function replaceActivityAI({ destination, dayNumber, slot, currentName, travelers, foodPreference, currency = 'INR', specialNeeds = [] }) {
  const ai = getAI();
  if (!ai) {
    return {
      slot,
      name: `${destination} Artisan Courtyard & Café`,
      description: `A calm alternative to ${currentName} suited for ${foodPreference || 'all'} dining and relaxed sightseeing.`,
      whyThisPlace: 'Selected for low crowd stress and easy seating.',
      walkingEffort: 'low',
      isOutdoor: false,
      time: slot === 'morning' ? '09:30 AM' : slot === 'afternoon' ? '02:00 PM' : '05:30 PM',
      duration: '1.5 hrs',
      estimatedGroupCost: 800,
      costBreakdown: splitCostForGroup(800, travelers),
      distanceFromPrevious: '2.1 km',
      travelTimeFromPrevious: '12 mins',
      category: 'hidden gems',
      kidFriendly: true,
      seniorFriendly: true,
      wheelchairAccessible: true,
    };
  }

  try {
    const response = await callWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: `Suggest ONE alternative ${slot} activity in ${destination} for Day ${dayNumber} to replace "${currentName}".
Travelers: ${travelers?.adults || 2} adults, ${travelers?.children || 0} children, ${travelers?.seniors || 0} seniors.
Food preference: ${foodPreference}. Special needs: ${(specialNeeds || []).join(', ') || 'None'}. Currency: ${currency}.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              slot: { type: Type.STRING },
              name: { type: Type.STRING },
              description: { type: Type.STRING },
              whyThisPlace: { type: Type.STRING },
              walkingEffort: { type: Type.STRING },
              isOutdoor: { type: Type.BOOLEAN },
              time: { type: Type.STRING },
              duration: { type: Type.STRING },
              estimatedGroupCost: { type: Type.NUMBER },
              distanceFromPrevious: { type: Type.STRING },
              travelTimeFromPrevious: { type: Type.STRING },
              category: { type: Type.STRING },
              kidFriendly: { type: Type.BOOLEAN },
              seniorFriendly: { type: Type.BOOLEAN },
              wheelchairAccessible: { type: Type.BOOLEAN },
            },
          },
        },
      })
    );
    const parsed = JSON.parse((response.text || '{}').trim());
    return {
      ...parsed,
      costBreakdown: splitCostForGroup(Number(parsed.estimatedGroupCost || 0), travelers),
    };
  } catch {
    return {
      slot,
      name: `${destination} Scenic Park & Local Heritage Stop`,
      description: `Relaxed alternative replacing ${currentName} with shaded seating and easy access.`,
      whyThisPlace: 'Calm fallback with shaded rest options.',
      walkingEffort: 'low',
      isOutdoor: true,
      time: slot === 'morning' ? '09:30 AM' : slot === 'afternoon' ? '02:00 PM' : '05:30 PM',
      duration: '1.5 hrs',
      estimatedGroupCost: 600,
      costBreakdown: splitCostForGroup(600, travelers),
      distanceFromPrevious: '2.0 km',
      travelTimeFromPrevious: '10 mins',
      category: 'parks',
      kidFriendly: true,
      seniorFriendly: true,
      wheelchairAccessible: true,
    };
  }
}

export async function optimizeBudgetAI(budgetData, tripContext) {
  const ai = getAI();
  const fallback = {
    source: 'fallback',
    suggestions: [
      {
        title: 'Bundle museum & monument passes',
        estimatedSavings: Math.round((budgetData.totalBudget || 50000) * 0.06),
        category: 'sightseeing',
        detail: 'Check family combo tickets and claim free child (<5 yrs) and senior citizen entry concessions.',
      },
      {
        title: 'Book family rooms with extra bed instead of separate rooms',
        estimatedSavings: Math.round((budgetData.totalBudget || 50000) * 0.09),
        category: 'accommodation',
        detail: 'Look for breakfast-included family suites near transit lines to cut morning meal and cab costs.',
      },
      {
        title: 'Mix local transit with shared cabs',
        estimatedSavings: Math.round((budgetData.totalBudget || 50000) * 0.05),
        category: 'localTransport',
        detail: 'Use metro or day-hire passes for cluster sightseeing days.',
      },
    ],
  };

  if (!ai) return fallback;

  try {
    const response = await callWithRetry((model) =>
      ai.models.generateContent({
        model,
        contents: `Analyze this travel budget and give 4 concrete cost-saving recommendations in ${budgetData.currency}:
Destination: ${tripContext?.destination || 'General'}
Travelers: ${JSON.stringify(tripContext?.travelers || {})}
Total Budget: ${budgetData.totalBudget} ${budgetData.currency}
Planned Categories: ${JSON.stringify(budgetData.categories)}
Actual Expenses So Far: ${JSON.stringify(budgetData.expenses || [])}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    estimatedSavings: { type: Type.NUMBER },
                    category: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      })
    );
    return { source: 'gemini', ...JSON.parse((response.text || '{}').trim()) };
  } catch {
    return fallback;
  }
}

export async function translateTextAI({ text, sourceLang = 'auto', targetLang = 'hi' }) {
  const cacheKey = `tr:${sourceLang}:${targetLang}:${text.slice(0, 200)}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const ai = getAI();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets for live translation.');
  }

  const response = await callWithRetry((model) =>
    ai.models.generateContent({
      model,
      contents: `Translate the following travel text from ${sourceLang === 'auto' ? 'auto-detected language' : sourceLang} to ${targetLang}.
Provide natural, polite phrasing suitable for travelers.
Text: """${text}"""`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING },
            pronunciation: { type: Type.STRING },
            usageNote: { type: Type.STRING },
          },
        },
      },
    })
  );

  const result = JSON.parse((response.text || '{}').trim());
  setCache(cacheKey, result, 1000 * 60 * 60 * 6);
  return result;
}

export async function streamChatAI({ message, history = [], userContext = {}, onChunk, onToolCall }) {
  const ai = getAI();
  if (!ai) {
    const fallbackMsg =
      'Gemini API key is not set yet. I can still guide you through TravelGenie: use Trip Planner to generate age-aware itineraries, Budget Planner to track group spending, Sightseeing for Leaflet maps, and Emergency Guide for local helplines.';
    onChunk(fallbackMsg);
    return fallbackMsg;
  }

  const functionDeclarations = [
    {
      name: 'add_activity_to_trip',
      description: 'Adds a recommended attraction, restaurant, or activity to a specific day in the user active trip.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          placeName: { type: Type.STRING, description: 'Name of the place or activity to add' },
          dayNumber: { type: Type.INTEGER, description: 'Day number (1, 2, 3...)' },
          slot: { type: Type.STRING, description: 'morning, afternoon, evening, or night' },
          category: { type: Type.STRING, description: 'sightseeing, food, temple, park, or shopping' },
        },
        required: ['placeName', 'dayNumber'],
      },
    },
    {
      name: 'move_activity_day',
      description: 'Moves an existing activity in the user active itinerary from one day to another day (e.g., move Charminar to day 2).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          activityName: { type: Type.STRING, description: 'Partial or full name of the activity to move' },
          toDay: { type: Type.INTEGER, description: 'Target day number' },
        },
        required: ['activityName', 'toDay'],
      },
    },
    {
      name: 'update_trip_budget',
      description: 'Adjusts the active trip budget by a percentage change (e.g., -10 for reducing by 10%) or sets a new total budget amount.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          percentChange: { type: Type.NUMBER, description: 'Percentage delta such as -10 or +15' },
          newTotalBudget: { type: Type.NUMBER, description: 'Explicit new total budget if specified' },
        },
      },
    },
    {
      name: 'get_budget_summary',
      description: 'Retrieves the user current trip budget summary, planned vs spent totals, and remaining balance.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          detailLevel: { type: Type.STRING, description: 'summary or full' },
        },
      },
    },
    {
      name: 'navigate_to_module',
      description: 'Navigates the user interface to a specific TravelGenie module such as /planner, /budget, /hotels, /places, /translator, /emergency, or /dashboard.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          route: { type: Type.STRING, description: 'Target route path starting with /' },
        },
        required: ['route'],
      },
    },
  ];

  const systemInstruction = `You are TravelGenie Assistant, a warm, concise, expert travel concierge inside the TravelGenie web app.
User Context:
- Name: ${userContext.userName || 'Traveler'}
- Active Trip: ${userContext.activeTripSummary || 'No active trip selected yet'}
- Budget Summary: ${userContext.budgetSummary || 'Not configured yet'}
- Dietary Preference: ${userContext.dietaryPreference || 'Any'}
- Mobility Needs: ${(userContext.mobilityNeeds || []).join(', ') || 'None'}

Help with travel questions, local tips, pacing for kids/seniors, how to use TravelGenie modules, and invoke tools when the user asks to add or move an activity, adjust budget, check their budget, or open a page.`;

  const formattedHistory = history
    .filter((m) => m.text && (m.role === 'user' || m.role === 'model'))
    .slice(-10)
    .map((m) => ({ role: m.role, parts: [{ text: m.text }] }));

  const chat = ai.chats.create({
    model: PRIMARY_MODEL,
    history: formattedHistory,
    config: {
      systemInstruction,
      tools: [{ functionDeclarations }],
    },
  });

  let fullText = '';
  const stream = await chat.sendMessageStream({ message });
  for await (const chunk of stream) {
    if (chunk.functionCalls && chunk.functionCalls.length > 0) {
      for (const fc of chunk.functionCalls) {
        const toolResult = await onToolCall(fc.name, fc.args || {});
        const followUp = await chat.sendMessageStream({
          message: `Tool ${fc.name} executed with result: ${JSON.stringify(toolResult)}. Confirm clearly to the user.`,
        });
        for await (const fChunk of followUp) {
          if (fChunk.text) {
            fullText += fChunk.text;
            onChunk(fChunk.text);
          }
        }
      }
    } else if (chunk.text) {
      fullText += chunk.text;
      onChunk(chunk.text);
    }
  }
  return fullText;
}
