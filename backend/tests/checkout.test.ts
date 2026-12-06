import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, checkoutBody, client, resetDb, seedCatalog, signedInClient, useFakeGateway, type Catalog, type Client, type FakeGateway } from './helpers.js';
import { prisma } from '../src/config/prisma.js';
import { expireUnpaidOrders } from '../src/modules/orders/orders.service.js';
import { confirmPayment } from '../src/modules/payments/payments.service.js';

const stock = (variantId: string) => prisma.inventory.findUniqueOrThrow({ where: { variantId } });

async function placeOrder(c: Client, cat: Catalog, qty = 2, overrides: Record<string, unknown> = {}) {
  await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: qty });
  return c.post('/api/v1/checkout', checkoutBody(cat, overrides));
}

const sign = (body: string) => createHmac('sha512', 'sk_test_fake_secret_for_tests').update(body).digest('hex');

describe('cart, checkout, payment and inventory', () => {
  let cat: Catalog;
  let gateway: FakeGateway;

  beforeEach(async () => {
    await resetDb();
    cat = await seedCatalog();
    gateway = useFakeGateway();
  });

  it('manages a guest cart with server-side prices and coupon', async () => {
    const c = await client();
    let res = await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 1, priceKobo: 1 });
    expect(res.status).toBe(201);
    expect(res.body.totals.subtotalKobo).toBe(950000); // client price ignored
    const itemId = res.body.items[0].id;
    res = await c.patch(`/api/v1/cart/items/${itemId}`, { quantity: 3 });
    expect(res.body.totals.subtotalKobo).toBe(2850000);
    res = await c.post('/api/v1/cart/coupon', { code: 'student500' });
    expect(res.body.totals).toMatchObject({ discountKobo: 50000, totalKobo: 2800000 });
    expect((await c.post('/api/v1/cart/coupon', { code: 'NOPE' })).status).toBe(400);
    res = await c.delete(`/api/v1/cart/items/${itemId}`);
    expect(res.body.items).toHaveLength(0);
  });

  it('cannot add archived products or modify another cart', async () => {
    await prisma.product.update({ where: { id: cat.product.id }, data: { archivedAt: new Date(), isActive: false } });
    const c = await client();
    expect((await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 1 })).status).toBe(404);
    await prisma.product.update({ where: { id: cat.product.id }, data: { archivedAt: null, isActive: true } });
    const a = await client();
    const res = await a.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 1 });
    const b = await client();
    await b.post('/api/v1/cart/items', { variantId: cat.navy.id, quantity: 1 });
    expect((await b.patch(`/api/v1/cart/items/${res.body.items[0].id}`, { quantity: 5 })).status).toBe(404);
  });

  it('merges a guest cart into the account on sign-in', async () => {
    const { user } = await signedInClient();
    const c = await client();
    await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 2 });
    await c.post('/api/v1/auth/login', { email: user.email, password: 'Password123' });
    const res = await c.get('/api/v1/cart');
    expect(res.body.itemCount).toBe(2);
  });

  it('creates an order with server-computed totals, reserves stock and starts Paystack for the exact total', async () => {
    const c = await client();
    const res = await placeOrder(c, cat, 2, { totalKobo: 100 });
    expect(res.status).toBe(201);
    const order = await prisma.order.findUniqueOrThrow({ where: { orderNumber: res.body.order.orderNumber }, include: { items: true } });
    expect(order).toMatchObject({ subtotalKobo: 1900000, deliveryFeeKobo: 100000, totalKobo: 2000000, status: 'PENDING_PAYMENT', stockState: 'RESERVED' });
    expect(order.items[0]).toMatchObject({ productName: 'Arctic Bottle', variantLabel: 'Sage / 500ml', unitPriceKobo: 950000, quantity: 2 });
    expect(gateway.initialized[0]!.amountKobo).toBe(2000000);
    expect(res.body.payment.authorizationUrl).toContain('paystack');
    expect(res.body.guestToken).toBeTruthy();
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 5, reserved: 2 });
    expect((await c.get('/api/v1/cart')).body.items).toHaveLength(0);
  });

  it('applies free delivery above the zone threshold and rejects mismatched zones', async () => {
    const c = await client();
    await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 3 });
    const quote = await c.post('/api/v1/checkout/quote', { deliveryZoneId: cat.hostelZone.id });
    expect(quote.body.totals).toMatchObject({ subtotalKobo: 2850000, deliveryFeeKobo: 0 });
    const wrongCampus = await c.post('/api/v1/checkout', checkoutBody(cat, { campusId: cat.otherCampus.id }));
    expect(wrongCampus.status).toBe(400);
  });

  it('refuses to oversell, including under concurrent checkouts', async () => {
    const a = await client();
    await a.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 4 });
    const b = await client();
    await b.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 4 });
    const [ra, rb] = await Promise.all([
      a.post('/api/v1/checkout', checkoutBody(cat, { email: 'a@example.com' })),
      b.post('/api/v1/checkout', checkoutBody(cat, { email: 'b@example.com' })),
    ]);
    expect([ra.status, rb.status].sort()).toEqual([201, 409]);
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 5, reserved: 4 });
    expect(await prisma.order.count()).toBe(1);
  });

  it('marks an order paid only after server-side verification, deducting stock once', async () => {
    const c = await client();
    const res = await placeOrder(c, cat, 2);
    const reference = gateway.initialized[0]!.reference;

    // The browser callback alone proves nothing: Paystack still says "ongoing".
    let v = await c.post('/api/v1/payments/verify', { reference });
    expect(v.body.outcome).toBe('pending');
    expect((await prisma.order.findFirstOrThrow()).paymentStatus).not.toBe('PAID');

    gateway.results.set(reference, { status: 'success' });
    v = await c.post('/api/v1/payments/verify', { reference });
    expect(v.body).toMatchObject({ outcome: 'paid', order: { status: 'PAID', paymentStatus: 'PAID' } });
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 3, reserved: 0 });

    // Repeated verification is idempotent.
    v = await c.post('/api/v1/payments/verify', { reference });
    expect(v.body.outcome).toBe('already_paid');
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 3, reserved: 0 });
    const history = await prisma.orderStatusHistory.findMany({ where: { order: { orderNumber: res.body.order.orderNumber } } });
    expect(history.map((h) => h.toStatus)).toEqual(['PENDING_PAYMENT', 'PAID']);
    const movements = await prisma.inventoryMovement.findMany({ where: { variantId: cat.sage.id }, orderBy: { createdAt: 'asc' } });
    expect(movements.map((m) => m.type)).toEqual(['RESERVATION', 'SALE']);
  });

  it('rejects a payment whose verified amount does not match the order', async () => {
    const c = await client();
    await placeOrder(c, cat, 1);
    const reference = gateway.initialized[0]!.reference;
    gateway.results.set(reference, { status: 'success', amountKobo: 100 });
    const v = await c.post('/api/v1/payments/verify', { reference });
    expect(v.body.outcome).toBe('mismatch');
    expect((await prisma.order.findFirstOrThrow()).paymentStatus).not.toBe('PAID');
  });

  it('verifies webhook signatures, re-checks with Paystack and processes each delivery once', async () => {
    const c = await client();
    await placeOrder(c, cat, 1);
    const reference = gateway.initialized[0]!.reference;
    const body = JSON.stringify({ event: 'charge.success', data: { reference, amount: 1 } });

    const bad = await request(app).post('/api/v1/payments/paystack/webhook').set('content-type', 'application/json').set('x-paystack-signature', 'nope').send(body);
    expect(bad.status).toBe(401);

    // Signed, but Paystack's verify endpoint does not confirm success yet → not paid.
    const ok1 = await request(app).post('/api/v1/payments/paystack/webhook').set('content-type', 'application/json').set('x-paystack-signature', sign(body)).send(body);
    expect(ok1.status).toBe(200);
    expect((await prisma.order.findFirstOrThrow()).paymentStatus).not.toBe('PAID');

    gateway.results.set(reference, { status: 'success' });
    const body2 = JSON.stringify({ event: 'charge.success', data: { reference, id: 2 } });
    for (let i = 0; i < 3; i++) {
      const r = await request(app).post('/api/v1/payments/paystack/webhook').set('content-type', 'application/json').set('x-paystack-signature', sign(body2)).send(body2);
      expect(r.status).toBe(200);
    }
    expect((await prisma.order.findFirstOrThrow()).paymentStatus).toBe('PAID');
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 4, reserved: 0 });
    expect(await prisma.paymentWebhook.count()).toBe(2);
  });

  it('releases stock and coupon usage when an unpaid order expires', async () => {
    const c = await client();
    await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 1 });
    await c.post('/api/v1/cart/coupon', { code: 'STUDENT500' });
    const res = await c.post('/api/v1/checkout', checkoutBody(cat));
    expect(res.status).toBe(201);
    expect((await prisma.coupon.findUniqueOrThrow({ where: { id: cat.coupon.id } })).timesUsed).toBe(1);
    await prisma.order.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const n = await expireUnpaidOrders((ref) => confirmPayment(ref));
    expect(n).toBe(1);
    expect(await stock(cat.sage.id)).toMatchObject({ onHand: 5, reserved: 0 });
    expect(await prisma.order.findFirstOrThrow()).toMatchObject({ status: 'CANCELLED', stockState: 'RELEASED' });
    expect((await prisma.coupon.findUniqueOrThrow({ where: { id: cat.coupon.id } })).timesUsed).toBe(0);
  });

  it('does not cancel an expired order whose payment actually succeeded', async () => {
    const c = await client();
    await placeOrder(c, cat, 1);
    gateway.results.set(gateway.initialized[0]!.reference, { status: 'success' });
    await prisma.order.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await expireUnpaidOrders((ref) => confirmPayment(ref))).toBe(0);
    expect((await prisma.order.findFirstOrThrow()).status).toBe('PAID');
  });

  it('lets guests track with their token and keeps orders private between customers', async () => {
    const guest = await client();
    const res = await placeOrder(guest, cat, 1);
    const { orderNumber } = res.body.order;
    const tracked = await request(app).get(`/api/v1/orders/track?orderNumber=${orderNumber}&token=${res.body.guestToken}`);
    expect(tracked.status).toBe(200);
    expect(tracked.body.order.items[0].productName).toBe('Arctic Bottle');
    expect((await request(app).get(`/api/v1/orders/track?orderNumber=${orderNumber}&token=wrong`)).status).toBe(404);

    const { c: alice } = await signedInClient();
    await alice.post('/api/v1/cart/items', { variantId: cat.navy.id, quantity: 1 });
    const own = await alice.post('/api/v1/checkout', checkoutBody(cat, { email: 'alice@example.com' }));
    expect((await alice.get(`/api/v1/account/orders/${own.body.order.orderNumber}`)).status).toBe(200);
    const { c: bob } = await signedInClient();
    expect((await bob.get(`/api/v1/account/orders/${own.body.order.orderNumber}`)).status).toBe(404);
    expect((await bob.get('/api/v1/account/orders')).body.data).toHaveLength(0);
  });
});
