import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { imageUpload } from '../../middleware/upload.js';
import { params, query } from '../../utils/validate.js';
import { badRequest, conflict, notFound } from '../../utils/httpError.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { storeImage, type StoredFile } from '../../services/storage/storage.js';
import { recomputeProductRating } from '../catalog/catalog.serializers.js';

export const reviewsRouter = Router({ mergeParams: true });
const slugParam = z.object({ slug: z.string().min(1).max(120) });

reviewsRouter.get('/', async (req, res) => {
  const { slug } = params(req, slugParam);
  const p = query(req, paginationSchema);
  const product = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
  if (!product) throw notFound('Product not found.');
  const where = { productId: product.id, status: 'PUBLISHED' as const };
  const [total, reviews, distribution] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      orderBy: [{ isVerifiedPurchase: 'desc' }, { createdAt: 'desc' }],
      ...toSkipTake(p),
      include: { images: { select: { url: true } }, user: { select: { firstName: true, lastName: true, university: { select: { shortName: true, name: true } } } } },
    }),
    prisma.review.groupBy({ by: ['rating'], where, _count: true }),
  ]);
  res.json({
    ...paged(
      reviews.map((r) => ({
        id: r.id, rating: r.rating, title: r.title, body: r.body, isVerifiedPurchase: r.isVerifiedPurchase, createdAt: r.createdAt,
        images: r.images.map((i) => i.url),
        author: `${r.user.firstName} ${r.user.lastName.charAt(0)}.`,
        university: r.user.university?.shortName ?? r.user.university?.name ?? null,
      })),
      total,
      p,
    ),
    distribution: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, distribution.find((d) => d.rating === n)?._count ?? 0])),
  });
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(10, 'Tell us a bit more (at least 10 characters).').max(2000),
});

reviewsRouter.post('/', requireAuth, imageUpload.array('photos', 3), async (req, res) => {
  const { slug } = params(req, slugParam);
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Some fields are invalid.', parsed.error.flatten());
  const product = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
  if (!product) throw notFound('Product not found.');
  const userId = req.user!.id;
  if (await prisma.review.findUnique({ where: { productId_userId: { productId: product.id, userId } } })) {
    throw conflict('You have already reviewed this product.');
  }
  // Verified purchase: a paid, non-refunded order of this user containing the product.
  const purchase = await prisma.orderItem.findFirst({
    where: { productId: product.id, order: { userId, paymentStatus: 'PAID', status: { notIn: ['CANCELLED', 'REFUNDED'] } } },
    select: { id: true },
  });
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const stored: StoredFile[] = [];
  for (const f of files) stored.push(await storeImage(f.buffer, 'reviews'));
  const review = await prisma.$transaction(async (tx) => {
    const r = await tx.review.create({
      data: {
        productId: product.id, userId, orderItemId: purchase?.id, rating: parsed.data.rating, title: parsed.data.title,
        body: parsed.data.body, isVerifiedPurchase: !!purchase,
        images: { create: stored.map((s) => ({ storageKey: s.key, url: s.url })) },
      },
      include: { images: true },
    });
    await recomputeProductRating(tx, product.id);
    return r;
  });
  res.status(201).json({ review });
});
