import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../utils/validate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { findOrderForGuest, serializeOrder } from './orders.service.js';

export const ordersRouter = Router();

/** Guest order tracking: order number plus the private token from checkout, or the order email. */
ordersRouter.get('/track', authLimiter, async (req, res) => {
  const q = query(
    req,
    z.object({ orderNumber: z.string().trim().toUpperCase().max(30), token: z.string().max(200).optional(), email: z.string().trim().max(254).optional() }),
  );
  const order = await findOrderForGuest(q.orderNumber, { token: q.token, email: q.email });
  res.json({ order: serializeOrder(order) });
});
