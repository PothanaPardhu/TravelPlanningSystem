import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody, AppError } from '../middleware/errorHandler.js';
import {
  generateItineraryAI,
  replaceActivityAI,
  refineItineraryAI,
  generatePackingListAI,
} from '../services/geminiService.js';

const router = Router();

const generateSchema = z.object({
  originCity: z.string().min(2),
  destination: z.string().min(2),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  totalBudget: z.number().positive(),
  currency: z.string().default('INR'),
  travelStyle: z.enum(['Budget', 'Comfort', 'Luxury']).default('Comfort'),
  vibe: z.string().optional(),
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
});

const replaceSchema = z.object({
  destination: z.string().min(2),
  dayNumber: z.number().int().min(1),
  slot: z.string().min(2),
  currentName: z.string().min(1),
  travelers: z.any().optional(),
  foodPreference: z.string().optional(),
  currency: z.string().optional(),
  specialNeeds: z.array(z.string()).optional(),
});

const refineSchema = z.object({
  tripId: z.string().optional(),
  action: z.enum(['regenerate_day', 'cheaper', 'relaxed', 'more_food', 'swap_rainy_day']),
  dayNumber: z.number().int().min(1).default(1),
  trip: z.any().optional(),
});

const packingSchema = z.object({
  destination: z.string().min(2),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  travelers: z.any().optional(),
  specialNeeds: z.array(z.string()).optional(),
});

function validateTripInputs(params) {
  const totalMembers =
    Number(params.travelers.adults) +
    Number(params.travelers.children) +
    Number(params.travelers.seniors);
  if (totalMembers < 1) {
    throw new AppError('At least 1 traveler (adult, child, or senior) is required.', 400);
  }
  if (new Date(params.endDate) < new Date(params.startDate)) {
    throw new AppError('End date must be on or after start date.', 400);
  }
}

router.post(
  '/generate',
  requireAuth,
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const params = req.validatedBody;
    validateTripInputs(params);

    await db.trackModuleHit('planner');
    const feedbackHistory = await db.listFeedback(req.user.id);
    const itinerary = await generateItineraryAI(params, feedbackHistory);
    res.json({ itinerary });
  })
);

router.post(
  '/stream',
  requireAuth,
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const params = req.validatedBody;
    validateTripInputs(params);

    await db.trackModuleHit('planner');
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (payload) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      sendEvent({ stage: 'starting', progress: 15, message: `Checking weather & routes for ${params.destination}...` });
      const feedbackHistory = await db.listFeedback(req.user.id);
      sendEvent({ stage: 'composing', progress: 35, message: 'Tailoring age-aware pacing and rainy-day Plan B...' });

      const itinerary = await generateItineraryAI(params, feedbackHistory);
      const days = itinerary.days || [];
      for (let i = 0; i < days.length; i += 1) {
        const pct = Math.round(45 + ((i + 1) / Math.max(1, days.length)) * 50);
        sendEvent({
          stage: 'day',
          progress: pct,
          dayIndex: i,
          totalDays: days.length,
          day: days[i],
        });
        await new Promise((r) => setTimeout(r, 120));
      }

      sendEvent({ stage: 'complete', progress: 100, itinerary });
      res.end();
    } catch (err) {
      sendEvent({ stage: 'error', error: err.message || 'Streaming itinerary failed' });
      res.end();
    }
  })
);

router.post(
  '/refine',
  requireAuth,
  validateBody(refineSchema),
  asyncHandler(async (req, res) => {
    const { tripId, action, dayNumber, trip: inlineTrip } = req.validatedBody;
    let targetTrip = inlineTrip;
    if (tripId) {
      const dbTrip = await db.getTripById(tripId);
      if (!dbTrip || (dbTrip.userId !== req.user.id && req.user.role !== 'admin')) {
        throw new AppError('Trip not found.', 404);
      }
      targetTrip = dbTrip;
    }
    if (!targetTrip || !targetTrip.itinerary?.days) {
      throw new AppError('Valid trip itinerary is required to refine.', 400);
    }

    const updatedItinerary = await refineItineraryAI({ trip: targetTrip, action, dayNumber });
    let savedTrip = null;
    if (tripId && targetTrip.id) {
      savedTrip = await db.saveTrip({
        ...targetTrip,
        itinerary: updatedItinerary,
      });
    }
    res.json({ itinerary: updatedItinerary, trip: savedTrip });
  })
);

router.post(
  '/packing-list',
  requireAuth,
  validateBody(packingSchema),
  asyncHandler(async (req, res) => {
    const result = await generatePackingListAI(req.validatedBody);
    res.json(result);
  })
);

router.post(
  '/replace-activity',
  requireAuth,
  validateBody(replaceSchema),
  asyncHandler(async (req, res) => {
    const activity = await replaceActivityAI(req.validatedBody);
    res.json({ activity });
  })
);

export default router;
