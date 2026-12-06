import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { imageUpload } from '../../middleware/upload.js';
import { body, params, query } from '../../utils/validate.js';
import { badRequest, conflict, notFound } from '../../utils/httpError.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { slugify } from '../../utils/slug.js';
import { storage, storeImage } from '../../services/storage/storage.js';
import { recomputeProductPrice } from '../catalog/catalog.serializers.js';
import { adjust } from '../inventory/inventory.service.js';

export const adminProductsRouter = Router();
adminProductsRouter.use(requirePermission('products.manage'));

const id = z.object({ id: z.string().uuid() });
const naira = z.number().int().min(1).max(10_000_000); // whole naira in the admin API

// ── Categories ──
const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  shortName: z.string().trim().min(2).max(40),
  slug: z.string().trim().max(80).optional(),
  tagline: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

adminProductsRouter.get('/categories', async (_req, res) => {
  const data = await prisma.category.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { products: true } } } });
  res.json({ data });
});
adminProductsRouter.post('/categories', async (req, res) => {
  const input = body(req, categorySchema);
  const category = await prisma.category.create({ data: { ...input, slug: slugify(input.slug || input.name) } });
  res.status(201).json({ category });
});
adminProductsRouter.patch('/categories/:id', async (req, res) => {
  const input = body(req, categorySchema.partial());
  const category = await prisma.category.update({ where: params(req, id), data: { ...input, slug: input.slug ? slugify(input.slug) : undefined } });
  res.json({ category });
});
adminProductsRouter.post('/categories/:id/image', imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Attach an image.');
  const stored = await storeImage(req.file.buffer, 'categories');
  const category = await prisma.category.update({ where: params(req, id), data: { imageUrl: stored.url } });
  res.json({ category });
});

// ── Products ──
const productSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(120).optional(),
  shortDescription: z.string().trim().max(240).nullable().optional(),
  description: z.string().trim().min(10).max(5000),
  productType: z.enum(['BOTTLE', 'CUP', 'ACCESSORY']),
  subType: z.string().trim().max(80).nullable().optional(),
  material: z.string().trim().max(80).nullable().optional(),
  insulation: z.string().trim().max(80).nullable().optional(),
  lidType: z.string().trim().max(80).nullable().optional(),
  strawType: z.string().trim().max(80).nullable().optional(),
  hasHandle: z.boolean().nullable().optional(),
  hasStraw: z.boolean().nullable().optional(),
  temperature: z.enum(['COLD', 'HOT', 'HOT_AND_COLD']).nullable().optional(),
  dimensions: z.string().trim().max(120).nullable().optional(),
  weightGrams: z.number().int().positive().nullable().optional(),
  careInstructions: z.string().trim().max(300).nullable().optional(),
  tags: z.array(z.string().trim().toLowerCase().max(30)).max(20).optional(),
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isBestSeller: z.boolean().optional(),
  isStudentDeal: z.boolean().optional(),
  isTrending: z.boolean().optional(),
  dealEndsAt: z.coerce.date().nullable().optional(),
});

const variantSchema = z.object({
  sku: z.string().trim().toUpperCase().min(3).max(40),
  colorName: z.string().trim().max(40).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  capacityMl: z.number().int().min(50).max(5000).nullable().optional(),
  optionLabel: z.string().trim().max(60).nullable().optional(),
  price: naira,
  compareAtPrice: naira.nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  initialStock: z.number().int().min(0).max(100_000).optional(),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
});

const variantData = (v: Partial<z.infer<typeof variantSchema>>) => {
  if (v.compareAtPrice && v.price && v.compareAtPrice <= v.price) throw badRequest('The previous price must be higher than the current price.');
  return {
    sku: v.sku, colorName: v.colorName, colorHex: v.colorHex, capacityMl: v.capacityMl, optionLabel: v.optionLabel,
    priceKobo: v.price !== undefined ? v.price * 100 : undefined,
    compareAtKobo: v.compareAtPrice === undefined ? undefined : v.compareAtPrice === null ? null : v.compareAtPrice * 100,
    isActive: v.isActive, sortOrder: v.sortOrder,
  };
};

