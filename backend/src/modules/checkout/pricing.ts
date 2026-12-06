import type { Coupon, DeliveryZone } from '@prisma/client';
import type { Db } from '../../config/prisma.js';

/** A purchasable line resolved from the database: prices are never taken from the client. */
export interface ResolvedLine {
  key: string; // cart item id or synthetic key
  kind: 'variant' | 'bundle';
  variantId?: string;
  bundleId?: string;
  productId?: string;
  productSlug?: string;
  bundleSlug?: string;
  name: string;
  variantLabel: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPriceKobo: number;
  compareAtKobo: number | null;
  quantity: number;
  lineTotalKobo: number;
  available: number; // purchasable units (for bundles: number of whole bundles)
  purchasable: boolean;
  issue?: string;
  /** Component variants needing stock, quantity per single unit of this line. */
  components: { variantId: string; quantity: number; name: string; label: string | null; sku: string }[];
}

export const variantLabel = (v: { colorName: string | null; capacityMl: number | null; optionLabel: string | null }) =>
  [v.colorName, v.capacityMl ? `${v.capacityMl}ml` : null, v.optionLabel].filter(Boolean).join(' / ') || null;

const variantInclude = {
  inventory: true,
  product: { select: { id: true, slug: true, name: true, isActive: true, archivedAt: true, images: { orderBy: { sortOrder: 'asc' as const }, take: 1 } } },
} as const;

export async function resolveLines(
  db: Db,
  items: { key: string; variantId: string | null; bundleId: string | null; quantity: number }[],
): Promise<ResolvedLine[]> {
  const variantIds = items.filter((i) => i.variantId).map((i) => i.variantId!);
  const bundleIds = items.filter((i) => i.bundleId).map((i) => i.bundleId!);
  const [variants, bundles] = await Promise.all([
    db.productVariant.findMany({ where: { id: { in: variantIds } }, include: variantInclude }),
    db.bundle.findMany({
      where: { id: { in: bundleIds } },
      include: { items: { include: { variant: { include: variantInclude } } } },
    }),
  ]);
  const now = new Date();
  return items.map((item): ResolvedLine => {
    if (item.variantId) {
      const v = variants.find((x) => x.id === item.variantId);
      if (!v) {
        return { key: item.key, kind: 'variant', variantId: item.variantId, name: 'Unavailable item', variantLabel: null, sku: null, imageUrl: null,
          unitPriceKobo: 0, compareAtKobo: null, quantity: item.quantity, lineTotalKobo: 0, available: 0, purchasable: false, issue: 'This item is no longer available.', components: [] };
      }
      const available = v.inventory ? v.inventory.onHand - v.inventory.reserved : 0;
      const active = v.isActive && v.product.isActive && !v.product.archivedAt;
      const label = variantLabel(v);
      return {
        key: item.key, kind: 'variant', variantId: v.id, productId: v.product.id, productSlug: v.product.slug,
        name: v.product.name, variantLabel: label, sku: v.sku, imageUrl: v.product.images[0]?.url ?? null,
        unitPriceKobo: v.priceKobo, compareAtKobo: v.compareAtKobo, quantity: item.quantity,
        lineTotalKobo: v.priceKobo * item.quantity, available, purchasable: active && available >= item.quantity,
        issue: !active ? 'This item is no longer available.' : available < item.quantity ? (available > 0 ? `Only ${available} left in stock.` : 'Out of stock.') : undefined,
        components: [{ variantId: v.id, quantity: 1, name: v.product.name, label, sku: v.sku }],
      };
    }
    const b = bundles.find((x) => x.id === item.bundleId);
    const live = b && b.isActive && (!b.startsAt || b.startsAt <= now) && (!b.endsAt || b.endsAt > now);
    if (!b || !live) {
      return { key: item.key, kind: 'bundle', bundleId: item.bundleId!, name: b?.name ?? 'Unavailable bundle', variantLabel: null, sku: null, imageUrl: b?.imageUrl ?? null,
        unitPriceKobo: 0, compareAtKobo: null, quantity: item.quantity, lineTotalKobo: 0, available: 0, purchasable: false, issue: 'This bundle is no longer available.', components: [] };
    }
    const componentsOk = b.items.every((bi) => bi.variant.isActive && bi.variant.product.isActive && !bi.variant.product.archivedAt);
    const available = b.items.length
      ? Math.min(...b.items.map((bi) => Math.floor(((bi.variant.inventory?.onHand ?? 0) - (bi.variant.inventory?.reserved ?? 0)) / bi.quantity)))
      : 0;
    return {
      key: item.key, kind: 'bundle', bundleId: b.id, bundleSlug: b.slug, name: b.name, variantLabel: 'Bundle', sku: null,
      imageUrl: b.imageUrl ?? b.items[0]?.variant.product.images[0]?.url ?? null,
      unitPriceKobo: b.priceKobo, compareAtKobo: b.compareAtKobo, quantity: item.quantity, lineTotalKobo: b.priceKobo * item.quantity,
      available: componentsOk ? available : 0, purchasable: componentsOk && available >= item.quantity,
      issue: !componentsOk ? 'Part of this bundle is unavailable.' : available < item.quantity ? (available > 0 ? `Only ${available} left.` : 'Out of stock.') : undefined,
      components: b.items.map((bi) => ({ variantId: bi.variantId, quantity: bi.quantity, name: bi.variant.product.name, label: variantLabel(bi.variant), sku: bi.variant.sku })),
    };
  });
}

