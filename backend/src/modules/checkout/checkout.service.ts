import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { badRequest, conflict, unprocessable } from '../../utils/httpError.js';
import { newOrderNumber, randomToken, sha256 } from '../../utils/tokens.js';
import { reserve } from '../inventory/inventory.service.js';
import { computeTotals, resolveLines, stockNeeds } from './pricing.js';
import { findCart } from '../cart/cart.service.js';
import { sendEmail } from '../../services/email/email.js';
import { orderPlacedTemplate } from '../../services/email/templates.js';
import type { CheckoutInput } from './checkout.schemas.js';

async function loadZone(input: { deliveryZoneId: string; universityId?: string | null; campusId?: string | null; state?: string; city?: string }) {
  const zone = await prisma.deliveryZone.findUnique({
    where: { id: input.deliveryZoneId },
    include: { university: true, campus: true },
  });
  if (!zone || !zone.isActive) throw badRequest('The selected delivery option is not available.');
  if (zone.campusId && zone.campusId !== input.campusId) throw badRequest('This delivery zone does not belong to the selected campus.');
  if (zone.universityId && zone.universityId !== input.universityId) throw badRequest('This delivery zone does not belong to the selected university.');
  if (!zone.universityId && input.state && zone.state.toLowerCase() !== input.state.toLowerCase()) {
    throw badRequest('This delivery zone does not cover the selected state.');
  }
  return zone;
}

async function cartLines(req: Request) {
  const cart = await findCart(req);
  if (!cart) return { cart: null, lines: [] };
  const full = await prisma.cart.findUniqueOrThrow({ where: { id: cart.id }, include: { items: true, coupon: true } });
  const lines = await resolveLines(
    prisma,
    full.items.map((i) => ({ key: i.id, variantId: i.variantId, bundleId: i.bundleId, quantity: i.quantity })),
  );
  return { cart: full, lines };
}

async function couponFor(code: string | undefined | null, cartCouponId: string | null | undefined) {
  if (code) return prisma.coupon.findFirst({ where: { code: { equals: code, mode: 'insensitive' } } });
  if (cartCouponId) return prisma.coupon.findUnique({ where: { id: cartCouponId } });
  return null;
}

export async function quote(req: Request, input: { deliveryZoneId?: string; email?: string; couponCode?: string }) {
  const { cart, lines } = await cartLines(req);
  const zone = input.deliveryZoneId ? await prisma.deliveryZone.findFirst({ where: { id: input.deliveryZoneId, isActive: true } }) : null;
  const coupon = await couponFor(input.couponCode, cart?.couponId);
  const totals = await computeTotals(prisma, lines, { coupon, zone, userId: req.user?.id, email: input.email ?? req.user?.email });
  return {
    items: lines.map(({ components: _c, ...l }) => l),
    totals,
    deliveryZone: zone && { id: zone.id, name: zone.name, estimatedDays: zone.estimatedDays },
  };
}

/**
 * Creates the order in one transaction: re-prices everything from the database, reserves stock with
 * guarded updates, records the coupon redemption and clears the cart. Payment is initialised afterwards.
 */