adminProductsRouter.get('/products', async (req, res) => {
  const q = query(req, paginationSchema.extend({
    q: z.string().max(80).optional(),
    category: z.string().uuid().optional(),
    status: z.enum(['active', 'inactive', 'archived', 'all']).default('all'),
  }));
  const where: Prisma.ProductWhereInput = {
    ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { variants: { some: { sku: { contains: q.q, mode: 'insensitive' } } } }] } : {}),
    ...(q.category ? { categoryId: q.category } : {}),
    ...(q.status === 'active' ? { isActive: true, archivedAt: null } : q.status === 'inactive' ? { isActive: false, archivedAt: null } : q.status === 'archived' ? { archivedAt: { not: null } } : {}),
  };
  const [total, data] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where, orderBy: { updatedAt: 'desc' }, ...toSkipTake(q),
      include: {
        category: { select: { name: true } },
        images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { url: true } },
        variants: { select: { id: true, priceKobo: true, inventory: { select: { onHand: true, reserved: true, lowStockThreshold: true } } } },
      },
    }),
  ]);
  res.json(paged(data.map((p) => ({
    id: p.id, name: p.name, slug: p.slug, category: p.category.name, image: p.images[0]?.url ?? null, isActive: p.isActive,
    archivedAt: p.archivedAt, isFeatured: p.isFeatured, isStudentDeal: p.isStudentDeal, isBestSeller: p.isBestSeller, isTrending: p.isTrending,
    minPriceKobo: p.minPriceKobo, soldCount: p.soldCount, variantCount: p.variants.length,
    stock: p.variants.reduce((s, v) => s + (v.inventory ? v.inventory.onHand - v.inventory.reserved : 0), 0),
    lowStock: p.variants.some((v) => v.inventory && v.inventory.onHand - v.inventory.reserved <= v.inventory.lowStockThreshold),
  })), total, q));
});

adminProductsRouter.get('/products/:id', async (req, res) => {
  const product = await prisma.product.findUnique({
    where: params(req, id),
    include: { images: { orderBy: { sortOrder: 'asc' } }, variants: { orderBy: { sortOrder: 'asc' }, include: { inventory: true } }, category: true },
  });
  if (!product) throw notFound('Product not found.');
  res.json({ product });
});

adminProductsRouter.post('/products', async (req, res) => {
  const input = body(req, productSchema.extend({ variants: z.array(variantSchema).min(1).max(40) }));
  const { variants, ...data } = input;
  const product = await prisma.$transaction(async (tx) => {
    const p = await tx.product.create({ data: { ...data, slug: slugify(data.slug || data.name) } });
    for (const [i, v] of variants.entries()) {
      const created = await tx.productVariant.create({ data: { ...variantData(v), sku: v.sku, priceKobo: v.price * 100, productId: p.id, sortOrder: v.sortOrder ?? i } });
      await tx.inventory.create({ data: { variantId: created.id, onHand: 0, lowStockThreshold: v.lowStockThreshold ?? 5 } });
      if (v.initialStock) await adjust(tx, created.id, v.initialStock, req.user!.id, 'Initial stock', 'INITIAL');
    }
    await recomputeProductPrice(tx, p.id);
    return p;
  });
  res.status(201).json({ product });
});

adminProductsRouter.patch('/products/:id', async (req, res) => {
  const input = body(req, productSchema.partial());
  const product = await prisma.product.update({ where: params(req, id), data: { ...input, slug: input.slug ? slugify(input.slug) : undefined } });
  res.json({ product });
});

adminProductsRouter.post('/products/:id/archive', async (req, res) => {
  const product = await prisma.product.update({ where: params(req, id), data: { archivedAt: new Date(), isActive: false } });
  res.json({ product });
});
adminProductsRouter.post('/products/:id/restore', async (req, res) => {
  const product = await prisma.product.update({ where: params(req, id), data: { archivedAt: null, isActive: true } });
  res.json({ product });
});