/** Total stock needed per variant across direct items and bundle components. */
export function stockNeeds(lines: ResolvedLine[]): Map<string, number> {
  const needs = new Map<string, number>();
  for (const line of lines) {
    for (const c of line.components) needs.set(c.variantId, (needs.get(c.variantId) ?? 0) + c.quantity * line.quantity);
  }
  return needs;
}

export interface CouponCheckContext {
  subtotalKobo: number;
  deliveryFeeKobo: number;
  userId?: string | null;
  email?: string | null;
}

export type CouponResult = { ok: true; discountKobo: number; freeDelivery: boolean } | { ok: false; reason: string };

export async function evaluateCoupon(db: Db, coupon: Coupon, ctx: CouponCheckContext): Promise<CouponResult> {
  const now = new Date();
  if (!coupon.isActive) return { ok: false, reason: 'This code is not active.' };
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, reason: 'This code is not active yet.' };
  if (coupon.endsAt && coupon.endsAt <= now) return { ok: false, reason: 'This code has expired.' };
  if (coupon.usageLimit !== null && coupon.timesUsed >= coupon.usageLimit) return { ok: false, reason: 'This code has reached its usage limit.' };
  if (coupon.requiresAccount && !ctx.userId) return { ok: false, reason: 'Sign in to use this code.' };
  if (ctx.subtotalKobo < coupon.minSubtotalKobo) {
    return { ok: false, reason: `Spend at least ₦${(coupon.minSubtotalKobo / 100).toLocaleString('en-NG')} to use this code.` };
  }
  const who = [ctx.userId ? { userId: ctx.userId } : null, ctx.email ? { email: { equals: ctx.email, mode: 'insensitive' as const } } : null].filter(
    (x): x is NonNullable<typeof x> => x !== null,
  );
  if (coupon.perUserLimit !== null && who.length) {
    const used = await db.couponRedemption.count({ where: { couponId: coupon.id, OR: who } });
    if (used >= coupon.perUserLimit) return { ok: false, reason: 'You have already used this code.' };
  }
  if (coupon.firstOrderOnly) {
    if (!who.length) return { ok: false, reason: 'Enter your email at checkout to use this first-order code.' };
    const previous = await db.order.count({ where: { paymentStatus: 'PAID', OR: who } });
    if (previous > 0) return { ok: false, reason: 'This code is only for your first order.' };
  }
  if (coupon.type === 'FREE_DELIVERY') return { ok: true, discountKobo: ctx.deliveryFeeKobo, freeDelivery: true };
  let discount = coupon.type === 'PERCENT' ? Math.floor((ctx.subtotalKobo * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscountKobo !== null) discount = Math.min(discount, coupon.maxDiscountKobo);
  return { ok: true, discountKobo: Math.min(discount, ctx.subtotalKobo), freeDelivery: false };
}

export function deliveryFeeFor(zone: Pick<DeliveryZone, 'feeKobo' | 'freeAboveKobo'> | null, subtotalKobo: number): number {
  if (!zone) return 0;
  if (zone.freeAboveKobo !== null && subtotalKobo >= zone.freeAboveKobo) return 0;
  return zone.feeKobo;
}

export interface Totals {
  subtotalKobo: number;
  discountKobo: number;
  deliveryFeeKobo: number;
  totalKobo: number;
  coupon: { code: string; description: string | null; applied: boolean; message?: string } | null;
}

export async function computeTotals(
  db: Db,
  lines: ResolvedLine[],
  opts: { coupon: Coupon | null; zone: Pick<DeliveryZone, 'feeKobo' | 'freeAboveKobo'> | null; userId?: string | null; email?: string | null },
): Promise<Totals> {
  const subtotalKobo = lines.filter((l) => l.purchasable).reduce((s, l) => s + l.lineTotalKobo, 0);
  const deliveryFeeKobo = deliveryFeeFor(opts.zone, subtotalKobo);
  let discountKobo = 0;
  let coupon: Totals['coupon'] = null;
  if (opts.coupon) {
    const r = await evaluateCoupon(db, opts.coupon, { subtotalKobo, deliveryFeeKobo, userId: opts.userId, email: opts.email });
    coupon = { code: opts.coupon.code, description: opts.coupon.description, applied: r.ok, message: r.ok ? undefined : r.reason };
    if (r.ok) discountKobo = r.discountKobo;
  }
  return { subtotalKobo, discountKobo, deliveryFeeKobo, totalKobo: Math.max(0, subtotalKobo + deliveryFeeKobo - discountKobo), coupon };
}
