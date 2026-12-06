import type { Request, Response } from 'express';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { randomToken, sha256 } from '../../utils/tokens.js';
import { badRequest, notFound } from '../../utils/httpError.js';
import { computeTotals, evaluateCoupon, resolveLines } from '../checkout/pricing.js';

export const CART_COOKIE = 'dw_cart';
const MAX_QTY = 50;

const cartCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 24 * 60 * 60 * 1000,
});

/** Finds the current cart (user cart when signed in, otherwise the guest cookie cart). */
export async function findCart(req: Request) {
  if (req.user) return prisma.cart.findUnique({ where: { userId: req.user.id } });
  const token = req.cookies?.[CART_COOKIE];
  if (typeof token !== 'string' || token.length < 20) return null;
  return prisma.cart.findUnique({ where: { tokenHash: sha256(token) } });
}

export async function getOrCreateCart(req: Request, res: Response) {
  const existing = await findCart(req);
  if (existing) return existing;
  if (req.user) {
    return prisma.cart.upsert({ where: { userId: req.user.id }, update: {}, create: { userId: req.user.id } });
  }
  const token = randomToken(32);
  const cart = await prisma.cart.create({ data: { tokenHash: sha256(token) } });
  res.cookie(CART_COOKIE, token, cartCookieOptions());
  return cart;
}

/** On sign-in, move guest cart items into the user's cart. */
export async function mergeGuestCartIntoUser(req: Request, res: Response, userId: string) {
  const token = req.cookies?.[CART_COOKIE];
  if (typeof token !== 'string' || token.length < 20) return;
  const guest = await prisma.cart.findUnique({ where: { tokenHash: sha256(token) }, include: { items: true } });
  res.clearCookie(CART_COOKIE, { path: '/' });
  if (!guest) return;
  await prisma.$transaction(async (tx) => {
    const userCart = await tx.cart.upsert({ where: { userId }, update: {}, create: { userId } });
    for (const item of guest.items) {
      const where = item.variantId
        ? { cartId_variantId: { cartId: userCart.id, variantId: item.variantId } }
        : { cartId_bundleId: { cartId: userCart.id, bundleId: item.bundleId! } };
      const current = await tx.cartItem.findUnique({ where });
      if (current) {
        await tx.cartItem.update({ where: { id: current.id }, data: { quantity: Math.min(MAX_QTY, current.quantity + item.quantity) } });
      } else {
        await tx.cartItem.create({ data: { cartId: userCart.id, variantId: item.variantId, bundleId: item.bundleId, quantity: item.quantity } });
      }
    }
    if (guest.couponId && !userCart.couponId) await tx.cart.update({ where: { id: userCart.id }, data: { couponId: guest.couponId } });
    await tx.cart.delete({ where: { id: guest.id } });
  });
}

export async function cartView(cartId: string | null, userId?: string | null) {
  if (!cartId) {
    return { id: null, items: [], itemCount: 0, totals: { subtotalKobo: 0, discountKobo: 0, deliveryFeeKobo: 0, totalKobo: 0, coupon: null } };
  }
  const cart = await prisma.cart.findUniqueOrThrow({ where: { id: cartId }, include: { items: { orderBy: { createdAt: 'asc' } }, coupon: true } });
  const lines = await resolveLines(
    prisma,
    cart.items.map((i) => ({ key: i.id, variantId: i.variantId, bundleId: i.bundleId, quantity: i.quantity })),
  );
  const totals = await computeTotals(prisma, lines, { coupon: cart.coupon, zone: null, userId });
  return {
    id: cart.id,
    items: lines.map(({ components: _c, ...l }) => ({ ...l, id: l.key })),
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    totals,
  };
}

export async function addItem(cartId: string, input: { variantId?: string; bundleId?: string; quantity: number }) {
  if (!!input.variantId === !!input.bundleId) throw badRequest('Provide either a product variant or a bundle.');
  if (input.variantId) {
    const v = await prisma.productVariant.findUnique({ where: { id: input.variantId }, include: { product: true } });
    if (!v || !v.isActive || !v.product.isActive || v.product.archivedAt) throw notFound('That product is not available.');
  } else {
    const b = await prisma.bundle.findUnique({ where: { id: input.bundleId } });
    if (!b || !b.isActive) throw notFound('That bundle is not available.');
  }
  const where = input.variantId
    ? { cartId_variantId: { cartId, variantId: input.variantId } }
    : { cartId_bundleId: { cartId, bundleId: input.bundleId! } };
  const current = await prisma.cartItem.findUnique({ where });
  if (current) {
    await prisma.cartItem.update({ where: { id: current.id }, data: { quantity: Math.min(MAX_QTY, current.quantity + input.quantity) } });
  } else {
    await prisma.cartItem.create({ data: { cartId, variantId: input.variantId, bundleId: input.bundleId, quantity: Math.min(MAX_QTY, input.quantity) } });
  }
  await prisma.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
}

export async function updateItem(cartId: string, itemId: string, quantity: number) {
  const { count } = await prisma.cartItem.updateMany({ where: { id: itemId, cartId }, data: { quantity } });
  if (!count) throw notFound('Cart item not found.');
}

export async function removeItem(cartId: string, itemId: string) {
  await prisma.cartItem.deleteMany({ where: { id: itemId, cartId } });
}

export async function applyCoupon(cartId: string, code: string, userId?: string | null) {
  const coupon = await prisma.coupon.findFirst({ where: { code: { equals: code, mode: 'insensitive' } } });
  if (!coupon) throw badRequest('That code is not valid.');
  const view = await cartView(cartId, userId);
  // Evaluate against the current subtotal so the user gets immediate feedback.
  const r = await evaluateCoupon(prisma, coupon, { subtotalKobo: view.totals.subtotalKobo, deliveryFeeKobo: 0, userId });
  if (!r.ok) throw badRequest(r.reason);
  await prisma.cart.update({ where: { id: cartId }, data: { couponId: coupon.id } });
}

export async function removeCoupon(cartId: string) {
  await prisma.cart.update({ where: { id: cartId }, data: { couponId: null } });
}
