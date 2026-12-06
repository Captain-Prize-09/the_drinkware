import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { productCardInclude, toProductCard } from './catalog.serializers.js';

const csv = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean)));

export const listQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  minPrice: z.coerce.number().int().min(0).optional(), // naira
  maxPrice: z.coerce.number().int().min(0).optional(), // naira
  color: csv,
  material: csv,
  capacity: csv, // e.g. "500" or "500-750"
  inStock: z.enum(['true', 'false']).optional(),
  deal: z.enum(['true', 'false']).optional(),
  type: z.enum(['BOTTLE', 'CUP', 'ACCESSORY']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular', 'rating']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const visibleProduct: Prisma.ProductWhereInput = { isActive: true, archivedAt: null, category: { isActive: true } };

async function inStockProductIds(): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ product_id: string }[]>`
    SELECT DISTINCT v.product_id FROM product_variants v JOIN inventory i ON i.variant_id = v.id
    WHERE v.is_active AND i.on_hand - i.reserved > 0`;
  return rows.map((r) => r.product_id);
}

export async function buildWhere(q: Omit<ListQuery, 'sort' | 'page' | 'pageSize'>): Promise<Prisma.ProductWhereInput> {
  const and: Prisma.ProductWhereInput[] = [visibleProduct];
  if (q.q) {
    const terms = q.q.split(/\s+/).slice(0, 5);
    for (const term of terms) {
      and.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { subType: { contains: term, mode: 'insensitive' } },
          { material: { contains: term, mode: 'insensitive' } },
          { tags: { has: term.toLowerCase() } },
          { category: { name: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }
  }
  if (q.category) and.push({ category: { slug: q.category } });
  if (q.type) and.push({ productType: q.type });
  if (q.minPrice !== undefined) and.push({ minPriceKobo: { gte: q.minPrice * 100 } });
  if (q.maxPrice !== undefined) and.push({ minPriceKobo: { lte: q.maxPrice * 100 } });
  if (q.material.length) and.push({ OR: q.material.map((m) => ({ material: { equals: m, mode: 'insensitive' as const } })) });
  // Colour and capacity must match the same variant (e.g. "Lilac in 750ml").
  const variantAnd: Prisma.ProductVariantWhereInput[] = [];
  if (q.color.length) variantAnd.push({ OR: q.color.map((c) => ({ colorName: { equals: c, mode: 'insensitive' as const } })) });
  if (q.capacity.length) {
    const ranges = q.capacity
      .map((c) => {
        const [a, b] = c.split('-').map((n) => Number.parseInt(n, 10));
        if (!Number.isFinite(a)) return null;
        return { capacityMl: Number.isFinite(b) ? { gte: a, lte: b } : { equals: a } };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (ranges.length) variantAnd.push({ OR: ranges });
  }
  if (variantAnd.length) and.push({ variants: { some: { isActive: true, AND: variantAnd } } });
  if (q.deal === 'true') {
    and.push({ OR: [{ isStudentDeal: true }, { variants: { some: { isActive: true, compareAtKobo: { not: null } } } }] });
  }
  if (q.inStock === 'true') and.push({ id: { in: await inStockProductIds() } });
  return { AND: and };
}

const orderBy: Record<ListQuery['sort'], Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  price_asc: [{ minPriceKobo: 'asc' }, { id: 'asc' }],
  price_desc: [{ minPriceKobo: 'desc' }, { id: 'asc' }],
  popular: [{ soldCount: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }],
  rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }],
};

export async function listProducts(q: ListQuery) {
  const where = await buildWhere(q);
  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, orderBy: orderBy[q.sort], include: productCardInclude, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  return {
    data: products.map(toProductCard),
    meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
  };
}

export async function facets(category?: string) {
  const where: Prisma.ProductWhereInput = { ...visibleProduct, ...(category ? { category: { slug: category } } : {}) };
  const [materials, colors, capacities, price] = await Promise.all([
    prisma.product.groupBy({ by: ['material'], where: { ...where, material: { not: null } }, _count: true, orderBy: { material: 'asc' } }),
    prisma.productVariant.groupBy({ by: ['colorName', 'colorHex'], where: { isActive: true, colorName: { not: null }, product: where }, _count: true, orderBy: { colorName: 'asc' } }),
    prisma.productVariant.groupBy({ by: ['capacityMl'], where: { isActive: true, capacityMl: { not: null }, product: where }, _count: true, orderBy: { capacityMl: 'asc' } }),
    prisma.product.aggregate({ where, _min: { minPriceKobo: true }, _max: { minPriceKobo: true } }),
  ]);
  const colorMap = new Map<string, string | null>();
  for (const c of colors) if (c.colorName && !colorMap.has(c.colorName)) colorMap.set(c.colorName, c.colorHex);
  return {
    materials: materials.map((m) => m.material!),
    colors: [...colorMap].map(([name, hex]) => ({ name, hex })),
    capacities: capacities.map((c) => c.capacityMl!),
    priceRange: { minKobo: price._min.minPriceKobo ?? 0, maxKobo: price._max.minPriceKobo ?? 0 },
  };
}

export async function productDetail(slug: string) {
  const p = await prisma.product.findFirst({
    where: { slug, ...visibleProduct },
    include: {
      category: { select: { slug: true, name: true, shortName: true } },
      images: { orderBy: { sortOrder: 'asc' }, select: { id: true, url: true, alt: true, variantId: true } },
      variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' }, include: { inventory: true } },
    },
  });
  if (!p) return null;
  const variants = p.variants.map((v) => {
    const available = v.inventory ? Math.max(0, v.inventory.onHand - v.inventory.reserved) : 0;
    return {
      id: v.id,
      sku: v.sku,
      colorName: v.colorName,
      colorHex: v.colorHex,
      capacityMl: v.capacityMl,
      optionLabel: v.optionLabel,
      priceKobo: v.priceKobo,
      compareAtKobo: v.compareAtKobo,
      available: Math.min(available, 50),
      stockStatus: available === 0 ? 'out_of_stock' : available <= (v.inventory?.lowStockThreshold ?? 5) ? 'low_stock' : 'in_stock',
    };
  });
  // Only expose attributes relevant to this kind of product.
  const attributes: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null | undefined) => value && attributes.push({ label, value });
  const yesNo = (v: boolean | null) => (v === null ? null : v ? 'Yes' : 'No');
  const temp = { COLD: 'Cold drinks', HOT: 'Hot drinks', HOT_AND_COLD: 'Hot & cold' } as const;
  const caps = [...new Set(variants.map((v) => v.capacityMl).filter(Boolean))].sort((a, b) => a! - b!);
  add('Capacity', caps.length ? caps.map((c) => `${c}ml`).join(', ') : null);
  add('Material', p.material);
  if (p.productType === 'BOTTLE') {
    add('Insulation', p.insulation);
    add('Lid type', p.lidType);
    add('Handle', yesNo(p.hasHandle));
    add('Straw', yesNo(p.hasStraw));
  } else if (p.productType === 'CUP') {
    add('Straw type', p.strawType);
    add('Lid type', p.lidType);
    add('Handle', yesNo(p.hasHandle));
    add('Insulation', p.insulation);
  }
  add('Hot / cold', p.temperature ? temp[p.temperature] : null);
  add('Dimensions', p.dimensions);
  add('Care', p.careInstructions);

  const related = await prisma.product.findMany({
    where: { ...visibleProduct, categoryId: p.categoryId, id: { not: p.id } },
    include: productCardInclude,
    orderBy: { soldCount: 'desc' },
    take: 4,
  });

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    subType: p.subType,
    productType: p.productType,
    shortDescription: p.shortDescription,
    description: p.description,
    category: p.category,
    images: p.images,
    variants,
    attributes,
    tags: p.tags,
    ratingAvg: Math.round(p.ratingAvg * 10) / 10,
    ratingCount: p.ratingCount,
    isStudentDeal: p.isStudentDeal,
    dealEndsAt: p.dealEndsAt,
    related: related.map(toProductCard),
  };
}

