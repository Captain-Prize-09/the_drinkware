import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { conflict, notFound } from '../../utils/httpError.js';
import { newPaymentReference } from '../../utils/tokens.js';
import { getGateway, verifyWebhookSignature } from '../../services/paystack/paystack.js';
import { commitReservation, sellFromAvailable } from '../inventory/inventory.service.js';
import { lockOrder, orderStockNeeds, trackUrl } from '../orders/orders.service.js';
import { sendEmail } from '../../services/email/email.js';
import { orderPaidTemplate } from '../../services/email/templates.js';

/** Starts a Paystack transaction for the server-computed order total. */
export async function initializePayment(orderId: string) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== 'PENDING_PAYMENT' || order.paymentStatus === 'PAID') throw conflict('This order is not awaiting payment.');
  if (order.expiresAt && order.expiresAt < new Date()) throw conflict('The payment window for this order has expired. Please place a new order.');
  const reference = newPaymentReference(order.orderNumber);
  const init = await getGateway().initialize({
    email: order.email,
    amountKobo: order.totalKobo, // never a client-supplied amount
    reference,
    callbackUrl: `${env.APP_URL}/checkout/complete`,
    metadata: { orderId: order.id, orderNumber: order.orderNumber },
  });
  await prisma.payment.create({
    data: {
      orderId: order.id, reference, amountKobo: order.totalKobo, currency: order.currency,
      accessCode: init.accessCode, authorizationUrl: init.authorizationUrl, status: 'INITIALIZED',
    },
  });
  await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: 'PENDING' } });
  return { reference, authorizationUrl: init.authorizationUrl, accessCode: init.accessCode };
}

export type ConfirmOutcome = 'paid' | 'already_paid' | 'failed' | 'pending' | 'paid_after_expiry' | 'mismatch';

/**
 * Asks Paystack (server-to-server) for the transaction's real state and applies it.
 * This is the ONLY code path that can mark an order as paid. Safe to call repeatedly.
 */
