import express, { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { body } from '../../utils/validate.js';
import { notFound } from '../../utils/httpError.js';
import { sha256 } from '../../utils/tokens.js';
import { checkoutLimiter } from '../../middleware/rateLimit.js';
import { confirmPayment, handleWebhook, initializePayment } from './payments.service.js';
import { logger } from '../../config/logger.js';

/** Mounted BEFORE json parsing and CSRF: Paystack needs the raw body for signature checks. */
export const webhookRouter = Router();
webhookRouter.post('/paystack/webhook', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  try {
    const result = await handleWebhook(req.body as Buffer, req.get('x-paystack-signature'));
    res.status(result.status).json({ ok: result.status === 200 });
  } catch (err) {
    logger.error({ err }, 'Webhook processing failed');
    res.status(500).json({ ok: false }); // Paystack will retry
  }
});

export const paymentsRouter = Router();

/** Called by the frontend after the Paystack redirect. Re-verifies server-side; the redirect itself proves nothing. */
paymentsRouter.post('/verify', checkoutLimiter, async (req, res) => {
  const { reference } = body(req, z.object({ reference: z.string().trim().min(6).max(100) }));
  const { outcome, orderId } = await confirmPayment(reference);
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { orderNumber: true, status: true, paymentStatus: true, totalKobo: true, userId: true },
  });
  res.json({ outcome, order: { orderNumber: order.orderNumber, status: order.status, paymentStatus: order.paymentStatus, totalKobo: order.totalKobo } });
});

/** Retry payment for a pending order (owner session or guest token required). */
paymentsRouter.post('/initialize', checkoutLimiter, async (req, res) => {
  const input = body(req, z.object({ orderNumber: z.string().trim().max(30), token: z.string().max(200).optional() }));
  const order = await prisma.order.findUnique({ where: { orderNumber: input.orderNumber } });
  const allowed = order && ((req.user && order.userId === req.user.id) || (input.token && order.guestTokenHash === sha256(input.token)));
  if (!order || !allowed) throw notFound('Order not found.');
  res.json(await initializePayment(order.id));
});
