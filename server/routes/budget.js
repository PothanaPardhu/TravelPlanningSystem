import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody, AppError } from '../middleware/errorHandler.js';
import { buildAutoBudgetFromTrip } from '../utils/pricing.js';
import { optimizeBudgetAI } from '../services/geminiService.js';

const router = Router();

const categoriesSchema = z.object({
  accommodation: z.number().min(0),
  transport: z.number().min(0),
  food: z.number().min(0),
  sightseeing: z.number().min(0),
  localTransport: z.number().min(0),
  shopping: z.number().min(0),
  emergencyBuffer: z.number().min(0),
  others: z.number().min(0),
});

const expenseSchema = z.object({
  title: z.string().min(1).max(120),
  category: z.enum([
    'accommodation',
    'transport',
    'food',
    'sightseeing',
    'localTransport',
    'shopping',
    'emergencyBuffer',
    'others',
  ]),
  amount: z.number().positive(),
  date: z.string().optional(),
  note: z.string().max(200).optional(),
  paidBy: z.string().max(60).optional(),
  splitBetween: z.array(z.string().max(60)).max(20).optional(),
  receiptImage: z
    .string()
    .max(700000)
    .refine((v) => !v || v.startsWith('data:image/'), { message: 'Receipt must be an image data URL' })
    .optional(),
});

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('budget');
    const budgets = await db.listBudgetsByUser(req.user.id);
    const trips = await db.listTripsByUser(req.user.id);
    res.json({ budgets, trips });
  })
);

router.get(
  '/:tripId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const trip = await db.getTripById(req.params.tripId);
    if (!trip || (trip.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Trip not found.', 404, 'NOT_FOUND');
    }
    let budget = await db.getBudgetByTrip(trip.id, req.user.id);
    if (!budget) {
      budget = await db.saveBudget({ ...buildAutoBudgetFromTrip(trip), userId: req.user.id });
    }
    res.json({ budget, trip });
  })
);

router.put(
  '/:tripId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const trip = await db.getTripById(req.params.tripId);
    if (!trip || (trip.userId !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Trip not found.', 404, 'NOT_FOUND');
    }
    let budget = await db.getBudgetByTrip(trip.id, req.user.id);
    if (!budget) {
      budget = buildAutoBudgetFromTrip(trip);
    }
    const parsedCats = req.body.categories ? categoriesSchema.safeParse(req.body.categories) : null;
    if (parsedCats && !parsedCats.success) {
      throw new AppError('Invalid budget category amounts.', 400);
    }
    let nextTotalBudget = budget.totalBudget;
    if (req.body.totalBudget !== undefined) {
      const n = Number(req.body.totalBudget);
      if (!Number.isFinite(n) || n <= 0) {
        throw new AppError('totalBudget must be a positive number.', 400);
      }
      nextTotalBudget = n;
    }
    const updated = await db.saveBudget({
      ...budget,
      userId: req.user.id,
      totalBudget: nextTotalBudget,
      categories: parsedCats ? parsedCats.data : budget.categories,
    });
    res.json({ budget: updated });
  })
);

router.post(
  '/:tripId/expenses',
  requireAuth,
  validateBody(expenseSchema),
  asyncHandler(async (req, res) => {
    const trip = await db.getTripById(req.params.tripId);
    if (!trip || trip.userId !== req.user.id) {
      throw new AppError('Trip not found.', 404);
    }
    let budget = await db.getBudgetByTrip(trip.id, req.user.id);
    if (!budget) {
      budget = buildAutoBudgetFromTrip(trip);
    }
    const entry = {
      id: db.createId('exp'),
      ...req.validatedBody,
      date: req.validatedBody.date || new Date().toISOString().slice(0, 10),
    };
    budget.expenses = [entry, ...(budget.expenses || [])];
    const saved = await db.saveBudget({ ...budget, userId: req.user.id });
    res.status(201).json({ budget: saved, expense: entry });
  })
);

router.put(
  '/:tripId/expenses/:expenseId',
  requireAuth,
  validateBody(expenseSchema),
  asyncHandler(async (req, res) => {
    const budget = await db.getBudgetByTrip(req.params.tripId, req.user.id);
    if (!budget) throw new AppError('Budget not found.', 404);
    budget.expenses = (budget.expenses || []).map((e) =>
      e.id === req.params.expenseId ? { ...e, ...req.validatedBody } : e
    );
    const saved = await db.saveBudget(budget);
    res.json({ budget: saved });
  })
);

router.delete(
  '/:tripId/expenses/:expenseId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const budget = await db.getBudgetByTrip(req.params.tripId, req.user.id);
    if (!budget) throw new AppError('Budget not found.', 404);
    budget.expenses = (budget.expenses || []).filter((e) => e.id !== req.params.expenseId);
    const saved = await db.saveBudget(budget);
    res.json({ budget: saved });
  })
);

router.post(
  '/:tripId/optimize',
  requireAuth,
  asyncHandler(async (req, res) => {
    const trip = await db.getTripById(req.params.tripId);
    if (!trip || trip.userId !== req.user.id) {
      throw new AppError('Trip not found.', 404);
    }
    let budget = await db.getBudgetByTrip(trip.id, req.user.id);
    if (!budget) {
      budget = buildAutoBudgetFromTrip(trip);
    }
    const result = await optimizeBudgetAI(budget, trip);
    res.json(result);
  })
);

export default router;
