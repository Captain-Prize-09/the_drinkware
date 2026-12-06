import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { body, params, query } from '../../utils/validate.js';
import { badRequest, notFound } from '../../utils/httpError.js';
import { paged, paginationSchema, toSkipTake } from '../../utils/pagination.js';
import { nigerianPhone, password } from '../auth/auth.schemas.js';
import { hashPassword } from '../auth/auth.service.js';
import { orderDetailInclude, serializeOrder } from '../orders/orders.service.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.patch('/profile', async (req, res) => {
  const input = body(
    req,
    z.object({
      firstName: z.string().trim().min(1).max(60).optional(),
      lastName: z.string().trim().min(1).max(60).optional(),
      phone: nigerianPhone.nullable().optional(),
      universityId: z.string().uuid().nullable().optional(),
      marketingOptIn: z.boolean().optional(),
    }),
  );
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: input,
    select: { id: true, email: true, firstName: true, lastName: true, phone: true, universityId: true, marketingOptIn: true },
  });
  res.json({ user });
});

accountRouter.post('/password', async (req, res) => {
  const input = body(req, z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }));
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) throw badRequest('Your current password is incorrect.');
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.newPassword) } }),
    // keep this session, sign out all others
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: req.sessionId } } }),
  ]);
  res.json({ ok: true });
});

// ── Addresses ──
const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().min(2).max(120),
  phone: nigerianPhone,
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(60),
  universityId: z.string().uuid().nullable().optional(),
  campusId: z.string().uuid().nullable().optional(),
  deliveryZoneId: z.string().uuid().nullable().optional(),
  hostel: z.string().trim().max(120).nullable().optional(),
  instructions: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
});
const idParam = z.object({ id: z.string().uuid() });

accountRouter.get('/addresses', async (req, res) => {
  const data = await prisma.address.findMany({ where: { userId: req.user!.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  res.json({ data });
});

accountRouter.post('/addresses', async (req, res) => {
  const input = body(req, addressSchema);
  const userId = req.user!.id;
  const address = await prisma.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    if (count >= 10) throw badRequest('You can save up to 10 addresses.');
    const isDefault = input.isDefault ?? count === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.address.create({ data: { ...input, isDefault, userId } });
  });
  res.status(201).json({ address });
});

accountRouter.patch('/addresses/:id', async (req, res) => {
  const { id } = params(req, idParam);
  const input = body(req, addressSchema.partial());
  const userId = req.user!.id;
  const address = await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({ where: { id, userId } });
    if (!existing) throw notFound('Address not found.');
    if (input.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.address.update({ where: { id }, data: input });
  });
  res.json({ address });
});

accountRouter.delete('/addresses/:id', async (req, res) => {
  const { id } = params(req, idParam);
  const { count } = await prisma.address.deleteMany({ where: { id, userId: req.user!.id } });
  if (!count) throw notFound('Address not found.');
  res.status(204).end();
});

// ── Orders (always scoped to the signed-in user) ──
accountRouter.get('/orders', async (req, res) => {
  const p = query(req, paginationSchema);
  const where = { userId: req.user!.id };
  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...toSkipTake(p),
      select: {
        id: true, orderNumber: true, status: true, paymentStatus: true, totalKobo: true, createdAt: true,
        items: { select: { productName: true, imageUrl: true, quantity: true }, take: 3 },
        _count: { select: { items: true } },
      },
    }),
  ]);
  res.json(paged(orders, total, p));
});

accountRouter.get('/orders/:orderNumber', async (req, res) => {
  const { orderNumber } = params(req, z.object({ orderNumber: z.string().max(30) }));
  const order = await prisma.order.findFirst({ where: { orderNumber, userId: req.user!.id }, include: orderDetailInclude });
  if (!order) throw notFound('Order not found.');
  res.json({ order: serializeOrder(order) });
});
