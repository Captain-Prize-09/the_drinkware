import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { imageUpload } from '../../middleware/upload.js';
import { body, params, query } from '../../utils/validate.js';
import { badRequest } from '../../utils/httpError.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { slugify } from '../../utils/slug.js';
import { storeImage } from '../../services/storage/storage.js';
import { recomputeProductRating } from '../catalog/catalog.serializers.js';

export const adminMarketingRouter = Router();
const id = z.object({ id: z.string().uuid() });
const marketing = requirePermission('marketing.manage');

// ── Coupons ──
const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3–30 letters, numbers, - or _.'),
  description: z.string().trim().max(200).nullable().optional(),
  type: z.enum(['PERCENT', 'FIXED', 'FREE_DELIVERY']),
  value: z.number().int().min(0), // percent, or whole naira for FIXED
  minSubtotal: z.number().int().min(0).default(0), // naira
  maxDiscount: z.number().int().min(1).nullable().optional(), // naira
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  perUserLimit: z.number().int().min(1).nullable().optional(),
  firstOrderOnly: z.boolean().optional(),
  requiresAccount: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
const couponData = (c: Partial<z.infer<typeof couponSchema>>) => {
  if (c.type === 'PERCENT' && c.value !== undefined && (c.value < 1 || c.value > 100)) throw badRequest('Percent discounts must be between 1 and 100.');
  const { minSubtotal, maxDiscount, value, ...rest } = c;
  return {
    ...rest,
    value: value === undefined ? undefined : c.type === 'FIXED' ? value * 100 : value,
    minSubtotalKobo: minSubtotal === undefined ? undefined : minSubtotal * 100,
    maxDiscountKobo: maxDiscount === undefined ? undefined : maxDiscount === null ? null : maxDiscount * 100,
  };
};

adminMarketingRouter.get('/coupons', marketing, async (req, res) => {
  const q = query(req, paginationSchema);
  const [total, data] = await Promise.all([prisma.coupon.count(), prisma.coupon.findMany({ orderBy: { createdAt: 'desc' }, ...toSkipTake(q) })]);
  res.json(paged(data, total, q));
});
adminMarketingRouter.post('/coupons', marketing, async (req, res) => {
  const input = body(req, couponSchema);
  const data = couponData(input);
  res.status(201).json({ coupon: await prisma.coupon.create({ data: { ...data, code: input.code, type: input.type, value: data.value ?? 0 } }) });
});
adminMarketingRouter.patch('/coupons/:id', marketing, async (req, res) => {
  const input = body(req, couponSchema.partial());
  const current = await prisma.coupon.findUniqueOrThrow({ where: params(req, id) });
  res.json({ coupon: await prisma.coupon.update({ where: { id: current.id }, data: couponData({ type: current.type, ...input }) }) });
});

// ── Bundles ──
const bundleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().min(5).max(1000),
  price: z.number().int().min(1),
  compareAtPrice: z.number().int().min(1).nullable().optional(),
  isActive: z.boolean().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  sortOrder: z.number().int().optional(),
  items: z.array(z.object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(10) })).min(2, 'A bundle needs at least two items.').max(10),
});

adminMarketingRouter.get('/bundles', marketing, async (_req, res) => {
  const data = await prisma.bundle.findMany({
    orderBy: { sortOrder: 'asc' },
    include: { items: { include: { variant: { select: { id: true, sku: true, colorName: true, capacityMl: true, priceKobo: true, product: { select: { name: true } } } } } } },
  });
  res.json({ data });
});
adminMarketingRouter.post('/bundles', marketing, async (req, res) => {
  const { items, price, compareAtPrice, ...input } = body(req, bundleSchema);
  const bundle = await prisma.bundle.create({
    data: { ...input, slug: slugify(input.slug || input.name), priceKobo: price * 100, compareAtKobo: compareAtPrice ? compareAtPrice * 100 : null, items: { create: items } },
  });
  res.status(201).json({ bundle });
});
adminMarketingRouter.patch('/bundles/:id', marketing, async (req, res) => {
  const { items, price, compareAtPrice, ...input } = body(req, bundleSchema.partial());
  const { id: bundleId } = params(req, id);
  const bundle = await prisma.$transaction(async (tx) => {
    if (items) {
      await tx.bundleItem.deleteMany({ where: { bundleId } });
      await tx.bundleItem.createMany({ data: items.map((i) => ({ ...i, bundleId })) });
    }
    return tx.bundle.update({
      where: { id: bundleId },
      data: {
        ...input, slug: input.slug ? slugify(input.slug) : undefined,
        priceKobo: price !== undefined ? price * 100 : undefined,
        compareAtKobo: compareAtPrice === undefined ? undefined : compareAtPrice === null ? null : compareAtPrice * 100,
      },
    });
  });
  res.json({ bundle });
});
adminMarketingRouter.post('/bundles/:id/image', marketing, imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Attach an image.');
  const s = await storeImage(req.file.buffer, 'bundles');
  res.json({ bundle: await prisma.bundle.update({ where: params(req, id), data: { imageUrl: s.url } }) });
});
adminMarketingRouter.delete('/bundles/:id', marketing, async (req, res) => {
  const { id: bundleId } = params(req, id);
  const used = await prisma.orderItem.count({ where: { bundleId } });
  if (used) await prisma.bundle.update({ where: { id: bundleId }, data: { isActive: false } });
  else await prisma.bundle.delete({ where: { id: bundleId } });
  res.json({ deleted: !used, deactivated: !!used });
});

