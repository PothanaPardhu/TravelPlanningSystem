import express from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { initDatabase, getDbMode } from './db/store.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.js';
import tripsRoutes from './routes/trips.js';
import itineraryRoutes from './routes/itinerary.js';
import budgetRoutes from './routes/budget.js';
import hotelsRoutes from './routes/hotels.js';
import placesRoutes from './routes/places.js';
import translateRoutes from './routes/translate.js';
import emergencyRoutes from './routes/emergency.js';
import chatRoutes from './routes/chat.js';
import adminRoutes from './routes/admin.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, callback) => callback(null, origin || true),
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please wait a moment and try again.' },
});

app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbMode: getDbMode(),
    features: {
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      geoapifyConfigured: Boolean(env.GEOAPIFY_API_KEY),
      openTripMapConfigured: Boolean(env.OPENTRIPMAP_API_KEY),
      mongoConfigured: Boolean(env.MONGODB_URI),
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/trips', tripsRoutes);
app.use('/api/itinerary', itineraryRoutes);
app.use('/api/budget', budgetRoutes);
app.use('/api/hotels', hotelsRoutes);
app.use('/api/places', placesRoutes);
app.use('/api/translate', translateRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
});

// Production SPA serving
const distDir = path.resolve(process.cwd(), 'dist');
if (env.IS_PROD && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(errorHandler);

async function start() {
  await initDatabase();
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[TravelGenie API] Running on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });
}

start();
