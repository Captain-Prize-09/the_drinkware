import type { NextFunction, Request, Response } from 'express';
import type { Role, User } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { sha256 } from '../utils/tokens.js';
import { forbidden, unauthorized } from '../utils/httpError.js';

export const SESSION_COOKIE = 'dw_session';

export type AuthUser = Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'emailVerifiedAt' | 'phone'>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionId?: string;
    }
  }
}

export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
});

/** Loads the user from the session cookie if present. Never throws for anonymous requests. */
export async function loadSession(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 20) return next();
  try {
    const session = await prisma.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true, role: true, emailVerifiedAt: true, phone: true, isActive: true },
        },
      },
    });
    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      return next();
    }
    const { isActive: _ignored, ...user } = session.user;
    req.user = user;
    req.sessionId = session.id;
    // Touch at most every 10 minutes to limit writes.
    if (Date.now() - session.lastUsedAt.getTime() > 10 * 60 * 1000) {
      await prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized());
  next();
}

// ── Role-based access control ──

export const PERMISSIONS = {
  'dashboard.view': ['ADMIN', 'INVENTORY_MANAGER', 'ORDER_MANAGER'],
  'products.manage': ['ADMIN', 'INVENTORY_MANAGER'],
  'inventory.manage': ['ADMIN', 'INVENTORY_MANAGER'],
  'orders.view': ['ADMIN', 'ORDER_MANAGER'],
  'orders.manage': ['ADMIN', 'ORDER_MANAGER'],
  'customers.view': ['ADMIN', 'ORDER_MANAGER'],
  'customers.manage': ['ADMIN'],
  'marketing.manage': ['ADMIN'],
  'delivery.configure': ['ADMIN'],
  'reviews.moderate': ['ADMIN'],
  'reports.sales': ['ADMIN', 'ORDER_MANAGER'],
  'reports.inventory': ['ADMIN', 'INVENTORY_MANAGER'],
  'reports.customers': ['ADMIN'],
  'staff.manage': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const hasPermission = (role: Role, permission: Permission) =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);

export const permissionsFor = (role: Role) =>
  (Object.keys(PERMISSIONS) as Permission[]).filter((p) => hasPermission(role, p));

export const requirePermission =
  (...permissions: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!permissions.every((p) => hasPermission(req.user!.role, p))) return next(forbidden());
    next();
  };