// ── Banners ──
const bannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).nullable().optional(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaHref: z.string().trim().max(200).regex(/^\/[^\s]*$/, 'Use an internal link starting with /').nullable().optional(),
  placement: z.enum(['announcement', 'home_hero', 'home_mid']),
  tone: z.enum(['cream', 'coral', 'sage', 'lilac', 'butter', 'sky', 'charcoal']).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  sortOrder: z.number().int().optional(),
});
adminMarketingRouter.get('/banners', marketing, async (_req, res) => {
  res.json({ data: await prisma.banner.findMany({ orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }] }) });
});
adminMarketingRouter.post('/banners', marketing, async (req, res) => {
  res.status(201).json({ banner: await prisma.banner.create({ data: body(req, bannerSchema) }) });
});
adminMarketingRouter.patch('/banners/:id', marketing, async (req, res) => {
  res.json({ banner: await prisma.banner.update({ where: params(req, id), data: body(req, bannerSchema.partial()) }) });
});
adminMarketingRouter.post('/banners/:id/image', marketing, imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Attach an image.');
  const s = await storeImage(req.file.buffer, 'banners');
  res.json({ banner: await prisma.banner.update({ where: params(req, id), data: { imageUrl: s.url } }) });
});
adminMarketingRouter.delete('/banners/:id', marketing, async (req, res) => {
  await prisma.banner.delete({ where: params(req, id) });
  res.status(204).end();
});

// ── Merchandising flags (featured / best sellers / student deals / trending) ──
adminMarketingRouter.post('/merchandising', marketing, async (req, res) => {
  const input = body(req, z.object({
    productIds: z.array(z.string().uuid()).min(1).max(200),
    flag: z.enum(['isFeatured', 'isBestSeller', 'isStudentDeal', 'isTrending']),
    value: z.boolean(),
    dealEndsAt: z.coerce.date().nullable().optional(),
  }));
  const { count } = await prisma.product.updateMany({
    where: { id: { in: input.productIds } },
    data: { [input.flag]: input.value, ...(input.flag === 'isStudentDeal' && input.dealEndsAt !== undefined ? { dealEndsAt: input.dealEndsAt } : {}) },
  });
  res.json({ updated: count });
});

// ── Testimonials ──
const testimonialSchema = z.object({
  name: z.string().trim().min(2).max(60), university: z.string().trim().max(80).nullable().optional(),
  quote: z.string().trim().min(10).max(400), rating: z.number().int().min(1).max(5).optional(),
  isActive: z.boolean().optional(), sortOrder: z.number().int().optional(),
});
adminMarketingRouter.get('/testimonials', marketing, async (_req, res) => {
  res.json({ data: await prisma.testimonial.findMany({ orderBy: { sortOrder: 'asc' } }) });
});
adminMarketingRouter.post('/testimonials', marketing, async (req, res) => {
  res.status(201).json({ testimonial: await prisma.testimonial.create({ data: body(req, testimonialSchema) }) });
});
adminMarketingRouter.patch('/testimonials/:id', marketing, async (req, res) => {
  res.json({ testimonial: await prisma.testimonial.update({ where: params(req, id), data: body(req, testimonialSchema.partial()) }) });
});
adminMarketingRouter.delete('/testimonials/:id', marketing, async (req, res) => {
  await prisma.testimonial.delete({ where: params(req, id) });
  res.status(204).end();
});

// ── Newsletter ──
adminMarketingRouter.get('/newsletter', marketing, async (req, res) => {
  const q = query(req, paginationSchema);
  const [total, data] = await Promise.all([prisma.newsletterSubscriber.count(), prisma.newsletterSubscriber.findMany({ orderBy: { createdAt: 'desc' }, ...toSkipTake(q) })]);
  res.json(paged(data, total, q));
});

// ── Review moderation ──
adminMarketingRouter.get('/reviews', requirePermission('reviews.moderate'), async (req, res) => {
  const q = query(req, paginationSchema.extend({ status: z.enum(['PUBLISHED', 'HIDDEN']).optional() }));
  const where = q.status ? { status: q.status } : {};
  const [total, data] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where, orderBy: { createdAt: 'desc' }, ...toSkipTake(q),
      include: { product: { select: { name: true, slug: true } }, user: { select: { email: true, firstName: true } }, images: { select: { url: true } } },
    }),
  ]);
  res.json(paged(data, total, q));
});
adminMarketingRouter.patch('/reviews/:id', requirePermission('reviews.moderate'), async (req, res) => {
  const { status } = body(req, z.object({ status: z.enum(['PUBLISHED', 'HIDDEN']) }));
  const review = await prisma.$transaction(async (tx) => {
    const r = await tx.review.update({ where: params(req, id), data: { status } });
    await recomputeProductRating(tx, r.productId);
    return r;
  });
  res.json({ review });
});
