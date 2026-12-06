import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { params } from '../../utils/validate.js';
import { notFound } from '../../utils/httpError.js';
import { productCardInclude, toProductCard } from '../catalog/catalog.serializers.js';

export const wishlistRouter = Router();
wishlistRouter.use(requireAuth);

const getWishlist = (userId: string) => prisma.wishlist.upsert({ where: { userId }, update: {}, create: { userId } });

async function view(userId: string) {
  const wl = await prisma.wishlist.findUnique({
    where: { userId },
    include: { items: { orderBy: { createdAt: 'desc' }, include: { product: { include: productCardInclude } } } },
  });
  const items = (wl?.items ?? []).filter((i) => i.product.isActive && !i.product.archivedAt);
  return { productIds: items.map((i) => i.productId), products: items.map((i) => toProductCard(i.product)) };
}

wishlistRouter.get('/', async (req, res) => {
  res.json(await view(req.user!.id));
});

wishlistRouter.post('/:productId', async (req, res) => {
  const { productId } = params(req, z.object({ productId: z.string().uuid() }));
  const product = await prisma.product.findFirst({ where: { id: productId, isActive: true, archivedAt: null } });
  if (!product) throw notFound('Product not found.');
  const wl = await getWishlist(req.user!.id);
  await prisma.wishlistItem.upsert({
    where: { wishlistId_productId: { wishlistId: wl.id, productId } },
    update: {},
    create: { wishlistId: wl.id, productId },
  });
  res.status(201).json(await view(req.user!.id));
});

wishlistRouter.delete('/:productId', async (req, res) => {
  const { productId } = params(req, z.object({ productId: z.string().uuid() }));
  const wl = await getWishlist(req.user!.id);
  await prisma.wishlistItem.deleteMany({ where: { wishlistId: wl.id, productId } });
  res.json(await view(req.user!.id));
});
