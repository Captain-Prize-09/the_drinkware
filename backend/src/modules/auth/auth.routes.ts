import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { permissionsFor, requireAuth } from '../../middleware/auth.js';
import { issueCsrfToken } from '../../middleware/csrf.js';
import { authLimiter, sensitiveLimiter } from '../../middleware/rateLimit.js';
import { body } from '../../utils/validate.js';
import { forgotSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from './auth.schemas.js';
import * as auth from './auth.service.js';

export const authRouter = Router();

const publicUser = async (id: string) => {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id },
    select: {
      id: true, email: true, firstName: true, lastName: true, phone: true, role: true,
      emailVerifiedAt: true, universityId: true, referralCode: true, marketingOptIn: true, createdAt: true,
    },
  });
  return { ...u, permissions: permissionsFor(u.role) };
};

authRouter.get('/csrf', (_req, res) => {
  res.json({ csrfToken: issueCsrfToken(res) });
});

authRouter.post('/register', authLimiter, async (req, res) => {
  const input = body(req, registerSchema);
  const user = await auth.register(input);
  await auth.createSession(req, res, user.id);
  res.status(201).json({ user: await publicUser(user.id) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const { email, password } = body(req, loginSchema);
  const user = await auth.authenticate(email, password);
  await auth.createSession(req, res, user.id);
  res.json({ user: await publicUser(user.id) });
});

authRouter.post('/logout', async (req, res) => {
  await auth.logout(req, res);
  res.status(204).end();
});

authRouter.get('/me', async (req, res) => {
  res.json({ user: req.user ? await publicUser(req.user.id) : null });
});

authRouter.post('/verify-email', sensitiveLimiter, async (req, res) => {
  await auth.verifyEmail(body(req, tokenSchema).token);
  res.json({ ok: true });
});

authRouter.post('/resend-verification', sensitiveLimiter, requireAuth, async (req, res) => {
  if (!req.user!.emailVerifiedAt) await auth.sendVerificationEmail(req.user!);
  res.json({ ok: true });
});

authRouter.post('/forgot-password', sensitiveLimiter, async (req, res) => {
  await auth.requestPasswordReset(body(req, forgotSchema).email);
  res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
});

authRouter.post('/reset-password', sensitiveLimiter, async (req, res) => {
  const { token, password } = body(req, resetSchema);
  await auth.resetPassword(token, password);
  res.json({ ok: true });
});
