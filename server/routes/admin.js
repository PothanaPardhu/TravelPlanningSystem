import { Router } from 'express';
import { db, getDbMode } from '../db/store.js';
import { requireAuth, requireAdmin, sanitizeUser } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getCacheStats, clearCache } from '../services/cache.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [users, trips, feedback, catalog, settings] = await Promise.all([
      db.listUsers(),
      db.listAllTrips(),
      db.listFeedback(),
      db.getCatalog(),
      db.getSettings(),
    ]);

    const destCounts = {};
    trips.forEach((t) => {
      const d = t.destination || 'Unknown';
      destCounts[d] = (destCounts[d] || 0) + 1;
    });
    const popularDestinations = Object.entries(destCounts)
      .map(([name, tripsCount]) => ({ name, tripsCount }))
      .sort((a, b) => b.tripsCount - a.tripsCount)
      .slice(0, 8);

    const analytics = db.getAnalytics();
    const moduleUsage = Object.entries(analytics.moduleHits || {}).map(([module, hits]) => ({
      module,
      hits,
    }));

    const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
    feedback.forEach((f) => {
      const txt = String(f.comment || '').toLowerCase();
      if (f.rating === 'up' || /\b(great|love|amazing|helpful|smooth|easy|best|good)\b/.test(txt)) {
        sentimentCounts.positive += 1;
      } else if (f.rating === 'down' || /\b(bad|slow|broken|issue|error|expensive|hard)\b/.test(txt)) {
        sentimentCounts.negative += 1;
      } else {
        sentimentCounts.neutral += 1;
      }
    });

    res.json({
      stats: {
        totalUsers: users.length,
        activeUsers: users.filter((u) => u.active !== false).length,
        totalTrips: trips.length,
        totalFeedback: feedback.length,
        catalogDestinations: (catalog.destinations || []).length,
        catalogHotels: (catalog.hotels || []).length,
        catalogAttractions: (catalog.attractions || []).length,
        dbMode: getDbMode(),
        cache: getCacheStats(),
      },
      popularDestinations,
      moduleUsage,
      feedbackSentiment: [
        { name: 'Positive', count: sentimentCounts.positive },
        { name: 'Neutral', count: sentimentCounts.neutral },
        { name: 'Needs Attention', count: sentimentCounts.negative },
      ],
      users: users.map(sanitizeUser),
      feedback,
      catalog,
      settings,
    });
  })
);

function escapeCsvCell(val) {
  let s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(rows, columns) {
  const header = columns.map((c) => escapeCsvCell(c)).join(',');
  const lines = rows.map((row) => columns.map((c) => escapeCsvCell(row[c])).join(','));
  return [header, ...lines].join('\n');
}

router.get(
  '/export/:type',
  asyncHandler(async (req, res) => {
    const type = String(req.params.type || '').toLowerCase();
    let csv = '';
    let filename = `travelgenie-${type}.csv`;

    if (type === 'users') {
      const users = (await db.listUsers()).map(sanitizeUser);
      csv = toCsv(users, ['id', 'name', 'email', 'role', 'active', 'homeCity', 'currency', 'createdAt']);
    } else if (type === 'trips') {
      const trips = await db.listAllTrips();
      const rows = trips.map((t) => ({
        id: t.id,
        title: t.title,
        originCity: t.originCity,
        destination: t.destination,
        startDate: t.startDate,
        endDate: t.endDate,
        totalBudget: t.totalBudget,
        currency: t.currency,
        travelStyle: t.travelStyle,
        createdAt: t.createdAt,
      }));
      csv = toCsv(rows, ['id', 'title', 'originCity', 'destination', 'startDate', 'endDate', 'totalBudget', 'currency', 'travelStyle', 'createdAt']);
    } else if (type === 'feedback') {
      const feedback = await db.listFeedback();
      csv = toCsv(feedback, ['id', 'userName', 'userEmail', 'destination', 'rating', 'comment', 'status', 'createdAt']);
    } else if (type === 'catalog') {
      const catalog = await db.getCatalog();
      const rows = [
        ...(catalog.destinations || []).map((d) => ({ kind: 'destination', id: d.id, name: d.name, location: d.country, extra: d.bestTime })),
        ...(catalog.hotels || []).map((h) => ({ kind: 'hotel', id: h.id, name: h.name, location: h.destination, extra: `${h.pricePerNight} ${h.currency}` })),
        ...(catalog.attractions || []).map((a) => ({ kind: 'attraction', id: a.id, name: a.name, location: a.destination, extra: a.category })),
      ];
      csv = toCsv(rows, ['kind', 'id', 'name', 'location', 'extra']);
    } else {
      throw new AppError('Export type must be users, trips, feedback, or catalog.', 400);
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

router.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const { active, role } = req.body;
    const target = await db.findUserById(req.params.id);
    if (!target) throw new AppError('User not found.', 404);
    const updated = await db.updateUser(target.id, {
      ...(typeof active === 'boolean' ? { active } : {}),
      ...(role === 'user' || role === 'admin' ? { role } : {}),
    });
    res.json({ user: sanitizeUser(updated) });
  })
);

router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) {
      throw new AppError('Cannot delete the currently signed-in admin.', 400);
    }
    await db.deleteUser(req.params.id);
    res.json({ ok: true });
  })
);

router.post(
  '/catalog/:kind',
  asyncHandler(async (req, res) => {
    const kind = req.params.kind; // destinations | hotels | attractions
    if (!['destinations', 'hotels', 'attractions'].includes(kind)) {
      throw new AppError('Invalid catalog type.', 400);
    }
    const catalog = await db.getCatalog();
    const item = {
      id: req.body.id || db.createId(kind.slice(0, 3)),
      ...req.body,
    };
    const list = catalog[kind] || [];
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx === -1) list.unshift(item);
    else list[idx] = item;
    catalog[kind] = list;
    await db.saveCatalog(catalog);
    clearCache();
    res.status(201).json({ catalog, item });
  })
);

router.delete(
  '/catalog/:kind/:id',
  asyncHandler(async (req, res) => {
    const kind = req.params.kind;
    if (!['destinations', 'hotels', 'attractions'].includes(kind)) {
      throw new AppError('Invalid catalog type.', 400);
    }
    const catalog = await db.getCatalog();
    catalog[kind] = (catalog[kind] || []).filter((x) => x.id !== req.params.id);
    await db.saveCatalog(catalog);
    clearCache();
    res.json({ catalog });
  })
);

router.patch(
  '/feedback/:id',
  asyncHandler(async (req, res) => {
    const updated = await db.updateFeedback(req.params.id, {
      adminReply: String(req.body.adminReply || ''),
      status: req.body.status || 'resolved',
    });
    if (!updated) throw new AppError('Feedback not found.', 404);
    res.json({ feedback: updated });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const updated = await db.saveSettings(req.body);
    if (req.body.clearCacheNow) {
      clearCache();
    }
    res.json({ settings: updated });
  })
);

export default router;