export async function confirmPayment(reference: string): Promise<{ outcome: ConfirmOutcome; orderId: string }> {
  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) throw notFound('Unknown payment reference.');

  const verification = await getGateway().verify(reference);
  const raw = verification.raw as Prisma.InputJsonValue;

  if (verification.status !== 'success') {
    const final = ['failed', 'abandoned', 'reversed'].includes(verification.status);
    if (final) {
      await prisma.$transaction(async (tx) => {
        await tx.payment.updateMany({
          where: { id: payment.id, status: 'INITIALIZED' },
          data: { status: verification.status === 'abandoned' ? 'ABANDONED' : 'FAILED', gatewayResponse: verification.gatewayResponse, rawVerification: raw, verifiedAt: new Date() },
        });
        await tx.order.updateMany({ where: { id: payment.orderId, paymentStatus: { in: ['PENDING', 'UNPAID'] } }, data: { paymentStatus: 'FAILED' } });
      });
    }
    return { outcome: final ? 'failed' : 'pending', orderId: payment.orderId };
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const order = await lockOrder(tx, payment.orderId);
      const fresh = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
      if (fresh.status === 'SUCCESS' || order.paymentStatus === 'PAID') return { outcome: 'already_paid' as const, order };

      const amountOk =
        verification.amountKobo === payment.amountKobo &&
        verification.amountKobo === order.totalKobo &&
        verification.currency.toUpperCase() === 'NGN' &&
        verification.reference === reference;
      if (!amountOk) {
        logger.error({ reference, expected: order.totalKobo, got: verification.amountKobo, currency: verification.currency }, 'Payment amount mismatch');
        await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', gatewayResponse: 'Amount/currency mismatch', rawVerification: raw, verifiedAt: new Date() } });
        await tx.orderStatusHistory.create({
          data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, note: `Payment ${reference} rejected: amount mismatch. Investigate in Paystack.` },
        });
        return { outcome: 'mismatch' as const, order };
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'SUCCESS', channel: verification.channel, gatewayResponse: verification.gatewayResponse, paidAt: verification.paidAt ?? new Date(), verifiedAt: new Date(), rawVerification: raw },
      });

      const needs = orderStockNeeds(order.items);
      if (order.stockState === 'RESERVED') {
        for (const [variantId, qty] of needs) await commitReservation(tx, variantId, qty, order.id);
      } else if (order.stockState === 'RELEASED') {
        // Paid after the reservation expired: take stock only if every item is still available.
        const sp = 'late_payment';
        await tx.$executeRawUnsafe(`SAVEPOINT ${sp}`);
        let ok = true;
        for (const [variantId, qty] of needs) {
          if (!(await sellFromAvailable(tx, variantId, qty, order.id))) {
            ok = false;
            break;
          }
        }
        if (!ok) {
          await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${sp}`);
          await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID', paidAt: new Date() } });
          await tx.orderStatusHistory.create({
            data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, note: `Payment ${reference} received after the order expired and stock is no longer available. Refund required.` },
          });
          return { outcome: 'paid_after_expiry' as const, order };
        }
        await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${sp}`);
        if (order.couponId && !order.redemption) {
          await tx.couponRedemption.create({ data: { couponId: order.couponId, orderId: order.id, userId: order.userId, email: order.email, discountKobo: order.discountKobo } });
          await tx.coupon.update({ where: { id: order.couponId }, data: { timesUsed: { increment: 1 } } });
        }
      }

      for (const item of order.items) {
        if (item.productId) await tx.product.update({ where: { id: item.productId }, data: { soldCount: { increment: item.quantity } } });
      }
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'PAID', paymentStatus: 'PAID', stockState: 'DEDUCTED', paidAt: new Date(), cancelledAt: null },
      });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: 'PAID', note: `Payment verified (${reference})` } });
      await tx.referral.updateMany({ where: { refereeId: order.userId ?? '00000000-0000-0000-0000-000000000000', status: 'PENDING' }, data: { status: 'QUALIFIED', orderId: order.id } });
      return { outcome: 'paid' as const, order };
    },
    { timeout: 20_000 },
  );

  if (result.outcome === 'paid') {
    const o = result.order;
    await sendEmail({ to: o.email, userId: o.userId, type: 'order_paid', ...orderPaidTemplate({ orderNumber: o.orderNumber, fullName: o.fullName, totalKobo: o.totalKobo, trackUrl: trackUrl(o.orderNumber) }) });
  }
  return { outcome: result.outcome, orderId: payment.orderId };
}

/** Stores every webhook delivery once (idempotent by payload hash) and re-verifies charge events. */
export async function handleWebhook(rawBody: Buffer, signature: string | undefined) {
  const signatureValid = verifyWebhookSignature(rawBody, signature);
  if (!signatureValid) return { status: 401 as const };

  let payload: { event?: string; data?: { reference?: string } };
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { status: 400 as const };
  }
  const payloadHash = createHash('sha256').update(rawBody).digest('hex');
  const reference = payload.data?.reference ?? null;
  const event = payload.event ?? 'unknown';

  const { count } = await prisma.paymentWebhook.createMany({
    data: [{ payloadHash, event, reference, signatureValid, payload: payload as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
  if (count === 0) {
    const existing = await prisma.paymentWebhook.findUnique({ where: { payloadHash } });
    if (existing?.processedAt) return { status: 200 as const, duplicate: true };
  }

  let result = 'ignored';
  if (event === 'charge.success' && reference) {
    const known = await prisma.payment.findUnique({ where: { reference }, select: { id: true } });
    if (known) {
      // Never trust the webhook body for the amount — confirmPayment re-verifies with Paystack.
      result = (await confirmPayment(reference)).outcome;
    } else result = 'unknown_reference';
  }
  await prisma.paymentWebhook.update({ where: { payloadHash }, data: { processedAt: new Date(), result } });
  return { status: 200 as const, result };
}
