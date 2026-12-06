import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { body, params, query } from '../../utils/validate.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { adjust } from '../inventory/inventory.service.js';
import { variantLabel } from '../checkout/pricing.js';

export const adminInventoryRouter = Router();
adminInventoryRouter.use(requirePermission('inventory.manage'));

adminInventoryRouter.get('/', async (req, res) => {
  const q = query(req, paginationSchema.extend({ q: z.string().max(80).optional(), lowStock: z.enum(['true', 'false']).optional() }));
  let idFilter: string[] | undefined;
  if (q.lowStock === 'true') {
    const rows = await prisma.$queryRaw<{ variant_id: string }[]>`SELECT variant_id FROM inventory WHERE on_hand - reserved <= low_stock_threshold`;
    idFilter = rows.map((r) => r.variant_id);
  }
  const where: Prisma.ProductVariantWhereInput = {
    ...(idFilter ? { id: { in: idFilter } } : {}),
    ...(q.q ? { OR: [{ sku: { contains: q.q, mode: 'insensitive' } }, { product: { name: { contains: q.q, mode: 'insensitive' } } }] } : {}),
  };
  const [total, variants] = await Promise.all([
    prisma.productVariant.count({ where }),
    prisma.productVariant.findMany({
      where, ...toSkipTake(q), orderBy: [{ product: { name: 'asc' } }, { sortOrder: 'asc' }],
      include: { inventory: true, product: { select: { id: true, name: true, archivedAt: true } } },
    }),
  ]);
  res.json(paged(variants.map((v) => ({
    variantId: v.id, sku: v.sku, productId: v.product.id, productName: v.product.name, label: variantLabel(v), isActive: v.isActive && !v.product.archivedAt,
    onHand: v.inventory?.onHand ?? 0, reserved: v.inventory?.reserved ?? 0,
    available: (v.inventory?.onHand ?? 0) - (v.inventory?.reserved ?? 0), lowStockThreshold: v.inventory?.lowStockThreshold ?? 0,
    isLow: (v.inventory?.onHand ?? 0) - (v.inventory?.reserved ?? 0) <= (v.inventory?.lowStockThreshold ?? 0),
  })), total, q));
});

adminInventoryRouter.post('/:variantId/adjust', async (req, res) => {
  const { variantId } = params(req, z.object({ variantId: z.string().uuid() }));
  const input = body(req, z.object({
    delta: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0, 'Change cannot be zero.'),
    type: z.enum(['ADJUSTMENT', 'RESTOCK']).default('ADJUSTMENT'),
    reason: z.string().trim().min(3, 'Give a reason for the adjustment.').max(200),
  }));
  const row = await prisma.$transaction((tx) => adjust(tx, variantId, input.delta, req.user!.id, input.reason, input.type));
  res.json({ onHand: row.on_hand, reserved: row.reserved });
});

adminInventoryRouter.patch('/:variantId', async (req, res) => {
  const { variantId } = params(req, z.object({ variantId: z.string().uuid() }));
  const { lowStockThreshold } = body(req, z.object({ lowStockThreshold: z.number().int().min(0).max(1000) }));
  res.json({ inventory: await prisma.inventory.update({ where: { variantId }, data: { lowStockThreshold } }) });
});

adminInventoryRouter.get('/movements', async (req, res) => {
  const q = query(req, paginationSchema.extend({ variantId: z.string().uuid().optional(), type: z.string().max(30).optional() }));
  const where: Prisma.InventoryMovementWhereInput = {
    ...(q.variantId ? { variantId: q.variantId } : {}),
    ...(q.type ? { type: q.type as Prisma.EnumInventoryMovementTypeFilter['equals'] } : {}),
  };
  const [total, data] = await Promise.all([
    prisma.inventoryMovement.count({ where }),
    prisma.inventoryMovement.findMany({
      where, ...toSkipTake(q), orderBy: { createdAt: 'desc' },
      include: {
        variant: { select: { sku: true, colorName: true, capacityMl: true, optionLabel: true, product: { select: { name: true } } } },
        actor: { select: { firstName: true, lastName: true } },
        order: { select: { orderNumber: true } },
      },
    }),
  ]);
  res.json(paged(data.map((m) => ({
    id: m.id, type: m.type, quantity: m.quantity, onHandAfter: m.onHandAfter, reservedAfter: m.reservedAfter, reason: m.reason, createdAt: m.createdAt,
    sku: m.variant.sku, productName: m.variant.product.name, label: variantLabel(m.variant),
    actor: m.actor ? `${m.actor.firstName} ${m.actor.lastName}` : null, orderNumber: m.order?.orderNumber ?? null,
  })), total, q));
});
