import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { streamChatAI } from '../services/geminiService.js';
import { buildAutoBudgetFromTrip } from '../utils/pricing.js';

const router = Router();

router.get(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const messages = db.getChatHistory(req.user.id);
    res.json({ messages });
  })
);

router.delete(
  '/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.clearChatHistory(req.user.id);
    res.json({ ok: true });
  })
);

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('chat');
    const message = String(req.body.message || '').trim();
    const activeTripId = req.body.activeTripId || null;
    if (!message) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const trips = await db.listTripsByUser(req.user.id);
    let activeTrip =
      (activeTripId ? trips.find((t) => t.id === activeTripId) : null) || trips[0] || null;
    const budget = activeTrip ? await db.getBudgetByTrip(activeTrip.id, req.user.id) : null;

    const history = db.getChatHistory(req.user.id);
    const userContext = {
      userName: req.user.name,
      dietaryPreference: req.user.dietaryPreference,
      mobilityNeeds: req.user.mobilityNeeds,
      activeTripSummary: activeTrip
        ? `${activeTrip.destination} (${activeTrip.startDate} to ${activeTrip.endDate}), Budget ${activeTrip.totalBudget} ${activeTrip.currency}, Travelers: ${activeTrip.travelers?.adults || 2} adults, ${activeTrip.travelers?.children || 0} children, ${activeTrip.travelers?.seniors || 0} seniors`
        : 'No saved trips yet',
      budgetSummary: budget
        ? `Total: ${budget.totalBudget} ${budget.currency}, Spent: ${(budget.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0)} ${budget.currency}`
        : 'Not set',
    };

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const actions = [];

    const onToolCall = async (toolName, args) => {
      if (toolName === 'add_activity_to_trip') {
        if (!activeTrip) {
          return { ok: false, message: 'No active trip found. Please create a trip in Trip Planner first.' };
        }
        const days = (activeTrip.itinerary?.days || []).map((d) => ({
          ...d,
          activities: [...(d.activities || [])],
        }));
        const dayNum = Number(args.dayNumber || 1);
        let dayObj = days.find((d) => Number(d.dayNumber) === dayNum);
        if (!dayObj) {
          dayObj = { dayNumber: dayNum, title: `Day ${dayNum}`, paceNote: '', activities: [] };
          days.push(dayObj);
        }
        dayObj.activities.push({
          slot: args.slot || 'afternoon',
          name: args.placeName,
          description: 'Added by TravelGenie Assistant.',
          time: args.slot === 'morning' ? '10:00 AM' : args.slot === 'evening' ? '05:00 PM' : '02:00 PM',
          duration: '1.5 hrs',
          estimatedGroupCost: 0,
          distanceFromPrevious: '2.5 km',
          travelTimeFromPrevious: '12 mins',
          category: args.category || 'sightseeing',
          kidFriendly: true,
          seniorFriendly: true,
          wheelchairAccessible: true,
        });
        days.sort((a, b) => a.dayNumber - b.dayNumber);
        const updatedTrip = await db.saveTrip({
          ...activeTrip,
          itinerary: { ...(activeTrip.itinerary || {}), days },
        });
        activeTrip = updatedTrip;
        actions.push({ type: 'trip_updated', trip: updatedTrip });
        res.write(`data: ${JSON.stringify({ action: { type: 'trip_updated', trip: updatedTrip } })}\n\n`);
        return { ok: true, added: args.placeName, dayNumber: dayNum, destination: activeTrip.destination };
      }

      if (toolName === 'move_activity_day') {
        if (!activeTrip || !activeTrip.itinerary?.days?.length) {
          return { ok: false, message: 'No active itinerary found to rearrange.' };
        }
        const queryName = String(args.activityName || '').trim().toLowerCase();
        const toDay = Number(args.toDay || 1);
        const days = activeTrip.itinerary.days.map((d) => ({
          ...d,
          activities: [...(d.activities || [])],
        }));

        let movedItem = null;
        for (const d of days) {
          const idx = d.activities.findIndex((a) =>
            String(a.name || '').toLowerCase().includes(queryName)
          );
          if (idx !== -1) {
            movedItem = d.activities.splice(idx, 1)[0];
            break;
          }
        }
        if (!movedItem) {
          return { ok: false, message: `Could not find "${args.activityName}" in the current itinerary.` };
        }
        let targetDay = days.find((d) => Number(d.dayNumber) === toDay);
        if (!targetDay) {
          targetDay = { dayNumber: toDay, title: `Day ${toDay}`, paceNote: '', activities: [] };
          days.push(targetDay);
        }
        targetDay.activities.push(movedItem);
        days.sort((a, b) => a.dayNumber - b.dayNumber);
        const updatedTrip = await db.saveTrip({
          ...activeTrip,
          itinerary: { ...activeTrip.itinerary, days },
        });
        activeTrip = updatedTrip;
        actions.push({ type: 'trip_updated', trip: updatedTrip });
        res.write(`data: ${JSON.stringify({ action: { type: 'trip_updated', trip: updatedTrip } })}\n\n`);
        return { ok: true, moved: movedItem.name, toDay, destination: activeTrip.destination };
      }

      if (toolName === 'update_trip_budget') {
        if (!activeTrip) return { ok: false, message: 'No active trip selected.' };
        let currentBudget = (await db.getBudgetByTrip(activeTrip.id, req.user.id)) || buildAutoBudgetFromTrip(activeTrip);
        const oldTotal = Number(currentBudget.totalBudget || activeTrip.totalBudget || 30000);
        let nextTotal = oldTotal;
        if (Number(args.newTotalBudget) > 0) {
          nextTotal = Math.round(Number(args.newTotalBudget));
        } else if (Number.isFinite(Number(args.percentChange))) {
          const factor = 1 + Number(args.percentChange) / 100;
          nextTotal = Math.max(1000, Math.round(oldTotal * factor));
        }
        const ratio = nextTotal / Math.max(1, oldTotal);
        const nextCategories = {};
        Object.entries(currentBudget.categories || {}).forEach(([k, v]) => {
          nextCategories[k] = Math.round(Number(v || 0) * ratio);
        });
        const savedBudget = await db.saveBudget({
          ...currentBudget,
          userId: req.user.id,
          totalBudget: nextTotal,
          categories: nextCategories,
        });
        const updatedTrip = await db.saveTrip({ ...activeTrip, totalBudget: nextTotal });
        activeTrip = updatedTrip;
        actions.push({ type: 'budget_updated', budget: savedBudget, trip: updatedTrip });
        res.write(`data: ${JSON.stringify({ action: { type: 'budget_updated', budget: savedBudget, trip: updatedTrip } })}\n\n`);
        return { ok: true, oldTotal, newTotal: nextTotal, currency: savedBudget.currency };
      }

      if (toolName === 'get_budget_summary') {
        if (!activeTrip) return { ok: false, message: 'No active trip selected.' };
        const currentBudget = budget || buildAutoBudgetFromTrip(activeTrip);
        const spent = (currentBudget.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
        return {
          destination: activeTrip.destination,
          currency: currentBudget.currency,
          totalBudget: currentBudget.totalBudget,
          spent,
          remaining: currentBudget.totalBudget - spent,
        };
      }

      if (toolName === 'navigate_to_module') {
        const route = String(args.route || '/dashboard');
        actions.push({ type: 'navigate', route });
        res.write(`data: ${JSON.stringify({ action: { type: 'navigate', route } })}\n\n`);
        return { ok: true, navigatedTo: route };
      }

      return { ok: false };
    };

    try {
      const fullReply = await streamChatAI({
        message,
        history,
        userContext,
        onChunk: (chunkText) => {
          res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
        },
        onToolCall,
      });

      const updatedHistory = [
        ...history,
        { role: 'user', text: message, ts: Date.now() },
        { role: 'model', text: fullReply, ts: Date.now() },
      ];
      await db.saveChatHistory(req.user.id, updatedHistory);

      res.write(`data: ${JSON.stringify({ done: true, actions })}\n\n`);
      res.end();
    } catch (err) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'Chat failed' })}\n\n`);
      res.end();
    }
  })
);

export default router;
