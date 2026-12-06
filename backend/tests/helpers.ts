import request from 'supertest';
import type { Express } from 'express';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { setGateway, type PaymentGateway, type VerifyResult } from '../src/services/paystack/paystack.js';

export const app: Express = createApp();

/** A cookie-preserving client that sends the CSRF header on every mutating request. */
export async function client() {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/auth/csrf');
  const token: string = res.body.csrfToken;
  return {
    agent,
    csrf: token,
    get: (url: string) => agent.get(url),
    post: (url: string, body?: object) => agent.post(url).set('x-csrf-token', token).send(body ?? {}),
    patch: (url: string, body?: object) => agent.patch(url).set('x-csrf-token', token).send(body ?? {}),
    delete: (url: string) => agent.delete(url).set('x-csrf-token', token),
    upload: (url: string) => agent.post(url).set('x-csrf-token', token),
  };
}
export type Client = Awaited<ReturnType<typeof client>>;

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

let counter = 0;
export async function createUser(role: 'CUSTOMER' | 'ADMIN' | 'INVENTORY_MANAGER' | 'ORDER_MANAGER' = 'CUSTOMER', password = 'Password123') {
  counter++;
  return prisma.user.create({
    data: {
      email: `${role.toLowerCase()}${counter}-${Date.now()}@example.com`,
      passwordHash: await bcrypt.hash(password, 4),
      firstName: 'Test',
      lastName: role,
      role,
    },
  });
}

export async function signedInClient(role: 'CUSTOMER' | 'ADMIN' | 'INVENTORY_MANAGER' | 'ORDER_MANAGER' = 'CUSTOMER') {
  const user = await createUser(role);
  const c = await client();
  const res = await c.post('/api/v1/auth/login', { email: user.email, password: 'Password123' });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { c, user };
}

/** Minimal catalogue: one category, one product with two variants, delivery config and a coupon. */
export async function seedCatalog() {
  const category = await prisma.category.create({ data: { slug: 'insulated-bottles', name: 'Stainless Steel & Insulated Bottles', shortName: 'Insulated' } });
  const cupCategory = await prisma.category.create({ data: { slug: 'glass-cups-with-straws', name: 'Glass Cups with Straws', shortName: 'Glass Cups' } });
  const product = await prisma.product.create({
    data: {
      categoryId: category.id, slug: 'arctic-bottle', name: 'Arctic Bottle', description: 'Keeps drinks cold for 24 hours.',
      productType: 'BOTTLE', material: 'Stainless steel', insulation: 'Double-wall vacuum', lidType: 'Screw cap',
      hasHandle: true, hasStraw: false, strawType: 'SHOULD NOT SHOW FOR BOTTLES', temperature: 'HOT_AND_COLD', minPriceKobo: 950000,
    },
  });
  const sage = await prisma.productVariant.create({
    data: { productId: product.id, sku: 'ARC-SAGE-500', colorName: 'Sage', colorHex: '#A8C3A0', capacityMl: 500, priceKobo: 950000, compareAtKobo: 1200000, inventory: { create: { onHand: 5 } } },
  });
  const navy = await prisma.productVariant.create({
    data: { productId: product.id, sku: 'ARC-NAVY-750', colorName: 'Navy', colorHex: '#2B3A55', capacityMl: 750, priceKobo: 1250000, inventory: { create: { onHand: 2 } } },
  });
  const cup = await prisma.product.create({
    data: {
      categoryId: cupCategory.id, slug: 'glass-can', name: 'Glass Can', description: 'Iced coffee glass with bamboo lid.',
      productType: 'CUP', material: 'Borosilicate glass', strawType: 'Glass straw', insulation: null, temperature: 'COLD', minPriceKobo: 350000,
    },
  });
  const clear = await prisma.productVariant.create({
    data: { productId: cup.id, sku: 'CAN-CLR-400', colorName: 'Clear', capacityMl: 400, priceKobo: 350000, inventory: { create: { onHand: 0 } } },
  });
  const university = await prisma.university.create({ data: { name: 'University of Testing', slug: 'uot', shortName: 'UOT', state: 'Lagos', city: 'Akoka' } });
  const campus = await prisma.campus.create({ data: { universityId: university.id, name: 'Main Campus' } });
  const hostelZone = await prisma.deliveryZone.create({
    data: { name: 'UOT hostels', type: 'HOSTEL', universityId: university.id, campusId: campus.id, state: 'Lagos', city: 'Akoka', feeKobo: 100000, freeAboveKobo: 2500000 },
  });
  const standardZone = await prisma.deliveryZone.create({ data: { name: 'Lagos Mainland', type: 'STANDARD', state: 'Lagos', city: 'Yaba', feeKobo: 200000 } });
  const otherCampus = await prisma.campus.create({ data: { universityId: university.id, name: 'Medical Campus' } });
  const coupon = await prisma.coupon.create({ data: { code: 'STUDENT500', type: 'FIXED', value: 50000, minSubtotalKobo: 500000, perUserLimit: 3 } });
  return { category, product, sage, navy, cup, clear, university, campus, otherCampus, hostelZone, standardZone, coupon };
}
export type Catalog = Awaited<ReturnType<typeof seedCatalog>>;

export const checkoutBody = (cat: Catalog, overrides: Record<string, unknown> = {}) => ({
  fullName: 'Ada Student',
  email: 'ada@example.com',
  phone: '08031234567',
  addressLine1: 'Room 12, Block B',
  city: 'Akoka',
  state: 'Lagos',
  universityId: cat.university.id,
  campusId: cat.campus.id,
  hostel: 'Moremi Hall',
  deliveryZoneId: cat.hostelZone.id,
  ...overrides,
});

/** Fake Paystack API: tests decide what "Paystack" reports for each reference. */
export class FakeGateway implements PaymentGateway {
  initialized: { reference: string; amountKobo: number; email: string }[] = [];
  results = new Map<string, Partial<VerifyResult>>();
  async initialize(input: { email: string; amountKobo: number; reference: string }) {
    this.initialized.push(input);
    return { authorizationUrl: `https://checkout.paystack.test/${input.reference}`, accessCode: 'ac_test', reference: input.reference };
  }
  async verify(reference: string): Promise<VerifyResult> {
    const init = this.initialized.find((i) => i.reference === reference);
    const r = this.results.get(reference) ?? { status: 'ongoing' };
    return {
      reference, status: r.status ?? 'ongoing', amountKobo: r.amountKobo ?? init?.amountKobo ?? 0, currency: r.currency ?? 'NGN',
      paidAt: new Date(), channel: 'card', gatewayResponse: 'Approved', raw: { reference, status: r.status },
    };
  }
}

export function useFakeGateway() {
  const g = new FakeGateway();
  setGateway(g);
  return g;
}
