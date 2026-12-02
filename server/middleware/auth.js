import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../db/store.js';

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function setAuthCookie(res, req, token) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    env.IS_PROD;
  res.cookie('tg_token', token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res, req) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    env.IS_PROD;
  res.clearCookie('tg_token', {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.tg_token) {
    return req.cookies.tg_token;
  }
  return null;
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await db.findUserById(payload.sub);
    if (user && user.active !== false) {
      req.user = user;
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await db.findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'User account not found.' });
    }
    if (user.active === false) {
      return res.status(403).json({ error: 'Your account has been disabled by an administrator.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  next();
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, resetToken, resetExpires, ...safe } = user;
  return safe;
}
