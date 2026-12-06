import type { Prisma } from '@prisma/client';
import type { Db } from '../../config/prisma.js';

export const productCardInclude = {
  category: { select: { slug: true, name: true, shortName: true } },
  images: { orderBy: { sortOrder: 'asc' }, take: 2, select: { url: true, alt: true } },
  variants: {
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, colorName: true, colorHex: true, capacityMl: true, priceKobo: true, compareAtKobo: true, inventory: { select: { onHand: true, reserved: true } } },
  },
} satisfies Prisma.ProductInclude;

type CardProduct = Prisma.ProductGetPayload<{ include: typeof productCardInclude }>;

export const discountPercent = (price: number, compareAt: number | null) =>
  compareAt && compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0;

export function toProductCard(p: CardProduct) {
  const cheapest = [...p.variants].sort((a, b) => a.priceKobo - b.priceKobo)[0];
  const colors = new Map<string, string | null>();
  for (const v of p.variants) if (v.colorName && !colors.has(v.colorName)) colors.set(v.colorName, v.colorHex);
  const capacities = [...new Set(p.variants.map((v) => v.capacityMl).filter((c): c is number => c !== null))].sort((a, b) => a - b);
  const inStock = p.variants.some((v) => (v.inventory?.onHand ?? 0) - (v.inventory?.reserved ?? 0) > 0);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    subType: p.subType,
    productType: p.productType,
    category: p.category,
    images: p.images,
    priceKobo: cheapest?.priceKobo ?? p.minPriceKobo,
    compareAtKobo: cheapest?.compareAtKobo ?? null,
    discountPercent: cheapest ? discountPercent(cheapest.priceKobo, cheapest.compareAtKobo) : 0,
    defaultVariantId: p.variants.find((v) => (v.inventory?.onHand ?? 0) - (v.inventory?.reserved ?? 0) > 0)?.id ?? cheapest?.id ?? null,
    variantCount: p.variants.length,
    colors: [...colors].map(([name, hex]) => ({ name, hex })),
    capacities,
    inStock,
    ratingAvg: Math.round(p.ratingAvg * 10) / 10,
    ratingCount: p.ratingCount,
    isStudentDeal: p.isStudentDeal,
    isBestSeller: p.isBestSeller,
    isTrending: p.isTrending,
    dealEndsAt: p.dealEndsAt,
    createdAt: p.createdAt,
  };
}

/** Keeps the denormalised min price used for price filtering/sorting in sync. */
export async function recomputeProductPrice(db: Db, productId: string) {
  const agg = await db.productVariant.aggregate({ where: { productId, isActive: true }, _min: { priceKobo: true } });
  await db.product.update({ where: { id: productId }, data: { minPriceKobo: agg._min.priceKobo ?? 0 } });
}

export async function recomputeProductRating(db: Db, productId: string) {
  const agg = await db.review.aggregate({ where: { productId, status: 'PUBLISHED' }, _avg: { rating: true }, _count: true });
  await db.product.update({ where: { id: productId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
}
