import { Prisma, type DeliveryStatus, type OrderStatus } from '@prisma/client';
import { prisma, type Tx } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { badRequest, conflict, notFound } from '../../utils/httpError.js';
import { sha256 } from '../../utils/tokens.js';
import { releaseReservation, returnToStock } from '../inventory/inventory.service.js';
import { sendEmail } from '../../services/email/email.js';
import { orderStatusTemplate } from '../../services/email/templates.js';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Pending payment',
  PAID: 'Paid',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
  READY_FOR_DISPATCH: 'Ready for dispatch',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

/** Staff-initiated transitions. PAID can only be reached through verified payment. */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['CONFIRMED', 'CANCELLED', 'REFUNDED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['READY_FOR_DISPATCH', 'CANCELLED', 'REFUNDED'],
  READY_FOR_DISPATCH: ['SHIPPED', 'OUT_FOR_DELIVERY', 'CANCELLED', 'REFUNDED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'READY_FOR_DISPATCH'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: ['REFUNDED'],
  REFUNDED: [],
};

const DELIVERY_FOR_STATUS: Partial<Record<OrderStatus, DeliveryStatus>> = {
  PROCESSING: 'PREPARING',
  READY_FOR_DISPATCH: 'PREPARING',
  SHIPPED: 'DISPATCHED',
  OUT_FOR_DELIVERY: 'IN_TRANSIT',
  DELIVERED: 'DELIVERED',
};

export const orderDetailInclude = {
  items: true,
  statusHistory: { orderBy: { createdAt: 'asc' } },
  payments: { orderBy: { createdAt: 'desc' }, select: { reference: true, status: true, amountKobo: true, channel: true, paidAt: true, createdAt: true } },
  delivery: true,
} satisfies Prisma.OrderInclude;

type OrderDetail = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>;

export function serializeOrder(o: OrderDetail) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    statusLabel: STATUS_LABELS[o.status],
    paymentStatus: o.paymentStatus,
    fullName: o.fullName,
    email: o.email,
    phone: o.phone,
    address: { line1: o.addressLine1, line2: o.addressLine2, city: o.city, state: o.state, hostel: o.hostel, instructions: o.instructions },
    universityName: o.universityName,
    campusName: o.campusName,
    deliveryZoneName: o.deliveryZoneName,
    estimatedDelivery: o.estimatedDelivery,
    subtotalKobo: o.subtotalKobo,
    discountKobo: o.discountKobo,
    deliveryFeeKobo: o.deliveryFeeKobo,
    totalKobo: o.totalKobo,
    couponCode: o.couponCode,
    paidAt: o.paidAt,
    expiresAt: o.status === 'PENDING_PAYMENT' ? o.expiresAt : null,
    createdAt: o.createdAt,
    items: o.items.map((i) => ({
      id: i.id, productId: i.productId, productName: i.productName, variantLabel: i.variantLabel, sku: i.sku, imageUrl: i.imageUrl,
      unitPriceKobo: i.unitPriceKobo, quantity: i.quantity, lineTotalKobo: i.lineTotalKobo, bundleContents: i.bundleContents,
    })),
    history: o.statusHistory.map((h) => ({ from: h.fromStatus, to: h.toStatus, label: STATUS_LABELS[h.toStatus], note: h.note, at: h.createdAt })),
    payments: o.payments,
    delivery: o.delivery && {
      status: o.delivery.status, courier: o.delivery.courier, riderPhone: o.delivery.riderPhone, trackingNote: o.delivery.trackingNote,
      dispatchedAt: o.delivery.dispatchedAt, deliveredAt: o.delivery.deliveredAt,
    },
  };
}

