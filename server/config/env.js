import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  PORT: isProd ? Number(process.env.PORT) || 3000 : Number(process.env.API_PORT) || 3001,
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: isProd,
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GEOAPIFY_API_KEY: (process.env.GEOAPIFY_API_KEY || '').trim(),
  OPENTRIPMAP_API_KEY: (process.env.OPENTRIPMAP_API_KEY || '').trim(),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  JWT_SECRET: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  APP_URL: (process.env.APP_URL || '').trim(),
};
