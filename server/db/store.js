import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { SEED_DESTINATIONS } from '../data/seedData.js';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let mode = 'json';
let writeQueue = Promise.resolve();

function createId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function defaultState() {
  return {
    users: [],
    trips: [],
    budgets: [],
    savedItems: [],
    feedback: [],
    catalog: {
      destinations: SEED_DESTINATIONS.map((d) => ({
        id: d.id,
        name: d.name,
        country: d.country,
        lat: d.lat,
        lng: d.lng,
        currency: d.currency,
        language: d.language,
        bestTime: d.bestTime,
        image: d.image,
        summary: d.summary,
      })),
      hotels: SEED_DESTINATIONS.flatMap((d) =>
        d.hotels.map((h) => ({ ...h, destination: d.name, destinationId: d.id }))
      ),
      attractions: SEED_DESTINATIONS.flatMap((d) =>
        d.attractions.map((a) => ({ ...a, destination: d.name, destinationId: d.id }))
      ),
    },
    chatHistory: {},
    settings: {
      maintenanceMode: false,
      defaultCurrency: 'INR',
      aiCacheTtlMinutes: 30,
      maxTripsPerUser: 50,
      enablePublicShare: true,
    },
    analytics: {
      moduleHits: {
        planner: 14,
        budget: 9,
        hotels: 11,
        places: 16,
        translator: 8,
        emergency: 5,
        chat: 12,
      },
    },
  };
}

function mergeCatalogWithSeeds(existingCatalog) {
  const seedCatalog = defaultState().catalog;
  const current = existingCatalog || {};
  const mergeList = (curList = [], seedList = []) => {
    const existingIds = new Set(curList.map((item) => item.id));
    const missing = seedList.filter((item) => !existingIds.has(item.id));
    return missing.length ? [...curList, ...missing] : curList;
  };
  return {
    destinations: mergeList(current.destinations, seedCatalog.destinations),
    hotels: mergeList(current.hotels, seedCatalog.hotels),
    attractions: mergeList(current.attractions, seedCatalog.attractions),
  };
}

let jsonDb = defaultState();

function loadJsonDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      jsonDb = {
        ...defaultState(),
        ...parsed,
        catalog: mergeCatalogWithSeeds(parsed.catalog),
        settings: {
          ...defaultState().settings,
          ...(parsed.settings || {}),
        },
        analytics: {
          ...defaultState().analytics,
          ...(parsed.analytics || {}),
        },
      };
      persistJsonDb();
    } else {
      persistJsonDb();
    }
  } catch (err) {
    console.warn('[DB] Failed to load local JSON store, initializing fresh state:', err.message);
    jsonDb = defaultState();
  }
}

function persistJsonDb() {
  writeQueue = writeQueue.then(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const tmp = `${DB_FILE}.tmp`;
      await fs.promises.writeFile(tmp, JSON.stringify(jsonDb, null, 2), 'utf8');
      await fs.promises.rename(tmp, DB_FILE);
    } catch (err) {
      console.error('[DB] Failed persisting JSON store:', err.message);
    }
  });
  return writeQueue;
}

// Mongoose Models (used only when MONGODB_URI is provided and connected)
const userSchema = new mongoose.Schema({
  id: { type: String, unique: true, index: true },
  name: String,
  email: { type: String, unique: true, index: true },
  passwordHash: String,
  role: { type: String, default: 'user' },
  active: { type: Boolean, default: true },
  photo: { type: String, default: '' },
  phone: { type: String, default: '' },
  homeCity: { type: String, default: 'Mumbai' },
  nationality: { type: String, default: 'India' },
  language: { type: String, default: 'en' },
  currency: { type: String, default: 'INR' },
  dietaryPreference: { type: String, default: 'veg' },
  mobilityNeeds: { type: [String], default: [] },
  defaultTravelers: {
    type: Object,
    default: { adults: 2, children: 0, childAges: [], seniors: 0 },
  },
  notifications: {
    type: Object,
    default: { tripReminders: true, budgetAlerts: true, weatherUpdates: true },
  },
  favoritePhrases: { type: [Object], default: [] },
  resetToken: { type: String, default: '' },
  resetExpires: { type: Number, default: 0 },
  createdAt: { type: String, default: () => new Date().toISOString() },
});

