import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { query } from '../../utils/validate.js';

export const deliveryRouter = Router();

deliveryRouter.get('/universities', async (_req, res) => {
  const universities = await prisma.university.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, shortName: true, state: true, city: true, campuses: { where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } } },
  });
  res.json({ data: universities });
});

deliveryRouter.get('/states', async (_req, res) => {
  const rows = await prisma.deliveryZone.findMany({ where: { isActive: true }, distinct: ['state'], select: { state: true }, orderBy: { state: 'asc' } });
  res.json({ data: rows.map((r) => r.state) });
});

/**
 * Zones available for a delivery destination:
 *  - campus zones (hostels, faculties, campus gate) for the chosen university/campus
 *  - standard / residential zones for the chosen state and city
 */
deliveryRouter.get('/zones', async (req, res) => {
  const q = query(
    req,
    z.object({
      universityId: z.string().uuid().optional(),
      campusId: z.string().uuid().optional(),
      state: z.string().max(60).optional(),
      city: z.string().max(80).optional(),
    }),
  );
  const or: Prisma.DeliveryZoneWhereInput[] = [];
  if (q.campusId) or.push({ campusId: q.campusId });
  if (q.universityId) or.push({ universityId: q.universityId, campusId: null });
  if (q.state) {
    or.push({
      universityId: null,
      state: { equals: q.state, mode: 'insensitive' },
      ...(q.city ? { OR: [{ city: { equals: q.city, mode: 'insensitive' } }, { city: '*' }] } : {}),
    });
  }
  if (!or.length) return res.json({ data: [] });
  const zones = await prisma.deliveryZone.findMany({
    where: { isActive: true, OR: or },
    orderBy: [{ sortOrder: 'asc' }, { feeKobo: 'asc' }],
    select: { id: true, name: true, type: true, feeKobo: true, freeAboveKobo: true, estimatedDays: true, state: true, city: true, universityId: true, campusId: true },
  });
  res.json({ data: zones });
});
