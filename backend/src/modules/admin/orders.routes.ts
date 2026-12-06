import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { body, params, query } from '../../utils/validate.js';
import { notFound } from '../../utils/httpError.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { changeStatus, orderDetailInclude, serializeOrder, ALLOWED_TRANSITIONS } from '../orders/orders.service.js';
import { confirmPayment } from '../payments/payments.service.js';

const orderStatuses = ['PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED'] as const;

export const adminOrdersRouter = Router();
const id = z.object({ id: z.string().uuid() });

adminOrdersRouter.get('/', requirePermission('orders.view'), async (req, res) => {
  const q = query(req, paginationSchema.extend({
    q: z.string().trim().max(80).optional(),
    status: z.enum(orderStatuses).optional(),
    paymentStatus: z.enum(['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED']).optional(),
    deliveryStatus: z.enum(['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED']).optional(),
    universityId: z.string().uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }));
  const where: Prisma.OrderWhereInput = {
    ...(q.q ? { OR: [
      { orderNumber: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } },
      { fullName: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q } },
    ] } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.paymentStatus ? { paymentStatus: q.paymentStatus } : {}),
    ...(q.deliveryStatus ? { delivery: { status: q.deliveryStatus } } : {}),
    ...(q.universityId ? { universityId: q.universityId } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
  };
  const [total, data] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where, orderBy: { createdAt: 'desc' }, ...toSkipTake(q),
      select: {
        id: true, orderNumber: true, fullName: true, email: true, phone: true, status: true, paymentStatus: true, totalKobo: true,
        createdAt: true, universityName: true, deliveryZoneName: true, delivery: { select: { status: true } }, _count: { select: { items: true } },
      },
    }),
  ]);
  res.json(paged(data, total, q));
});

adminOrdersRouter.get('/:id', requirePermission('orders.view'), async (req, res) => {
  const order = await prisma.order.findUnique({
    where: params(req, id),
    include: { ...orderDetailInclude, user: { select: { id: true, email: true, firstName: true, lastName: true } }, statusHistory: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { firstName: true, lastName: true } } } } },
  });
  if (!order) throw notFound('Order not found.');
  res.json({
    order: {
      ...serializeOrder(order),
      customer: order.user,
      history: order.statusHistory.map((h) => ({ from: h.fromStatus, to: h.toStatus, note: h.note, at: h.createdAt, actor: h.actor ? `${h.actor.firstName} ${h.actor.lastName}` : null })),
      stockState: order.stockState,
      allowedTransitions: ALLOWED_TRANSITIONS[order.status],
    },
  });
});

adminOrdersRouter.post('/:id/status', requirePermission('orders.manage'), async (req, res) => {
  const input = body(req, z.object({
    status: z.enum(orderStatuses).refine((s) => s !== 'PAID', 'Orders become paid only through verified payment.'),
    note: z.string().trim().max(500).optional(),
    restock: z.boolean().optional(),
    courier: z.string().trim().max(80).optional(),
    riderPhone: z.string().trim().max(20).optional(),
    trackingNote: z.string().trim().max(300).optional(),
  }));
  const order = await changeStatus(params(req, id).id, input, req.user!.id);
  res.json({ order: { id: order.id, status: order.status } });
});

adminOrdersRouter.patch('/:id/delivery', requirePermission('orders.manage'), async (req, res) => {
  const input = body(req, z.object({
    status: z.enum(['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'FAILED']).optional(),
    courier: z.string().trim().max(80).nullable().optional(),
    riderPhone: z.string().trim().max(20).nullable().optional(),
    trackingNote: z.string().trim().max(300).nullable().optional(),
  }));
  const { id: orderId } = params(req, id);
  const delivery = await prisma.delivery.upsert({ where: { orderId }, update: input, create: { orderId, ...input } });
  res.json({ delivery });
});

/** Re-check a payment with Paystack (e.g. if a webhook was missed). */
adminOrdersRouter.post('/:id/reverify-payment', requirePermission('orders.manage'), async (req, res) => {
  const payments = await prisma.payment.findMany({ where: { orderId: params(req, id).id }, orderBy: { createdAt: 'desc' }, take: 5 });
  const results = [];
  for (const p of payments) results.push({ reference: p.reference, outcome: (await confirmPayment(p.reference)).outcome });
  res.json({ results });
});

// ── Customers ──
export const adminCustomersRouter = Router();

adminCustomersRouter.get('/', requirePermission('customers.view'), async (req, res) => {
  const q = query(req, paginationSchema.extend({ q: z.string().trim().max(80).optional() }));
  const where: Prisma.UserWhereInput = {
    role: 'CUSTOMER',
    ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q } }] } : {}),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where, orderBy: { createdAt: 'desc' }, ...toSkipTake(q),
      select: { id: true, email: true, firstName: true, lastName: true, phone: true, isActive: true, createdAt: true, emailVerifiedAt: true, university: { select: { shortName: true, name: true } } },
    }),
  ]);
  const stats = await prisma.order.groupBy({
    by: ['userId'], where: { userId: { in: users.map((u) => u.id) }, paymentStatus: 'PAID' }, _count: true, _sum: { totalKobo: true },
  });
  res.json(paged(users.map((u) => {
    const s = stats.find((x) => x.userId === u.id);
    return { ...u, university: u.university?.shortName ?? u.university?.name ?? null, orderCount: s?._count ?? 0, totalSpentKobo: s?._sum.totalKobo ?? 0 };
  }), total, q));
});

adminCustomersRouter.get('/:id', requirePermission('customers.view'), async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { ...params(req, id), role: 'CUSTOMER' },
    select: {
      id: true, email: true, firstName: true, lastName: true, phone: true, isActive: true, createdAt: true, emailVerifiedAt: true, lastLoginAt: true,
      marketingOptIn: true, referralCode: true, university: { select: { name: true } },
      addresses: true,
      orders: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalKobo: true, createdAt: true } },
    },
  });
  if (!user) throw notFound('Customer not found.');
  const totals = await prisma.order.aggregate({ where: { userId: user.id, paymentStatus: 'PAID' }, _sum: { totalKobo: true }, _count: true });
  res.json({ customer: { ...user, totalSpentKobo: totals._sum.totalKobo ?? 0, paidOrderCount: totals._count } });
});

adminCustomersRouter.patch('/:id', requirePermission('customers.manage'), async (req, res) => {
  const input = body(req, z.object({ isActive: z.boolean().optional(), isAmbassador: z.boolean().optional() }));
  const { id: userId } = params(req, id);
  const user = await prisma.user.update({ where: { id: userId, role: 'CUSTOMER' }, data: input, select: { id: true, isActive: true, isAmbassador: true } });
  if (input.isActive === false) await prisma.session.deleteMany({ where: { userId } });
  res.json({ customer: user });
});
