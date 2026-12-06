import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { body, params } from '../../utils/validate.js';
import { badRequest } from '../../utils/httpError.js';
import { slugify } from '../../utils/slug.js';

export const adminDeliveryRouter = Router();
adminDeliveryRouter.use(requirePermission('delivery.configure'));
const id = z.object({ id: z.string().uuid() });

const universitySchema = z.object({
  name: z.string().trim().min(3).max(120), shortName: z.string().trim().max(20).nullable().optional(),
  state: z.string().trim().min(2).max(60), city: z.string().trim().min(2).max(80), isActive: z.boolean().optional(),
});
adminDeliveryRouter.get('/universities', async (_req, res) => {
  const data = await prisma.university.findMany({
    orderBy: { name: 'asc' },
    include: { campuses: { orderBy: { name: 'asc' } }, _count: { select: { zones: true, orders: true } } },
  });
  res.json({ data });
});
adminDeliveryRouter.post('/universities', async (req, res) => {
  const input = body(req, universitySchema);
  res.status(201).json({ university: await prisma.university.create({ data: { ...input, slug: slugify(input.name) } }) });
});
adminDeliveryRouter.patch('/universities/:id', async (req, res) => {
  const input = body(req, universitySchema.partial());
  res.json({ university: await prisma.university.update({ where: params(req, id), data: { ...input, slug: input.name ? slugify(input.name) : undefined } }) });
});

const campusSchema = z.object({ universityId: z.string().uuid(), name: z.string().trim().min(2).max(120), isActive: z.boolean().optional() });
adminDeliveryRouter.post('/campuses', async (req, res) => {
  res.status(201).json({ campus: await prisma.campus.create({ data: body(req, campusSchema) }) });
});
adminDeliveryRouter.patch('/campuses/:id', async (req, res) => {
  res.json({ campus: await prisma.campus.update({ where: params(req, id), data: body(req, campusSchema.omit({ universityId: true }).partial()) }) });
});

const zoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(['CAMPUS', 'HOSTEL', 'FACULTY', 'RESIDENTIAL_AREA', 'STANDARD']),
  universityId: z.string().uuid().nullable().optional(),
  campusId: z.string().uuid().nullable().optional(),
  state: z.string().trim().min(2).max(60),
  city: z.string().trim().min(1).max(80), // "*" = whole state
  fee: z.number().int().min(0).max(100_000), // naira
  freeAbove: z.number().int().min(0).nullable().optional(), // naira
  estimatedDays: z.string().trim().max(40).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});
const zoneData = async (z0: Partial<z.infer<typeof zoneSchema>>) => {
  if (z0.campusId) {
    const campus = await prisma.campus.findUnique({ where: { id: z0.campusId } });
    if (!campus) throw badRequest('Campus not found.');
    z0.universityId = campus.universityId;
  }
  const { fee, freeAbove, ...rest } = z0;
  return {
    ...rest,
    feeKobo: fee === undefined ? undefined : fee * 100,
    freeAboveKobo: freeAbove === undefined ? undefined : freeAbove === null ? null : freeAbove * 100,
  };
};
adminDeliveryRouter.get('/zones', async (_req, res) => {
  const data = await prisma.deliveryZone.findMany({
    orderBy: [{ state: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    include: { university: { select: { name: true, shortName: true } }, campus: { select: { name: true } } },
  });
  res.json({ data });
});
adminDeliveryRouter.post('/zones', async (req, res) => {
  const input = body(req, zoneSchema);
  const data = await zoneData(input);
  res.status(201).json({ zone: await prisma.deliveryZone.create({ data: { ...data, name: input.name, type: input.type, state: input.state, city: input.city, feeKobo: input.fee * 100 } }) });
});
adminDeliveryRouter.patch('/zones/:id', async (req, res) => {
  res.json({ zone: await prisma.deliveryZone.update({ where: params(req, id), data: await zoneData(body(req, zoneSchema.partial())) }) });
});
adminDeliveryRouter.delete('/zones/:id', async (req, res) => {
  const { id: zoneId } = params(req, id);
  const used = await prisma.order.count({ where: { deliveryZoneId: zoneId } });
  if (used) await prisma.deliveryZone.update({ where: { id: zoneId }, data: { isActive: false } });
  else await prisma.deliveryZone.delete({ where: { id: zoneId } });
  res.json({ deleted: !used, deactivated: !!used });
});