const genericDocSchema = (name) =>
  new mongoose.Schema(
    { id: { type: String, unique: true, index: true }, userId: String, payload: mongoose.Schema.Types.Mixed },
    { collection: name, strict: false }
  );

let Models = {};

async function seedAdminUser() {
  const adminEmail = 'admin@travelgenie.app';
  const existing = await db.findUserByEmail(adminEmail);
  if (!existing) {
    const hash = await bcrypt.hash('Admin@TravelGenie2026', 10);
    await db.createUser({
      id: 'user_admin_seed',
      name: 'TravelGenie Admin',
      email: adminEmail,
      passwordHash: hash,
      role: 'admin',
      active: true,
      homeCity: 'Hyderabad',
      nationality: 'India',
      currency: 'INR',
      language: 'en',
      dietaryPreference: 'veg',
      mobilityNeeds: [],
      defaultTravelers: { adults: 2, children: 0, childAges: [], seniors: 0 },
      notifications: { tripReminders: true, budgetAlerts: true, weatherUpdates: true },
      favoritePhrases: [],
      createdAt: new Date().toISOString(),
    });
  }
}

export async function initDatabase() {
  loadJsonDb();
  if (env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
      Models = {
        User: mongoose.models.User || mongoose.model('User', userSchema),
        Trip: mongoose.models.Trip || mongoose.model('Trip', genericDocSchema('trips')),
        Budget: mongoose.models.Budget || mongoose.model('Budget', genericDocSchema('budgets')),
        SavedItem: mongoose.models.SavedItem || mongoose.model('SavedItem', genericDocSchema('saved_items')),
        Feedback: mongoose.models.Feedback || mongoose.model('Feedback', genericDocSchema('feedback')),
        Catalog: mongoose.models.Catalog || mongoose.model('Catalog', genericDocSchema('catalog')),
        Meta: mongoose.models.Meta || mongoose.model('Meta', genericDocSchema('meta')),
      };
      mode = 'mongodb';
      console.log('[DB] Connected to MongoDB via Mongoose');
      // Seed or merge new seed destinations into MongoDB catalog
      const catDoc = await Models.Catalog.findOne({ id: 'main_catalog' }).lean();
      if (!catDoc) {
        await Models.Catalog.create({ id: 'main_catalog', payload: jsonDb.catalog });
      } else {
        const mergedCatalog = mergeCatalogWithSeeds(catDoc.payload);
        if (
          mergedCatalog.destinations.length !== (catDoc.payload?.destinations?.length || 0) ||
          mergedCatalog.hotels.length !== (catDoc.payload?.hotels?.length || 0) ||
          mergedCatalog.attractions.length !== (catDoc.payload?.attractions?.length || 0)
        ) {
          await Models.Catalog.updateOne({ id: 'main_catalog' }, { $set: { payload: mergedCatalog } });
        }
      }
      const settingsDoc = await Models.Meta.findOne({ id: 'system_settings' }).lean();
      if (!settingsDoc) {
        await Models.Meta.create({ id: 'system_settings', payload: jsonDb.settings });
      }
      const analyticsDoc = await Models.Meta.findOne({ id: 'system_analytics' }).lean();
      if (analyticsDoc?.payload) {
        jsonDb.analytics = analyticsDoc.payload;
      } else {
        await Models.Meta.create({ id: 'system_analytics', payload: jsonDb.analytics });
      }
      const chatDocs = await Models.Meta.find({ id: { $regex: '^chat_' } }).lean();
      for (const cd of chatDocs) {
        const uid = cd.id.slice(5);
        if (uid && Array.isArray(cd.payload)) {
          jsonDb.chatHistory[uid] = cd.payload;
        }
      }
    } catch (err) {
      console.warn('[DB] MongoDB connection unavailable, falling back to local JSON store:', err.message);
      mode = 'json';
    }
  } else {
    console.log('[DB] Using local persistent JSON store at server/data/db.json');
  }
  await seedAdminUser();
}

export function getDbMode() {
  return mode;
}