export async function createOrder(req: Request, input: CheckoutInput) {
  const { cart, lines } = await cartLines(req);
  if (!cart || lines.length === 0) throw badRequest('Your cart is empty.');
  const blocked = lines.filter((l) => !l.purchasable);
  if (blocked.length) {
    throw conflict('Some items in your cart are unavailable. Please review your cart.', blocked.map((l) => ({ id: l.key, name: l.name, issue: l.issue })));
  }
  const zone = await loadZone(input);
  const university = input.universityId ? await prisma.university.findFirst({ where: { id: input.universityId, isActive: true } }) : null;
  const campus = input.campusId ? await prisma.campus.findFirst({ where: { id: input.campusId, universityId: input.universityId ?? undefined } }) : null;
  if (input.universityId && !university) throw badRequest('Select a valid university.');
  if (input.campusId && !campus) throw badRequest('Select a valid campus.');

  const coupon = await couponFor(input.couponCode, cart.couponId);
  const totals = await computeTotals(prisma, lines, { coupon, zone, userId: req.user?.id, email: input.email });
  if (input.couponCode && totals.coupon && !totals.coupon.applied) throw badRequest(totals.coupon.message ?? 'That code cannot be used.');
  if (totals.totalKobo < 100_00) throw unprocessable('Order total must be at least ₦100.');

  const guestToken = req.user ? null : randomToken(24);
  const needs = stockNeeds(lines);

  const order = await prisma.$transaction(
    async (tx) => {
      let orderNumber = newOrderNumber();
      while (await tx.order.findUnique({ where: { orderNumber }, select: { id: true } })) orderNumber = newOrderNumber();

      const created = await tx.order.create({
        data: {
          orderNumber,
          userId: req.user?.id ?? null,
          guestTokenHash: guestToken ? sha256(guestToken) : null,
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2,
          city: input.city,
          state: input.state,
          hostel: input.hostel,
          instructions: input.instructions,
          universityId: university?.id,
          campusId: campus?.id,
          deliveryZoneId: zone.id,
          universityName: university?.name,
          campusName: campus?.name,
          deliveryZoneName: zone.name,
          estimatedDelivery: zone.estimatedDays,
          subtotalKobo: totals.subtotalKobo,
          discountKobo: totals.discountKobo,
          deliveryFeeKobo: totals.deliveryFeeKobo,
          totalKobo: totals.totalKobo,
          couponId: totals.coupon?.applied ? coupon!.id : null,
          couponCode: totals.coupon?.applied ? coupon!.code : null,
          status: 'PENDING_PAYMENT',
          paymentStatus: 'UNPAID',
          stockState: 'RESERVED',
          expiresAt: new Date(Date.now() + env.ORDER_PAYMENT_WINDOW_MINUTES * 60_000),
          items: {
            create: lines.map((l) => ({
              productId: l.productId ?? null,
              variantId: l.kind === 'variant' ? l.variantId! : null,
              bundleId: l.kind === 'bundle' ? l.bundleId! : null,
              productName: l.name,
              variantLabel: l.variantLabel,
              sku: l.sku,
              imageUrl: l.imageUrl,
              unitPriceKobo: l.unitPriceKobo,
              quantity: l.quantity,
              lineTotalKobo: l.lineTotalKobo,
              bundleContents: l.kind === 'bundle' ? (l.components as unknown as Prisma.InputJsonValue) : undefined,
            })),
          },
          statusHistory: { create: { toStatus: 'PENDING_PAYMENT', note: 'Order placed', actorId: req.user?.id } },
          delivery: { create: { status: 'PENDING' } },
        },
      });

      for (const [variantId, qty] of needs) {
        const ok = await reserve(tx, variantId, qty, created.id);
        if (!ok) {
          const line = lines.find((l) => l.components.some((c) => c.variantId === variantId));
          throw conflict(`Sorry, "${line?.name ?? 'an item'}" just sold out in the quantity you chose. Please update your cart.`);
        }
      }

      if (totals.coupon?.applied && coupon) {
        // Guarded increment enforces the global usage limit under concurrency.
        const limitOk = await tx.coupon.updateMany({
          where: { id: coupon.id, OR: [{ usageLimit: null }, { timesUsed: { lt: coupon.usageLimit ?? 0 } }] },
          data: { timesUsed: { increment: 1 } },
        });
        if (limitOk.count !== 1) throw conflict('This discount code has just reached its usage limit.');
        await tx.couponRedemption.create({
          data: { couponId: coupon.id, orderId: created.id, userId: req.user?.id, email: input.email, discountKobo: totals.discountKobo },
        });
      }

      if (input.saveAddress && req.user) {
        const count = await tx.address.count({ where: { userId: req.user.id } });
        if (count < 10) {
          await tx.address.create({
            data: {
              userId: req.user.id, label: input.hostel ? 'Hostel' : 'Home', fullName: input.fullName, phone: input.phone,
              line1: input.addressLine1, line2: input.addressLine2, city: input.city, state: input.state,
              universityId: university?.id, campusId: campus?.id, deliveryZoneId: zone.id, hostel: input.hostel,
              instructions: input.instructions, isDefault: count === 0,
            },
          });
        }
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { couponId: null } });
      return created;
    },
    { isolationLevel: 'ReadCommitted', timeout: 15_000 },
  );

  await sendEmail({ to: order.email, userId: order.userId, type: 'order_placed', ...orderPlacedTemplate(order) });
  return { order, guestToken };
}