/** Locks the order row for the rest of the transaction. */
export async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`);
  return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, redemption: true } });
}

/** Stock needed by an order, per variant (bundles expanded from their snapshot). */
export function orderStockNeeds(items: { variantId: string | null; quantity: number; bundleContents: Prisma.JsonValue }[]) {
  const needs = new Map<string, number>();
  for (const item of items) {
    if (item.variantId) needs.set(item.variantId, (needs.get(item.variantId) ?? 0) + item.quantity);
    if (Array.isArray(item.bundleContents)) {
      for (const c of item.bundleContents as { variantId: string; quantity: number }[]) {
        needs.set(c.variantId, (needs.get(c.variantId) ?? 0) + c.quantity * item.quantity);
      }
    }
  }
  return needs;
}

async function releaseCoupon(tx: Tx, order: { id: string; redemption: { id: string; couponId: string } | null }) {
  if (!order.redemption) return;
  await tx.couponRedemption.delete({ where: { id: order.redemption.id } });
  await tx.coupon.update({ where: { id: order.redemption.couponId }, data: { timesUsed: { decrement: 1 } } });
}

/** Cancels an unpaid order and releases its reservation. Idempotent. */
export async function cancelUnpaidOrder(tx: Tx, orderId: string, note: string, actorId?: string) {
  const order = await lockOrder(tx, orderId);
  if (order.status !== 'PENDING_PAYMENT' || order.paymentStatus === 'PAID') return false;
  if (order.stockState === 'RESERVED') {
    for (const [variantId, qty] of orderStockNeeds(order.items)) await releaseReservation(tx, variantId, qty, order.id, note);
  }
  await releaseCoupon(tx, order);
  await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', stockState: 'RELEASED', cancelledAt: new Date() } });
  await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: 'CANCELLED', note, actorId } });
  await tx.payment.updateMany({ where: { orderId: order.id, status: 'INITIALIZED' }, data: { status: 'ABANDONED' } });
  return true;
}

export const trackUrl = (orderNumber: string) => `${env.APP_URL}/account/orders/${orderNumber}`;

/** Staff status change with transition validation, stock handling and history. */
export async function changeStatus(
  orderId: string,
  input: { status: OrderStatus; note?: string; restock?: boolean; courier?: string; riderPhone?: string; trackingNote?: string },
  actorId: string,
) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status === input.status) throw badRequest('The order already has this status.');
    if (!ALLOWED_TRANSITIONS[order.status].includes(input.status)) {
      throw conflict(`Cannot move an order from "${STATUS_LABELS[order.status]}" to "${STATUS_LABELS[input.status]}".`);
    }
    if (input.status === 'REFUNDED' && order.paymentStatus !== 'PAID') throw conflict('Only paid orders can be marked as refunded.');

    if (order.status === 'PENDING_PAYMENT' && input.status === 'CANCELLED') {
      await cancelUnpaidOrder(tx, order.id, input.note ?? 'Cancelled by staff', actorId);
      return tx.order.findUniqueOrThrow({ where: { id: orderId } });
    }

    const data: Prisma.OrderUpdateInput = { status: input.status };
    if (input.status === 'CANCELLED' || input.status === 'REFUNDED') {
      if (input.status === 'CANCELLED') data.cancelledAt = new Date();
      if (input.status === 'REFUNDED') data.paymentStatus = 'REFUNDED';
      if (input.restock && order.stockState === 'DEDUCTED') {
        for (const [variantId, qty] of orderStockNeeds(order.items)) {
          await returnToStock(tx, variantId, qty, order.id, actorId, `Order ${input.status.toLowerCase()}`);
        }
        data.stockState = 'RETURNED';
      }
    }
    const updated = await tx.order.update({ where: { id: order.id }, data });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: input.status, note: input.note, actorId } });

    const deliveryStatus = DELIVERY_FOR_STATUS[input.status];
    const deliveryData: Prisma.DeliveryUncheckedUpdateInput = {};
    if (deliveryStatus) deliveryData.status = deliveryStatus;
    if (input.status === 'SHIPPED' || input.status === 'OUT_FOR_DELIVERY') deliveryData.dispatchedAt = new Date();
    if (input.status === 'DELIVERED') deliveryData.deliveredAt = new Date();
    if (input.courier !== undefined) deliveryData.courier = input.courier;
    if (input.riderPhone !== undefined) deliveryData.riderPhone = input.riderPhone;
    if (input.trackingNote !== undefined) deliveryData.trackingNote = input.trackingNote;
    if (Object.keys(deliveryData).length) {
      await tx.delivery.upsert({ where: { orderId: order.id }, update: deliveryData, create: { orderId: order.id, ...(deliveryData as object) } });
    }
    return updated;
  });

  if (['CONFIRMED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'].includes(result.status)) {
    await sendEmail({
      to: result.email,
      userId: result.userId,
      type: 'order_status',
      ...orderStatusTemplate({ orderNumber: result.orderNumber, fullName: result.fullName, statusLabel: STATUS_LABELS[result.status], trackUrl: trackUrl(result.orderNumber) }),
    });
  }
  return result;
}

export async function findOrderForGuest(orderNumber: string, opts: { token?: string; email?: string }) {
  const order = await prisma.order.findUnique({ where: { orderNumber }, include: orderDetailInclude });
  if (!order) throw notFound('We could not find that order.');
  const tokenOk = opts.token && order.guestTokenHash && order.guestTokenHash === sha256(opts.token);
  const emailOk = opts.email && order.email.toLowerCase() === opts.email.toLowerCase();
  if (!tokenOk && !emailOk) throw notFound('We could not find that order.');
  return order;
}

/** Cancels unpaid orders whose payment window has passed, after one last check with Paystack. */
export async function expireUnpaidOrders(checkPayment: (reference: string) => Promise<unknown>) {
  const due = await prisma.order.findMany({
    where: { status: 'PENDING_PAYMENT', paymentStatus: { not: 'PAID' }, expiresAt: { lt: new Date() } },
    select: { id: true, orderNumber: true, payments: { where: { status: 'INITIALIZED' }, select: { reference: true } } },
    take: 100,
  });
  let cancelled = 0;
  for (const order of due) {
    // A late webhook must never lose a real payment: verify outstanding references first.
    let verifiable = true;
    for (const p of order.payments) {
      try {
        await checkPayment(p.reference);
      } catch (err) {
        logger.warn({ err, reference: p.reference }, 'Could not verify payment during expiry; skipping order this round');
        verifiable = false;
      }
    }
    if (!verifiable) continue;
    const done = await prisma.$transaction((tx) => cancelUnpaidOrder(tx, order.id, 'Payment window expired'));
    if (done) cancelled++;
  }
  return cancelled;
}
