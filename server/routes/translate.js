import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody } from '../middleware/errorHandler.js';
import { translateTextAI } from '../services/geminiService.js';
import { SUPPORTED_LANGUAGES, TRAVEL_PHRASEBOOK } from '../data/seedData.js';

const router = Router();

const translateSchema = z.object({
  text: z.string().min(1).max(2000),
  sourceLang: z.string().default('auto'),
  targetLang: z.string().min(2),
});

router.get(
  '/meta',
  requireAuth,
  asyncHandler(async (req, res) => {
    const langCode = String(req.query.lang || 'hi');
    const phrases = TRAVEL_PHRASEBOOK[langCode] || TRAVEL_PHRASEBOOK.hi;
    res.json({
      languages: SUPPORTED_LANGUAGES,
      phrases,
      favorites: req.user.favoritePhrases || [],
    });
  })
);

router.post(
  '/',
  requireAuth,
  validateBody(translateSchema),
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('translator');
    const result = await translateTextAI(req.validatedBody);
    res.json(result);
  })
);

const favoriteSchema = z.object({
  phrase: z.object({
    local: z.string().min(1),
    en: z.string().min(1),
    category: z.string().optional(),
    pronunciation: z.string().optional(),
  }),
});

router.post(
  '/favorites',
  requireAuth,
  validateBody(favoriteSchema),
  asyncHandler(async (req, res) => {
    const { phrase } = req.validatedBody;
    const current = req.user.favoritePhrases || [];
    const exists = current.some((p) => p.local === phrase.local && p.en === phrase.en);
    const updated = exists
      ? current.filter((p) => !(p.local === phrase.local && p.en === phrase.en))
      : [{ id: db.createId('phr'), ...phrase }, ...current];
    await db.updateUser(req.user.id, { favoritePhrases: updated });
    res.json({ favorites: updated, saved: !exists });
  })
);

export default router;
