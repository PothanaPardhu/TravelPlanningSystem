import { CURRENCY_RATES_FROM_INR } from '../data/seedData.js';

export function convertFromINR(amountInr, currency = 'INR') {
  const rate = CURRENCY_RATES_FROM_INR[currency] || 1;
  return Math.round(amountInr * rate);
}

export function convertToINR(amount, currency = 'INR') {
  const rate = CURRENCY_RATES_FROM_INR[currency] || 1;
  return rate > 0 ? amount / rate : amount;
}

/**
 * Computes exact room count from group composition:
 * Max 2 adults (or seniors) + 1 child per room, with extra bed consideration for additional children.
 */
export function calculateRoomFit({ adults = 2, children = 0, childAges = [], seniors = 0 }) {
  const actualAdults = Math.max(0, Number(adults));
  const actualSeniors = Math.max(0, Number(seniors));
  const adultEquiv = Math.max(1, actualAdults + actualSeniors);
  const kids = Math.max(0, Number(children));
  const roomsForAdults = Math.ceil(adultEquiv / 2);
  // Each room holds up to 1 child comfortably with 2 adults; extra children require extra room or extra bed
  const remainingKidsAfterBase = Math.max(0, kids - roomsForAdults);
  const extraBedCount = remainingKidsAfterBase > 0 ? Math.min(roomsForAdults, remainingKidsAfterBase) : 0;
  const extraRoomsNeeded = Math.max(0, Math.ceil((remainingKidsAfterBase - extraBedCount) / 2));
  const roomsNeeded = Math.max(1, roomsForAdults + extraRoomsNeeded);

  const infants = (childAges || []).filter((a) => Number(a) <= 2).length;
  const olderKids = Math.max(0, kids - infants);

  return {
    roomsNeeded,
    extraBedCount,
    totalGuests: actualAdults + actualSeniors + kids,
    infants,
    olderKids,
    adults: actualAdults,
    seniors: actualSeniors,
    summary:
      extraBedCount > 0
        ? `${roomsNeeded} room${roomsNeeded > 1 ? 's' : ''} + ${extraBedCount} extra bed${extraBedCount > 1 ? 's' : ''}`
        : `${roomsNeeded} room${roomsNeeded > 1 ? 's' : ''} recommended`,
  };
}

/**
 * Computes age-weighted traveler multiplier:
 * - Adults (13-59): 1.0
 * - Children 0-2 (infants): 0.15 (free transport/entry, minor food/essentials)
 * - Children 3-12: 0.5 (half fare / child meals)
 * - Seniors (60+): 0.85 (senior discounts on transit/entry)
 */
export function computeGroupMultipliers({ adults = 2, children = 0, childAges = [], seniors = 0 }) {
  const adultCount = Math.max(0, Number(adults));
  const seniorCount = Math.max(0, Number(seniors));
  const childCount = Math.max(0, Number(children));

  let infants = 0;
  let kids3to12 = 0;
  for (let i = 0; i < childCount; i += 1) {
    const age = childAges?.[i] !== undefined ? Number(childAges[i]) : 7;
    if (age <= 2) infants += 1;
    else kids3to12 += 1;
  }

  const transportFactor = adultCount * 1.0 + seniorCount * 0.8 + kids3to12 * 0.5 + infants * 0.05;
  const entryFactor = adultCount * 1.0 + seniorCount * 0.65 + kids3to12 * 0.4 + infants * 0;
  const foodFactor = adultCount * 1.0 + seniorCount * 0.9 + kids3to12 * 0.6 + infants * 0.2;
  const totalHeadcount = Math.max(1, adultCount + seniorCount + childCount);

  return {
    adultCount,
    seniorCount,
    childCount,
    infants,
    kids3to12,
    totalHeadcount,
    transportFactor: Math.max(1, Number(transportFactor.toFixed(2))),
    entryFactor: Math.max(0.5, Number(entryFactor.toFixed(2))),
    foodFactor: Math.max(1, Number(foodFactor.toFixed(2))),
  };
}

export function computeTripDays(startDate, endDate) {
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 3;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, Math.min(21, diff));
}

export function buildAutoBudgetFromTrip(trip) {
  const totalBudget = Math.max(1000, Number(trip.totalBudget || 50000));
  const currency = trip.currency || 'INR';
  const days = computeTripDays(trip.startDate, trip.endDate);
  const travelers = trip.travelers || { adults: 2, children: 0, childAges: [], seniors: 0 };
  const mult = computeGroupMultipliers(travelers);
  const roomFit = calculateRoomFit(travelers);

  const weights = {
    accommodation: trip.travelStyle === 'Luxury' ? 0.34 : trip.travelStyle === 'Budget' ? 0.26 : 0.3,
    transport: trip.transportPreference === 'flight' ? 0.24 : 0.16,
    food: 0.18,
    sightseeing: 0.12,
    localTransport: 0.07,
    shopping: 0.06,
    emergencyBuffer: 0.06,
    others: 0.03,
  };

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);
  const categories = {};
  for (const [k, w] of Object.entries(weights)) {
    categories[k] = Math.round((totalBudget * w) / weightSum);
  }

  return {
    tripId: trip.id,
    currency,
    totalBudget,
    days,
    roomFit,
    groupBreakdown: mult,
    perPersonAvg: Math.round(totalBudget / mult.totalHeadcount),
    categories,
    expenses: [],
  };
}
