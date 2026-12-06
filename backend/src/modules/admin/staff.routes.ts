import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { body, params } from '../../utils/validate.js';
import { badRequest, conflict } from '../../utils/httpError.js';
import { email, password } from '../auth/auth.schemas.js';
import { hashPassword } from '../auth/auth.service.js';

export const adminStaffRouter = Router();
adminStaffRouter.use(requirePermission('staff.manage'));
const staffRoles = z.enum(['ADMIN', 'INVENTORY_MANAGER', 'ORDER_MANAGER']);
const select = { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true };

adminStaffRouter.get('/', async (_req, res) => {
  res.json({ data: await prisma.user.findMany({ where: { role: { not: 'CUSTOMER' } }, orderBy: { createdAt: 'asc' }, select }) });
});

adminStaffRouter.post('/', async (req, res) => {
  const input = body(req, z.object({ email, password, firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60), role: staffRoles }));
  if (await prisma.user.findFirst({ where: { email: { equals: input.email, mode: 'insensitive' } } })) throw conflict('A user with this email already exists.');
  const { password: pw, ...rest } = input;
  const user = await prisma.user.create({ data: { ...rest, passwordHash: await hashPassword(pw), emailVerifiedAt: new Date() }, select });
  res.status(201).json({ user });
});

adminStaffRouter.patch('/:id', async (req, res) => {
  const { id } = params(req, z.object({ id: z.string().uuid() }));
  const input = body(req, z.object({ role: z.enum(['ADMIN', 'INVENTORY_MANAGER', 'ORDER_MANAGER', 'CUSTOMER']).optional(), isActive: z.boolean().optional() }));
  if (id === req.user!.id) throw badRequest('You cannot change your own role or status.');
  const user = await prisma.user.update({ where: { id }, data: input, select });
  if (input.isActive === false || input.role) await prisma.session.deleteMany({ where: { userId: id } });
  res.json({ user });
});
