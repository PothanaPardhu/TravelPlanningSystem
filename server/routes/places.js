import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import {
  getSightseeingPlaces,
  getLocalEssentials,
  getRouteBetweenStops,
  getWeatherSnapshot,
  getDestinationDetail,
} from '../services/placesService.js';
import { convertCurrencyLive } from '../services/externalFreeApis.js';

const router = Router();

router.get(
  '/catalog-destinations',
  asyncHandler(async (_req, res) => {
    const catalog = await db.getCatalog();
    res.json({ destinations: catalog.destinations || [] });
  })
);

router.get(
  '/destination-detail',
  asyncHandler(async (req, res) => {
    const destination = String(req.query.destination || 'Goa').trim();
    const catalog = await db.getCatalog();
    const detail = await getDestinationDetail(destination, catalog.destinations || []);
    res.json({ detail });
  })
);

router.get(
  '/currency',
  asyncHandler(async (req, res) => {
    const from = String(req.query.from || 'INR').toUpperCase();
    const to = String(req.query.to || 'USD').toUpperCase();
    const amount = Number(req.query.amount || 1000);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new AppError('Valid non-negative amount is required.', 400);
    }
    const result = await convertCurrencyLive({ from, to, amount });
    res.json(result);
  })
);

router.get(
  '/weather',
  requireAuth,
  asyncHandler(async (req, res) => {
    const destination = String(req.query.destination || 'Goa');
    const weather = await getWeatherSnapshot(destination);
    res.json({ weather });
  })
);

router.get(
  '/sightseeing',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('places');
    const destination = String(req.query.destination || 'Jaipur');
    const catalog = await db.getCatalog();
    const result = await getSightseeingPlaces(destination, catalog.attractions || []);
    res.json(result);
  })
);

router.get(
  '/local',
  requireAuth,
  asyncHandler(async (req, res) => {
    const destination = String(req.query.destination || 'Jaipur');
    const type = String(req.query.type || 'restaurant');
    const wheelchair = req.query.wheelchair === 'true';
    const places = await getLocalEssentials(destination, type, wheelchair);
    res.json({ places });
  })
);

router.post(
  '/route',
  requireAuth,
  asyncHandler(async (req, res) => {
    const waypoints = req.body?.waypoints;
    if (!Array.isArray(waypoints)) {
      throw new AppError('waypoints array is required.', 400);
    }
    const validWaypoints = waypoints
      .filter((w) => w && Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lng)))
      .map((w) => ({ lat: Number(w.lat), lng: Number(w.lng) }));
    const route = await getRouteBetweenStops(validWaypoints);
    res.json({ route });
  })
);

router.get(
  '/saved',
  requireAuth,
  asyncHandler(async (req, res) => {
    const saved = await db.listSavedItems(req.user.id, 'place');
    res.json({ saved });
  })
);

router.post(
  '/save',
  requireAuth,
  asyncHandler(async (req, res) => {
    const place = req.body?.place;
    if (!place || (!place.id && !place.name)) {
      throw new AppError('Valid place details are required.', 400);
    }
    const result = await db.toggleSavedItem(req.user.id, 'place', place);
    res.json(result);
  })
);

router.post(
  '/add-to-trip',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { tripId, dayNumber = 1, slot = 'afternoon', place } = req.body || {};
    if (!tripId || !place?.name) {
      throw new AppError('tripId and place.name are required.', 400);
    }
    const trip = await db.getTripById(tripId);
    if (!trip || trip.userId !== req.user.id) {
      throw new AppError('Trip not found.', 404);
    }
    const days = (trip.itinerary?.days || []).map((d) => ({
      ...d,
      activities: [...(d.activities || [])],
    }));
    let dayObj = days.find((d) => Number(d.dayNumber) === Number(dayNumber));
    if (!dayObj) {
      dayObj = { dayNumber: Number(dayNumber), title: `Day ${dayNumber}`, paceNote: '', activities: [] };
      days.push(dayObj);
    }
    dayObj.activities.push({
      slot,
      name: place.name,
      description: place.description || `Added from Sightseeing (${place.category || 'attraction'})`,
      time: slot === 'morning' ? '10:00 AM' : slot === 'evening' ? '05:00 PM' : '02:30 PM',
      duration: place.duration || '1.5 hrs',
      estimatedGroupCost: place.entryFee?.adult ? place.entryFee.adult * 2 : 0,
      distanceFromPrevious: '3.0 km',
      travelTimeFromPrevious: '15 mins',
      category: place.category || 'sightseeing',
      kidFriendly: place.kidFriendly ?? true,
      seniorFriendly: place.seniorFriendly ?? true,
      wheelchairAccessible: place.wheelchairAccessible ?? false,
      lat: place.lat,
      lng: place.lng,
    });
    days.sort((a, b) => a.dayNumber - b.dayNumber);
    const updated = await db.saveTrip({
      ...trip,
      itinerary: { ...(trip.itinerary || {}), days },
    });
    res.json({ trip: updated });
  })
);

export default router;
