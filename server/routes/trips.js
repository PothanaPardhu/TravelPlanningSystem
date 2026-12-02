import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody, AppError } from '../middleware/errorHandler.js';
import { buildAutoBudgetFromTrip } from '../utils/pricing.js';

const router = Router();

const tripSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2).max(120).optional(),
  originCity: z.string().min(2).max(80),
  destination: z.string().min(2).max(80),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  totalBudget: z.number().positive(),
  currency: z.string().min(2).max(10).default('INR'),
  travelStyle: z.enum(['Budget', 'Comfort', 'Luxury']).default('Comfort'),
  vibe: z.string().max(40).optional(),
  transportPreference: z.string().default('flight'),
  foodPreference: z.string().default('veg'),
  interests: z.array(z.string()).default([]),
  specialNeeds: z.array(z.string()).default([]),
  travelers: z.object({
    adults: z.number().int().min(0).max(30),
    children: z.number().int().min(0).max(30),
    childAges: z.array(z.number().int().min(0).max(12)).default([]),
    seniors: z.number().int().min(0).max(30),
  }),
  itinerary: z.any().optional(),
  travelPersonality: z.any().optional(),
  packingChecklist: z.array(z.any()).optional(),
  documentsChecklist: z.array(z.any()).optional(),
  completedStopIds: z.array(z.string()).optional(),
});

const feedbackSchema = z.object({
  tripId: z.string().optional(),
  destination: z.string().optional(),
  rating: z.enum(['up', 'down']),
  comment: z.string().max(600).default(''),
});

// Public shared trip link
router.get(
  '/shared/:shareId',
  asyncHandler(async (req, res) => {
    const trip = await db.getTripByShareId(req.params.shareId);
    if (!trip) {
      throw new AppError('Shared trip not found.', 404, 'NOT_FOUND');
    }
    res.json({ trip });
  })
);

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const trips = await db.listTripsByUser(req.user.id);
    res.json({ trips });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const trip = await db.getTripById(req.params.id);
    if (!trip || (trip.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Trip not found.', 404, 'NOT_FOUND');
    }
    res.json({ trip });
  })
);

router.post(
  '/',
  requireAuth,
  validateBody(tripSchema),
  asyncHandler(async (req, res) => {
    const data = req.validatedBody;
    const totalCount =
      Number(data.travelers.adults) +
      Number(data.travelers.children) +
      Number(data.travelers.seniors);
    if (totalCount < 1) {
      throw new AppError('At least 1 traveler is required.', 400);
    }
    if (new Date(data.endDate) < new Date(data.startDate)) {
      throw new AppError('End date must be on or after start date.', 400);
    }

    const saved = await db.saveTrip({
      ...data,
      title: data.title || `${data.destination} Trip`,
      userId: req.user.id,
    });

    // Ensure a matching budget exists for this trip
    const existingBudget = await db.getBudgetByTrip(saved.id, req.user.id);
    if (!existingBudget) {
      const autoBudget = buildAutoBudgetFromTrip(saved);
      await db.saveBudget({ ...autoBudget, userId: req.user.id });
    }

    res.status(201).json({ trip: saved });
  })
);

router.put(
  '/:id',
  requireAuth,
  validateBody(tripSchema.omit({ id: true }).partial()),
  asyncHandler(async (req, res) => {
    const existing = await db.getTripById(req.params.id);
    if (!existing || (existing.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Trip not found.', 404, 'NOT_FOUND');
    }
    const merged = {
      ...existing,
      ...req.validatedBody,
      id: existing.id,
      userId: existing.userId,
      shareId: existing.shareId,
      createdAt: existing.createdAt,
    };
    if (new Date(merged.endDate) < new Date(merged.startDate)) {
      throw new AppError('End date must be on or after start date.', 400);
    }
    const updated = await db.saveTrip(merged);
    res.json({ trip: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await db.getTripById(req.params.id);
    if (!existing || (existing.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Trip not found.', 404, 'NOT_FOUND');
    }
    await db.deleteTrip(existing.id);
    res.json({ ok: true });
  })
);

router.post(
  '/feedback',
  requireAuth,
  validateBody(feedbackSchema),
  asyncHandler(async (req, res) => {
    const record = await db.addFeedback({
      userId: req.user.id,
      userEmail: req.user.email,
      userName: req.user.name,
      ...req.validatedBody,
    });
    res.status(201).json({ feedback: record });
  })
);

export default router;
