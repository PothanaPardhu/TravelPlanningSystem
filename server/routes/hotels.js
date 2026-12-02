import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getHotelsForDestination } from '../services/placesService.js';
import { calculateRoomFit } from '../utils/pricing.js';

const router = Router();

router.get(
  '/search',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('hotels');
    const destination = String(req.query.destination || 'Goa');
    const currency = String(req.query.currency || req.user.currency || 'INR');
    const nights = Math.max(1, Number(req.query.nights || 3));
    const adults = Number(req.query.adults ?? req.user.defaultTravelers?.adults ?? 2);
    const children = Number(req.query.children ?? req.user.defaultTravelers?.children ?? 0);
    const seniors = Number(req.query.seniors ?? req.user.defaultTravelers?.seniors ?? 0);
    const childAges = req.query.childAges
      ? String(req.query.childAges)
          .split(',')
          .map((n) => Number(n))
          .filter((n) => !Number.isNaN(n))
      : req.user.defaultTravelers?.childAges || [];

    const roomFit = calculateRoomFit({ adults, children, childAges, seniors });
    const catalog = await db.getCatalog();
    const { geo, hotels } = await getHotelsForDestination({
      destination,
      currency,
      catalogHotels: catalog.hotels || [],
    });

    const enriched = hotels.map((h) => ({
      ...h,
      roomsNeeded: roomFit.roomsNeeded,
      extraBedCount: roomFit.extraBedCount,
      nights,
      totalStayCost: Math.round(h.pricePerNight * roomFit.roomsNeeded * nights),
    }));

    res.json({ geo, roomFit, hotels: enriched });
  })
);

router.get(
  '/saved',
  requireAuth,
  asyncHandler(async (req, res) => {
    const items = await db.listSavedItems(req.user.id, 'hotel');
    res.json({ saved: items });
  })
);

router.post(
  '/save',
  requireAuth,
  asyncHandler(async (req, res) => {
    const hotel = req.body?.hotel;
    if (!hotel || (!hotel.id && !hotel.name)) {
      throw new AppError('Valid hotel details are required.', 400);
    }
    const result = await db.toggleSavedItem(req.user.id, 'hotel', hotel);
    res.json(result);
  })
);

export default router;
