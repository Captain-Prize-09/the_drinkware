import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { hasPermission, requirePermission } from '../../middleware/auth.js';
import { query } from '../../utils/validate.js';
import { forbidden } from '../../utils/httpError.js';
import { variantLabel } from '../checkout/pricing.js';

export const adminDashboardRouter = Router();
const PAID_STATES = ['PAID', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

adminDashboardRouter.get('/dashboard', requirePermission('dashboard.view'), async (req, res) => {
  const paid = { paymentStatus: 'PAID' as const, status: { in: [...PAID_STATES] } };
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [revenue, revenue30, totalOrders, pending, completed, customers, best, lowStock, recent, daily] = await Promise.all([
    prisma.order.aggregate({ where: paid, _sum: { totalKobo: true }, _count: true }),
    prisma.order.aggregate({ where: { ...paid, paidAt: { gte: since } }, _sum: { totalKobo: true }, _count: true }),
    prisma.order.count(),
    prisma.order.count({ where: { status: { in: ['PAID', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH'] } } }),
    prisma.order.count({ where: { status: 'DELIVERED' } }),
    prisma.user.count({ where: { role: 'CUSTOMER' } }),
    prisma.orderItem.groupBy({
      by: ['productId', 'productName'], where: { productId: { not: null }, order: paid }, _sum: { quantity: true, lineTotalKobo: true },
      orderBy: { _sum: { quantity: 'desc' } }, take: 5,
    }),
    prisma.$queryRaw<{ variant_id: string; available: number; threshold: number }[]>`
      SELECT variant_id, on_hand - reserved AS available, low_stock_threshold AS threshold FROM inventory
      WHERE on_hand - reserved <= low_stock_threshold ORDER BY on_hand - reserved ASC LIMIT 8`,
    prisma.order.findMany({
      orderBy: { createdAt: 'desc' }, take: 8,
      select: { id: true, orderNumber: true, fullName: true, status: true, paymentStatus: true, totalKobo: true, createdAt: true },
    }),
    prisma.$queryRaw<{ day: Date; revenue: bigint; orders: bigint }[]>`
      SELECT date_trunc('day', paid_at) AS day, SUM(total_kobo)::bigint AS revenue, COUNT(*)::bigint AS orders
      FROM orders WHERE payment_status = 'PAID' AND paid_at >= ${since} GROUP BY 1 ORDER BY 1`,
  ]);
  const lowVariants = await prisma.productVariant.findMany({
    where: { id: { in: lowStock.map((l) => l.variant_id) } },
    select: { id: true, sku: true, colorName: true, capacityMl: true, optionLabel: true, product: { select: { id: true, name: true } } },
  });
  const canSeeMoney = hasPermission(req.user!.role, 'reports.sales');
  res.json({
    totals: {
      revenueKobo: canSeeMoney ? revenue._sum.totalKobo ?? 0 : null,
      revenue30dKobo: canSeeMoney ? revenue30._sum.totalKobo ?? 0 : null,
      sales: revenue._count,
      sales30d: revenue30._count,
      orders: totalOrders,
      pendingOrders: pending,
      completedOrders: completed,
      customers,
    },
    bestSellers: best.map((b) => ({ productId: b.productId, name: b.productName, units: b._sum.quantity ?? 0, revenueKobo: canSeeMoney ? b._sum.lineTotalKobo ?? 0 : null })),
    lowStock: lowStock.map((l) => {
      const v = lowVariants.find((x) => x.id === l.variant_id);
      return { variantId: l.variant_id, sku: v?.sku, productId: v?.product.id, productName: v?.product.name, label: v ? variantLabel(v) : null, available: Number(l.available), threshold: Number(l.threshold) };
    }),
    recentOrders: recent,
    daily: canSeeMoney ? daily.map((d) => ({ day: d.day, revenueKobo: Number(d.revenue), orders: Number(d.orders) })) : [],
  });
});

const range = z.object({
  from: z.coerce.date().default(() => new Date(Date.now() - 30 * 86_400_000)),
  to: z.coerce.date().default(() => new Date()),
  groupBy: z.enum(['day', 'week', 'month']).default('day'),
});

const reportPermission = { sales: 'reports.sales', revenue: 'reports.sales', orders: 'reports.sales', products: 'reports.sales', inventory: 'reports.inventory', customers: 'reports.customers' } as const;

adminDashboardRouter.get('/reports/:type', requirePermission('dashboard.view'), async (req, res) => {
  const type = z.enum(['sales', 'revenue', 'orders', 'products', 'inventory', 'customers']).parse(req.params.type);
  if (!hasPermission(req.user!.role, reportPermission[type])) throw forbidden();
  const { from, to, groupBy } = query(req, range);
  const trunc = Prisma.raw(`'${groupBy}'`); // from a closed enum, safe to inline

  if (type === 'sales' || type === 'revenue') {
    const rows = await prisma.$queryRaw<{ period: Date; orders: bigint; gross: bigint; discounts: bigint; delivery: bigint; net: bigint }[]>`
      SELECT date_trunc(${trunc}, paid_at) AS period, COUNT(*)::bigint AS orders, SUM(subtotal_kobo)::bigint AS gross,
             SUM(discount_kobo)::bigint AS discounts, SUM(delivery_fee_kobo)::bigint AS delivery, SUM(total_kobo)::bigint AS net
      FROM orders WHERE payment_status = 'PAID' AND paid_at BETWEEN ${from} AND ${to} GROUP BY 1 ORDER BY 1`;
    const refunds = await prisma.order.aggregate({ where: { status: 'REFUNDED', updatedAt: { gte: from, lte: to } }, _sum: { totalKobo: true }, _count: true });
    return res.json({
      type, from, to,
      rows: rows.map((r) => ({ period: r.period, orders: Number(r.orders), grossKobo: Number(r.gross), discountsKobo: Number(r.discounts), deliveryKobo: Number(r.delivery), netKobo: Number(r.net) })),
      refunds: { count: refunds._count, totalKobo: refunds._sum.totalKobo ?? 0 },
    });
  }
  if (type === 'orders') {
    const [byStatus, byUniversity, byZone] = await Promise.all([
      prisma.order.groupBy({ by: ['status'], where: { createdAt: { gte: from, lte: to } }, _count: true, _sum: { totalKobo: true } }),
      prisma.order.groupBy({ by: ['universityName'], where: { createdAt: { gte: from, lte: to }, paymentStatus: 'PAID' }, _count: true, _sum: { totalKobo: true }, orderBy: { _count: { universityName: 'desc' } }, take: 15 }),
      prisma.order.groupBy({ by: ['deliveryZoneName'], where: { createdAt: { gte: from, lte: to }, paymentStatus: 'PAID' }, _count: true, orderBy: { _count: { deliveryZoneName: 'desc' } }, take: 15 }),
    ]);
    return res.json({
      type, from, to,
      byStatus: byStatus.map((s) => ({ status: s.status, count: s._count, totalKobo: s._sum.totalKobo ?? 0 })),
      byUniversity: byUniversity.map((u) => ({ university: u.universityName ?? 'Off-campus', count: u._count, totalKobo: u._sum.totalKobo ?? 0 })),
      byZone: byZone.map((z0) => ({ zone: z0.deliveryZoneName, count: z0._count })),
    });
  }
  if (type === 'products') {
    const rows = await prisma.orderItem.groupBy({
      by: ['productId', 'productName'], where: { order: { paymentStatus: 'PAID', paidAt: { gte: from, lte: to } } },
      _sum: { quantity: true, lineTotalKobo: true }, orderBy: { _sum: { lineTotalKobo: 'desc' } }, take: 50,
    });
    return res.json({ type, from, to, rows: rows.map((r) => ({ productId: r.productId, name: r.productName, units: r._sum.quantity ?? 0, revenueKobo: r._sum.lineTotalKobo ?? 0 })) });
  }
  if (type === 'inventory') {
    const rows = await prisma.$queryRaw<{ product: string; sku: string; on_hand: number; reserved: number; threshold: number; value: bigint }[]>`
      SELECT p.name AS product, v.sku, i.on_hand, i.reserved, i.low_stock_threshold AS threshold, (i.on_hand * v.price_kobo)::bigint AS value
      FROM inventory i JOIN product_variants v ON v.id = i.variant_id JOIN products p ON p.id = v.product_id
      WHERE p.archived_at IS NULL ORDER BY (i.on_hand - i.reserved) ASC`;
    const movements = await prisma.inventoryMovement.groupBy({ by: ['type'], where: { createdAt: { gte: from, lte: to } }, _sum: { quantity: true }, _count: true });
    return res.json({
      type, from, to,
      rows: rows.map((r) => ({ product: r.product, sku: r.sku, onHand: r.on_hand, reserved: r.reserved, available: r.on_hand - r.reserved, threshold: r.threshold, stockValueKobo: Number(r.value) })),
      stockValueKobo: rows.reduce((s, r) => s + Number(r.value), 0),
      movements: movements.map((m) => ({ type: m.type, count: m._count, quantity: m._sum.quantity ?? 0 })),
    });
  }
  // customers
  const [newCustomers, top, repeat] = await Promise.all([
    prisma.user.count({ where: { role: 'CUSTOMER', createdAt: { gte: from, lte: to } } }),
    prisma.order.groupBy({ by: ['email'], where: { paymentStatus: 'PAID', paidAt: { gte: from, lte: to } }, _count: true, _sum: { totalKobo: true }, orderBy: { _sum: { totalKobo: 'desc' } }, take: 20 }),
    prisma.$queryRaw<{ repeat: bigint; total: bigint }[]>`
      SELECT COUNT(*) FILTER (WHERE n > 1)::bigint AS repeat, COUNT(*)::bigint AS total
      FROM (SELECT lower(email) e, COUNT(*) n FROM orders WHERE payment_status = 'PAID' GROUP BY 1) t`,
  ]);
  return res.json({
    type, from, to, newCustomers,
    repeatCustomers: Number(repeat[0]?.repeat ?? 0), payingCustomers: Number(repeat[0]?.total ?? 0),
    top: top.map((t) => ({ email: t.email, orders: t._count, totalKobo: t._sum.totalKobo ?? 0 })),
  });
});
