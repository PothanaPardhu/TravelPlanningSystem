import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { db } from '../db/store.js';
import {
  requireAuth,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  sanitizeUser,
} from '../middleware/auth.js';
import { asyncHandler, validateBody, AppError } from '../middleware/errorHandler.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  homeCity: z.string().optional(),
  nationality: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const forgotSchema = z.object({
  email: z.string().email(),
});

const resetSchema = z.object({
  email: z.string().email(),
  token: z.string().min(4),
  newPassword: z.string().min(6),
});

const profileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  photo: z.string().max(500).optional(),
  phone: z.string().max(30).optional(),
  homeCity: z.string().max(80).optional(),
  nationality: z.string().max(80).optional(),
  language: z.string().max(20).optional(),
  currency: z.string().max(10).optional(),
  dietaryPreference: z.string().max(30).optional(),
  mobilityNeeds: z.array(z.string()).optional(),
  defaultTravelers: z
    .object({
      adults: z.number().int().min(1).max(20),
      children: z.number().int().min(0).max(20),
      childAges: z.array(z.number().int().min(0).max(12)),
      seniors: z.number().int().min(0).max(20),
    })
    .optional(),
  notifications: z
    .object({
      tripReminders: z.boolean(),
      budgetAlerts: z.boolean(),
      weatherUpdates: z.boolean(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, homeCity, nationality } = req.validatedBody;
    const existing = await db.findUserByEmail(email);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: 'user',
      homeCity: homeCity || 'Mumbai',
      nationality: nationality || 'India',
    });
    const token = signAuthToken(user);
    setAuthCookie(res, req, token);
    res.status(201).json({ token, user: sanitizeUser(user) });
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.validatedBody;
    const user = await db.findUserByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (user.active === false) {
      throw new AppError('Your account has been disabled by an administrator.', 403, 'ACCOUNT_DISABLED');
    }
    const ok = await bcrypt.compare(password, user.passwordHash || '');
    if (!ok) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    const token = signAuthToken(user);
    setAuthCookie(res, req, token);
    res.json({ token, user: sanitizeUser(user) });
  })
);

router.post('/logout', (req, res) => {
  clearAuthCookie(res, req);
  res.json({ ok: true });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const token = signAuthToken(req.user);
    res.json({ token, user: sanitizeUser(req.user) });
  })
);

router.post(
  '/forgot-password',
  validateBody(forgotSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.validatedBody;
    const user = await db.findUserByEmail(email);
    if (!user) {
      return res.json({
        message: 'If an account matches that email, a reset code has been generated.',
      });
    }
    const resetCode = crypto.randomInt(100000, 999999).toString();
    await db.updateUser(user.id, {
      resetToken: resetCode,
      resetExpires: Date.now() + 15 * 60 * 1000,
    });
    // In a free environment without SMTP email servers, return the verification code cleanly for in-app password reset.
    res.json({
      message: 'Verification code generated (valid for 15 minutes).',
      demoResetCode: resetCode,
    });
  })
);

router.post(
  '/reset-password',
  validateBody(resetSchema),
  asyncHandler(async (req, res) => {
    const { email, token, newPassword } = req.validatedBody;
    const user = await db.findUserByEmail(email);
    if (!user || !user.resetToken || user.resetToken !== token || Date.now() > (user.resetExpires || 0)) {
      throw new AppError('Invalid or expired reset code.', 400, 'INVALID_RESET_CODE');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateUser(user.id, {
      passwordHash,
      resetToken: '',
      resetExpires: 0,
    });
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  })
);

router.put(
  '/profile',
  requireAuth,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const updated = await db.updateUser(req.user.id, req.validatedBody);
    res.json({ user: sanitizeUser(updated) });
  })
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.validatedBody;
    const ok = await bcrypt.compare(currentPassword, req.user.passwordHash || '');
    if (!ok) {
      throw new AppError('Current password is incorrect.', 400, 'WRONG_PASSWORD');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateUser(req.user.id, { passwordHash });
    res.json({ message: 'Password updated successfully.' });
  })
);

router.delete(
  '/account',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.deleteUser(req.user.id);
    clearAuthCookie(res, req);
    res.json({ ok: true });
  })
);

export default router;
