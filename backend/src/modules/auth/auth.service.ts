import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import type { AuthTokenType, User } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { SESSION_COOKIE, sessionCookieOptions } from '../../middleware/auth.js';
import { humanCode, randomToken, sha256 } from '../../utils/tokens.js';
import { badRequest, conflict, unauthorized } from '../../utils/httpError.js';
import { sendEmail } from '../../services/email/email.js';
import { resetPasswordTemplate, verifyEmailTemplate } from '../../services/email/templates.js';
import { mergeGuestCartIntoUser } from '../cart/cart.service.js';

const BCRYPT_COST = 12;
// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);

export async function createSession(req: Request, res: Response, userId: string) {
  const token = randomToken(32);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      userAgent: req.get('user-agent')?.slice(0, 255),
      ip: req.ip,
      expiresAt: new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000),
    },
  });
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await mergeGuestCartIntoUser(req, res, userId);
}

async function issueAuthToken(userId: string, type: AuthTokenType, ttlMs: number) {
  const token = randomToken(32);
  await prisma.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await prisma.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

async function consumeAuthToken(token: string, type: AuthTokenType) {
  const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) {
    throw badRequest('This link is invalid or has expired.');
  }
  const { count } = await prisma.authToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
  if (count !== 1) throw badRequest('This link has already been used.');
  return record;
}

export async function sendVerificationEmail(user: Pick<User, 'id' | 'email' | 'firstName'>) {
  const token = await issueAuthToken(user.id, 'EMAIL_VERIFICATION', 48 * 3600_000);
  await sendEmail({ to: user.email, userId: user.id, type: 'email_verification', sensitive: true, ...verifyEmailTemplate(user.firstName, token) });
}

export async function register(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  universityId?: string;
  marketingOptIn: boolean;
  referralCode?: string;
}) {
  const existing = await prisma.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } } });
  if (existing) throw conflict('An account with this email already exists. Try signing in.');
  const referrer = input.referralCode
    ? await prisma.user.findUnique({ where: { referralCode: input.referralCode.toUpperCase() }, select: { id: true } })
    : null;
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(input.password),
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      universityId: input.universityId,
      marketingOptIn: input.marketingOptIn,
      referralCode: humanCode(8),
      referredById: referrer?.id,
    },
  });
  if (referrer) await prisma.referral.create({ data: { referrerId: referrer.id, refereeId: user.id } });
  await sendVerificationEmail(user);
  return user;
}

export async function authenticate(emailInput: string, passwordInput: string) {
  const user = await prisma.user.findFirst({ where: { email: { equals: emailInput, mode: 'insensitive' } } });
  const ok = await bcrypt.compare(passwordInput, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Incorrect email or password.');
  if (!user.isActive) throw unauthorized('This account has been disabled. Please contact support.');
  return user;
}

export async function logout(req: Request, res: Response) {
  if (req.sessionId) await prisma.session.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export async function verifyEmail(token: string) {
  const record = await consumeAuthToken(token, 'EMAIL_VERIFICATION');
  await prisma.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
}

export async function requestPasswordReset(emailInput: string) {
  const user = await prisma.user.findFirst({ where: { email: { equals: emailInput, mode: 'insensitive' }, isActive: true } });
  if (!user) return; // do not reveal whether the account exists
  const token = await issueAuthToken(user.id, 'PASSWORD_RESET', 3600_000);
  await sendEmail({ to: user.email, userId: user.id, type: 'password_reset', sensitive: true, ...resetPasswordTemplate(user.firstName, token) });
}

export async function resetPassword(token: string, newPassword: string) {
  const record = await consumeAuthToken(token, 'PASSWORD_RESET');
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash: await hashPassword(newPassword) } }),
    prisma.session.deleteMany({ where: { userId: record.userId } }), // sign out everywhere
  ]);
}
