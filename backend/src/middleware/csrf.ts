import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { randomToken, safeEqual } from '../utils/tokens.js';
import { HttpError } from '../utils/httpError.js';

export const CSRF_COOKIE = 'dw_csrf';
export const CSRF_HEADER = 'x-csrf-token';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(res: Response): string {
  const token = randomToken(24);
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // the SPA reads it and echoes it in a header
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
  });
  return token;
}

/**
 * Double-submit cookie CSRF protection for cookie-authenticated, state-changing requests.
 * Routes that must accept third-party POSTs (Paystack webhook) are mounted before this middleware.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE.has(req.method)) return next();
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get(CSRF_HEADER);
  if (typeof cookie !== 'string' || !header || !safeEqual(cookie, header)) {
    return next(new HttpError(403, 'CSRF', 'Your session token expired. Please refresh the page and try again.'));
  }
  next();
}