export const db = {
  createId,

  // USERS
  async findUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (mode === 'mongodb') {
      return await Models.User.findOne({ email: clean }).lean();
    }
    return jsonDb.users.find((u) => u.email.toLowerCase() === clean) || null;
  },

  async findUserById(id) {
    if (mode === 'mongodb') {
      return await Models.User.findOne({ id }).lean();
    }
    return jsonDb.users.find((u) => u.id === id) || null;
  },

  async listUsers() {
    if (mode === 'mongodb') {
      return await Models.User.find({}).lean();
    }
    return [...jsonDb.users];
  },

  async createUser(user) {
    const record = {
      id: user.id || createId('usr'),
      photo: '',
      phone: '',
      homeCity: 'Mumbai',
      nationality: 'India',
      language: 'en',
      currency: 'INR',
      dietaryPreference: 'veg',
      mobilityNeeds: [],
      defaultTravelers: { adults: 2, children: 0, childAges: [], seniors: 0 },
      notifications: { tripReminders: true, budgetAlerts: true, weatherUpdates: true },
      favoritePhrases: [],
      active: true,
      role: 'user',
      createdAt: new Date().toISOString(),
      ...user,
      email: user.email.trim().toLowerCase(),
    };
    if (mode === 'mongodb') {
      await Models.User.create(record);
      return record;
    }
    jsonDb.users.push(record);
    await persistJsonDb();
    return record;
  },

  async updateUser(id, updates) {
    if (mode === 'mongodb') {
      return await Models.User.findOneAndUpdate({ id }, { $set: updates }, { new: true }).lean();
    }
    const idx = jsonDb.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    jsonDb.users[idx] = { ...jsonDb.users[idx], ...updates };
    await persistJsonDb();
    return jsonDb.users[idx];
  },

  async deleteUser(id) {
    delete jsonDb.chatHistory[id];
    if (mode === 'mongodb') {
      await Models.User.deleteOne({ id });
      await Models.Trip.deleteMany({ userId: id });
      await Models.Budget.deleteMany({ userId: id });
      await Models.SavedItem.deleteMany({ userId: id });
      await Models.Meta.deleteOne({ id: `chat_${id}` });
      return true;
    }
    jsonDb.users = jsonDb.users.filter((u) => u.id !== id);
    jsonDb.trips = jsonDb.trips.filter((t) => t.userId !== id);
    jsonDb.budgets = jsonDb.budgets.filter((b) => b.userId !== id);
    jsonDb.savedItems = jsonDb.savedItems.filter((s) => s.userId !== id);
    await persistJsonDb();
    return true;
  },

  // TRIPS
  async listTripsByUser(userId) {
    if (mode === 'mongodb') {
      const docs = await Models.Trip.find({ userId }).lean();
      return docs.map((d) => d.payload).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }
    return jsonDb.trips
      .filter((t) => t.userId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async listAllTrips() {
    if (mode === 'mongodb') {
      const docs = await Models.Trip.find({}).lean();
      return docs.map((d) => d.payload);
    }
    return [...jsonDb.trips];
  },

  async getTripById(id) {
    if (mode === 'mongodb') {
      const doc = await Models.Trip.findOne({ id }).lean();
      return doc ? doc.payload : null;
    }
    return jsonDb.trips.find((t) => t.id === id) || null;
  },

  async getTripByShareId(shareId) {
    if (mode === 'mongodb') {
      const doc = await Models.Trip.findOne({ 'payload.shareId': shareId }).lean();
      return doc ? doc.payload : null;
    }
    return jsonDb.trips.find((t) => t.shareId === shareId) || null;
  },

  async saveTrip(trip) {
    const id = trip.id || createId('trip');
    const shareId = trip.shareId || crypto.randomBytes(5).toString('hex');
    const record = {
      ...trip,
      id,
      shareId,
      updatedAt: new Date().toISOString(),
      createdAt: trip.createdAt || new Date().toISOString(),
    };
    if (mode === 'mongodb') {
      await Models.Trip.findOneAndUpdate(
        { id },
        { id, userId: record.userId, payload: record },
        { upsert: true, new: true }
      );
      return record;
    }
    const idx = jsonDb.trips.findIndex((t) => t.id === id);
    if (idx === -1) {
      jsonDb.trips.push(record);
    } else {
      jsonDb.trips[idx] = record;
    }
    await persistJsonDb();
    return record;
  },

  async deleteTrip(id) {
    if (mode === 'mongodb') {
      await Models.Trip.deleteOne({ id });
      await Models.Budget.deleteMany({ 'payload.tripId': id });
      return true;
    }
    jsonDb.trips = jsonDb.trips.filter((t) => t.id !== id);
    jsonDb.budgets = jsonDb.budgets.filter((b) => b.tripId !== id);
    await persistJsonDb();
    return true;
  },

  // BUDGETS
  async listBudgetsByUser(userId) {
    if (mode === 'mongodb') {
      const docs = await Models.Budget.find({ userId }).lean();
      return docs.map((d) => d.payload);
    }
    return jsonDb.budgets.filter((b) => b.userId === userId);
  },

  async getBudgetByTrip(tripId, userId) {
    if (mode === 'mongodb') {
      const doc = await Models.Budget.findOne({ 'payload.tripId': tripId, userId }).lean();
      return doc ? doc.payload : null;
    }
    return jsonDb.budgets.find((b) => b.tripId === tripId && b.userId === userId) || null;
  },

  async saveBudget(budget) {
    let id = budget.id;
    if (!id && mode === 'mongodb' && budget.tripId && budget.userId) {
      const existing = await Models.Budget.findOne({ 'payload.tripId': budget.tripId, userId: budget.userId }).lean();
      if (existing) id = existing.id;
    } else if (!id && mode === 'json' && budget.tripId && budget.userId) {
      const existing = jsonDb.budgets.find((b) => b.tripId === budget.tripId && b.userId === budget.userId);
      if (existing) id = existing.id;
    }
    id = id || createId('bud');
    const record = { ...budget, id, updatedAt: new Date().toISOString() };
    if (mode === 'mongodb') {
      await Models.Budget.findOneAndUpdate(
        { id },
        { id, userId: record.userId, payload: record },
        { upsert: true, new: true }
      );
      return record;
    }
    const idx = jsonDb.budgets.findIndex((b) => b.id === id || (b.tripId === record.tripId && b.userId === record.userId));
    if (idx === -1) jsonDb.budgets.push(record);
    else jsonDb.budgets[idx] = record;
    await persistJsonDb();
    return record;
  },

  // SAVED ITEMS (hotels & places)
  async listSavedItems(userId, itemType = null) {
    if (mode === 'mongodb') {
      const query = itemType ? { userId, 'payload.itemType': itemType } : { userId };
      const docs = await Models.SavedItem.find(query).lean();
      return docs.map((d) => d.payload);
    }
    return jsonDb.savedItems.filter(
      (s) => s.userId === userId && (!itemType || s.itemType === itemType)
    );
  },

  async toggleSavedItem(userId, itemType, item) {
    const itemKey = String(item.id || item.name);
    if (mode === 'mongodb') {
      const existing = await Models.SavedItem.findOne({
        userId,
        'payload.itemType': itemType,
        'payload.itemKey': itemKey,
      }).lean();
      if (existing) {
        await Models.SavedItem.deleteOne({ id: existing.id });
        return { saved: false };
      }
      const id = createId('sav');
      const payload = { id, userId, itemType, itemKey, item, createdAt: new Date().toISOString() };
      await Models.SavedItem.create({ id, userId, payload });
      return { saved: true, record: payload };
    }
    const idx = jsonDb.savedItems.findIndex(
      (s) => s.userId === userId && s.itemType === itemType && s.itemKey === itemKey
    );
    if (idx !== -1) {
      jsonDb.savedItems.splice(idx, 1);
      await persistJsonDb();
      return { saved: false };
    }
    const record = {
      id: createId('sav'),
      userId,
      itemType,
      itemKey,
      item,
      createdAt: new Date().toISOString(),
    };
    jsonDb.savedItems.push(record);
    await persistJsonDb();
    return { saved: true, record };
  },

  // FEEDBACK (continuous learning & admin review)
  async addFeedback(entry) {
    const record = {
      id: createId('fb'),
      status: 'open',
      adminReply: '',
      createdAt: new Date().toISOString(),
      ...entry,
    };
    if (mode === 'mongodb') {
      await Models.Feedback.create({ id: record.id, userId: record.userId, payload: record });
      return record;
    }
    jsonDb.feedback.push(record);
    await persistJsonDb();
    return record;
  },

  async listFeedback(userId = null) {
    if (mode === 'mongodb') {
      const docs = await Models.Feedback.find(userId ? { userId } : {}).lean();
      return docs.map((d) => d.payload).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }
    return (userId ? jsonDb.feedback.filter((f) => f.userId === userId) : [...jsonDb.feedback]).sort(
      (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  },

  async updateFeedback(id, updates) {
    if (mode === 'mongodb') {
      const doc = await Models.Feedback.findOne({ id }).lean();
      if (!doc) return null;
      const updated = { ...doc.payload, ...updates };
      await Models.Feedback.updateOne({ id }, { $set: { payload: updated } });
      return updated;
    }
    const idx = jsonDb.feedback.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    jsonDb.feedback[idx] = { ...jsonDb.feedback[idx], ...updates };
    await persistJsonDb();
    return jsonDb.feedback[idx];
  },

  // CATALOG (Admin CRUD)
  async getCatalog() {
    if (mode === 'mongodb') {
      const doc = await Models.Catalog.findOne({ id: 'main_catalog' }).lean();
      return doc ? doc.payload : defaultState().catalog;
    }
    return jsonDb.catalog;
  },

  async saveCatalog(catalog) {
    if (mode === 'mongodb') {
      await Models.Catalog.findOneAndUpdate(
        { id: 'main_catalog' },
        { id: 'main_catalog', payload: catalog },
        { upsert: true }
      );
      return catalog;
    }
    jsonDb.catalog = catalog;
    await persistJsonDb();
    return jsonDb.catalog;
  },

  // SETTINGS & ANALYTICS
  async getSettings() {
    if (mode === 'mongodb') {
      const doc = await Models.Meta.findOne({ id: 'system_settings' }).lean();
      return doc ? doc.payload : defaultState().settings;
    }
    return jsonDb.settings;
  },

  async saveSettings(settings) {
    if (mode === 'mongodb') {
      await Models.Meta.findOneAndUpdate(
        { id: 'system_settings' },
        { id: 'system_settings', payload: settings },
        { upsert: true }
      );
      return settings;
    }
    jsonDb.settings = { ...jsonDb.settings, ...settings };
    await persistJsonDb();
    return jsonDb.settings;
  },

  async trackModuleHit(moduleName) {
    if (!moduleName) return;
    jsonDb.analytics.moduleHits[moduleName] = (jsonDb.analytics.moduleHits[moduleName] || 0) + 1;
    if (mode === 'mongodb') {
      await Models.Meta.findOneAndUpdate(
        { id: 'system_analytics' },
        { id: 'system_analytics', payload: jsonDb.analytics },
        { upsert: true }
      ).catch(() => {});
      return;
    }
    await persistJsonDb();
  },

  getAnalytics() {
    return jsonDb.analytics;
  },

  // CHAT HISTORY
  getChatHistory(userId) {
    return jsonDb.chatHistory[userId] || [];
  },

  async saveChatHistory(userId, messages) {
    const trimmed = messages.slice(-30);
    jsonDb.chatHistory[userId] = trimmed;
    if (mode === 'mongodb') {
      await Models.Meta.findOneAndUpdate(
        { id: `chat_${userId}` },
        { id: `chat_${userId}`, userId, payload: trimmed },
        { upsert: true }
      ).catch(() => {});
      return;
    }
    await persistJsonDb();
  },

  async clearChatHistory(userId) {
    jsonDb.chatHistory[userId] = [];
    if (mode === 'mongodb') {
      await Models.Meta.findOneAndUpdate(
        { id: `chat_${userId}` },
        { id: `chat_${userId}`, userId, payload: [] },
        { upsert: true }
      ).catch(() => {});
      return;
    }
    await persistJsonDb();
  },
};