/** Hard delete only for products that were never ordered; otherwise archive. */
adminProductsRouter.delete('/products/:id', async (req, res) => {
  const { id: productId } = params(req, id);
  const ordered = await prisma.orderItem.count({ where: { productId } });
  if (ordered) throw conflict('This product has orders, so it cannot be deleted. Archive it instead.');
  const inBundle = await prisma.bundleItem.count({ where: { variant: { productId } } });
  if (inBundle) throw conflict('This product is part of a bundle. Remove it from bundles first.');
  const images = await prisma.productImage.findMany({ where: { productId } });
  await prisma.product.delete({ where: { id: productId } });
  await Promise.all(images.map((i) => storage.remove(i.storageKey).catch(() => undefined)));
  res.status(204).end();
});

// ── Variants ──
adminProductsRouter.post('/products/:id/variants', async (req, res) => {
  const { id: productId } = params(req, id);
  const v = body(req, variantSchema);
  const variant = await prisma.$transaction(async (tx) => {
    const created = await tx.productVariant.create({ data: { ...variantData(v), sku: v.sku, priceKobo: v.price * 100, productId } });
    await tx.inventory.create({ data: { variantId: created.id, lowStockThreshold: v.lowStockThreshold ?? 5 } });
    if (v.initialStock) await adjust(tx, created.id, v.initialStock, req.user!.id, 'Initial stock', 'INITIAL');
    await recomputeProductPrice(tx, productId);
    return created;
  });
  res.status(201).json({ variant });
});

adminProductsRouter.patch('/variants/:id', async (req, res) => {
  const v = body(req, variantSchema.omit({ initialStock: true }).partial());
  const variant = await prisma.$transaction(async (tx) => {
    const current = await tx.productVariant.findUniqueOrThrow({ where: params(req, id) });
    const data = variantData({ ...v, price: v.price ?? current.priceKobo / 100 });
    const updated = await tx.productVariant.update({ where: { id: current.id }, data });
    if (v.lowStockThreshold !== undefined) await tx.inventory.update({ where: { variantId: current.id }, data: { lowStockThreshold: v.lowStockThreshold } });
    await recomputeProductPrice(tx, current.productId);
    return updated;
  });
  res.json({ variant });
});

adminProductsRouter.delete('/variants/:id', async (req, res) => {
  const { id: variantId } = params(req, id);
  const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  const used = (await prisma.orderItem.count({ where: { variantId } })) + (await prisma.bundleItem.count({ where: { variantId } }));
  if (used) {
    await prisma.productVariant.update({ where: { id: variantId }, data: { isActive: false } });
  } else {
    await prisma.productVariant.delete({ where: { id: variantId } });
  }
  await recomputeProductPrice(prisma, variant.productId);
  res.json({ deleted: !used, deactivated: !!used });
});

// ── Images ──
adminProductsRouter.post('/products/:id/images', imageUpload.array('images', 8), async (req, res) => {
  const { id: productId } = params(req, id);
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw badRequest('Attach at least one image (JPEG, PNG or WebP).');
  const product = await prisma.product.findUnique({ where: { id: productId }, select: { name: true } });
  if (!product) throw notFound('Product not found.');
  const last = await prisma.productImage.aggregate({ where: { productId }, _max: { sortOrder: true } });
  let sort = (last._max.sortOrder ?? -1) + 1;
  const created = [];
  for (const f of files) {
    const s = await storeImage(f.buffer, 'products');
    created.push(await prisma.productImage.create({ data: { productId, storageKey: s.key, url: s.url, width: s.width, height: s.height, alt: product.name, sortOrder: sort++ } }));
  }
  res.status(201).json({ images: created });
});

adminProductsRouter.patch('/images/:id', async (req, res) => {
  const input = body(req, z.object({ alt: z.string().max(160).optional(), sortOrder: z.number().int().optional(), variantId: z.string().uuid().nullable().optional() }));
  res.json({ image: await prisma.productImage.update({ where: params(req, id), data: input }) });
});

adminProductsRouter.delete('/images/:id', async (req, res) => {
  const image = await prisma.productImage.delete({ where: params(req, id) });
  await storage.remove(image.storageKey).catch(() => undefined);
  res.status(204).end();
});
