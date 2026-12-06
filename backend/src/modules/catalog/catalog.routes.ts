import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { notFound } from '../../utils/httpError.js';
import { body, params, query } from '../../utils/validate.js';
import { email } from '../auth/auth.schemas.js';
import * as catalog from './catalog.service.js';
import { productCardInclude, toProductCard } from './catalog.serializers.js';

export const catalogRouter = Router();
const slugParam = z.object({ slug: z.string().min(1).max(120) });

catalogRouter.get('/home', async (_req, res) => {
  res.json(await catalog.homeData());
});

catalogRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: { _count: { select: { products: { where: { isActive: true, archivedAt: null } } } } },
  });
  res.json({ data: categories.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })) });
});

catalogRouter.get('/categories/:slug', async (req, res) => {
  const { slug } = params(req, slugParam);
  const category = await prisma.category.findFirst({ where: { slug, isActive: true } });
  if (!category) throw notFound('Category not found.');
  res.json({ category });
});

catalogRouter.get('/products', async (req, res) => {
  res.json(await catalog.listProducts(query(req, catalog.listQuerySchema)));
});

catalogRouter.get('/products/facets', async (req, res) => {
  const { category } = query(req, z.object({ category: z.string().max(80).optional() }));
  res.json(await catalog.facets(category));
});

catalogRouter.get('/products/:slug', async (req, res) => {
  const { slug } = params(req, slugParam);
  const product = await catalog.productDetail(slug);
  if (!product) throw notFound('Product not found.');
  res.json({ product });
});

const bundleInclude = {
  items: { include: { variant: { include: { product: { select: { name: true } } } } } },
} as const;

catalogRouter.get('/bundles', async (_req, res) => {
  const now = new Date();
  const bundles = await prisma.bundle.findMany({
    where: { isActive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
    orderBy: { sortOrder: 'asc' },
    include: bundleInclude,
  });
  res.json({ data: bundles.map(catalog.serializeBundle) });
});

catalogRouter.get('/bundles/:slug', async (req, res) => {
  const { slug } = params(req, slugParam);
  const bundle = await prisma.bundle.findFirst({ where: { slug, isActive: true }, include: bundleInclude });
  if (!bundle) throw notFound('Bundle not found.');
  res.json({ bundle: catalog.serializeBundle(bundle) });
});

catalogRouter.get('/deals', async (_req, res) => {
  const products = await prisma.product.findMany({
    where: { ...catalog.visibleProduct, OR: [{ isStudentDeal: true }, { variants: { some: { compareAtKobo: { not: null }, isActive: true } } }] },
    include: productCardInclude,
    orderBy: [{ dealEndsAt: 'asc' }, { soldCount: 'desc' }],
    take: 48,
  });
  res.json({ data: products.map(toProductCard) });
});

catalogRouter.get('/testimonials', async (_req, res) => {
  res.json({ data: await prisma.testimonial.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }) });
});

catalogRouter.post('/newsletter', async (req, res) => {
  const input = body(req, z.object({ email, source: z.string().max(40).optional() }));
  await prisma.newsletterSubscriber.upsert({ where: { email: input.email }, update: {}, create: input });
  res.status(201).json({ ok: true, message: "You're on the list! Watch your inbox for student deals." });
});
