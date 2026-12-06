import { Router } from 'express';
import { checkoutLimiter } from '../../middleware/rateLimit.js';
import { body } from '../../utils/validate.js';
import { HttpError } from '../../utils/httpError.js';
import { logger } from '../../config/logger.js';
import { checkoutSchema, quoteSchema } from './checkout.schemas.js';
import { createOrder, quote } from './checkout.service.js';
import { initializePayment } from '../payments/payments.service.js';

export const checkoutRouter = Router();

checkoutRouter.post('/quote', async (req, res) => {
  res.json(await quote(req, body(req, quoteSchema)));
});

checkoutRouter.post('/', checkoutLimiter, async (req, res) => {
  const input = body(req, checkoutSchema);
  const { order, guestToken } = await createOrder(req, input);
  let payment: { authorizationUrl: string; reference: string } | null = null;
  let paymentError: string | null = null;
  try {
    payment = await initializePayment(order.id);
  } catch (err) {
    // The order is safely reserved; the customer can retry payment from the order page.
    paymentError = err instanceof HttpError ? err.message : 'We could not start the payment. Please try again from your order page.';
    if (!(err instanceof HttpError)) logger.error({ err, orderId: order.id }, 'Payment initialisation failed');
  }
  res.status(201).json({
    order: { orderNumber: order.orderNumber, totalKobo: order.totalKobo, status: order.status, expiresAt: order.expiresAt },
    guestToken,
    payment,
    paymentError,
  });
});
