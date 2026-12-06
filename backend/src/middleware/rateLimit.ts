import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const make = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit: env.isTest ? 10_000 : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down and try again shortly.' } },
  });

export const apiLimiter = make(60 * 1000, 300);
export const authLimiter = make(15 * 60 * 1000, 20);
export const sensitiveLimiter = make(60 * 60 * 1000, 10); // password reset, verification emails
export const checkoutLimiter = make(10 * 60 * 1000, 30);