const cards = (where: Prisma.ProductWhereInput, order: Prisma.ProductOrderByWithRelationInput[], take = 8) =>
  prisma.product.findMany({ where: { ...visibleProduct, ...where }, orderBy: order, include: productCardInclude, take }).then((r) => r.map(toProductCard));

export async function homeData() {
  const now = new Date();
  const liveWindow = { AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] };
  const [categories, trending, bestSellers, newArrivals, studentDeals, featured, bundles, banners, testimonials] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { products: { where: { isActive: true, archivedAt: null } } } } },
    }),
    cards({ isTrending: true }, [{ soldCount: 'desc' }]),
    cards({ OR: [{ isBestSeller: true }, { soldCount: { gt: 0 } }] }, [{ isBestSeller: 'desc' }, { soldCount: 'desc' }]),
    cards({}, [{ createdAt: 'desc' }]),
    cards({ isStudentDeal: true }, [{ minPriceKobo: 'asc' }]),
    cards({ isFeatured: true }, [{ updatedAt: 'desc' }], 6),
    prisma.bundle.findMany({ where: { isActive: true, ...liveWindow }, orderBy: { sortOrder: 'asc' }, include: { items: { include: { variant: { include: { product: { select: { name: true } } } } } } }, take: 8 }),
    prisma.banner.findMany({ where: { isActive: true, ...liveWindow }, orderBy: { sortOrder: 'asc' } }),
    prisma.testimonial.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, take: 6 }),
  ]);
  return {
    categories: categories.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })),
    trending,
    bestSellers,
    newArrivals,
    studentDeals,
    featured,
    bundles: bundles.map(serializeBundle),
    banners,
    testimonials,
  };
}

export function serializeBundle(b: Prisma.BundleGetPayload<{ include: { items: { include: { variant: { include: { product: { select: { name: true } } } } } } } }>) {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    description: b.description,
    priceKobo: b.priceKobo,
    compareAtKobo: b.compareAtKobo,
    imageUrl: b.imageUrl,
    endsAt: b.endsAt,
    items: b.items.map((i) => ({
      quantity: i.quantity,
      name: i.variant.product.name,
      label: [i.variant.colorName, i.variant.capacityMl ? `${i.variant.capacityMl}ml` : null].filter(Boolean).join(' / '),
    })),
  };
}
