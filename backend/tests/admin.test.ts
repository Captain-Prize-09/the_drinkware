import { beforeEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { checkoutBody, client, resetDb, seedCatalog, signedInClient, useFakeGateway, type Catalog, type FakeGateway } from './helpers.js';
import { prisma } from '../src/config/prisma.js';

describe('admin authorization and operations', () => {
  let cat: Catalog;
  let gateway: FakeGateway;
  beforeEach(async () => {
    await resetDb();
    cat = await seedCatalog();
    gateway = useFakeGateway();
  });

  async function paidOrder() {
    const c = await client();
    await c.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 1 });
    const res = await c.post('/api/v1/checkout', checkoutBody(cat));
    const ref = gateway.initialized.at(-1)!.reference;
    gateway.results.set(ref, { status: 'success' });
    await c.post('/api/v1/payments/verify', { reference: ref });
    return prisma.order.findUniqueOrThrow({ where: { orderNumber: res.body.order.orderNumber } });
  }

  it('blocks anonymous users and customers from every admin route', async () => {
    const anon = await client();
    expect((await anon.get('/api/v1/admin/dashboard')).status).toBe(401);
    const { c } = await signedInClient('CUSTOMER');
    for (const url of ['/api/v1/admin/dashboard', '/api/v1/admin/orders', '/api/v1/admin/catalog/products', '/api/v1/admin/inventory', '/api/v1/admin/customers']) {
      expect((await c.get(url)).status).toBe(403);
    }
  });

  it('enforces role permissions', async () => {
    const { c: inv } = await signedInClient('INVENTORY_MANAGER');
    expect((await inv.get('/api/v1/admin/inventory')).status).toBe(200);
    expect((await inv.get('/api/v1/admin/orders')).status).toBe(403);
    expect((await inv.get('/api/v1/admin/marketing/coupons')).status).toBe(403);
    expect((await inv.get('/api/v1/admin/reports/sales')).status).toBe(403);
    expect((await inv.get('/api/v1/admin/reports/inventory')).status).toBe(200);
    const dash = await inv.get('/api/v1/admin/dashboard');
    expect(dash.body.totals.revenueKobo).toBeNull(); // no access to revenue
    const { c: om } = await signedInClient('ORDER_MANAGER');
    expect((await om.get('/api/v1/admin/orders')).status).toBe(200);
    expect((await om.post(`/api/v1/admin/inventory/${cat.sage.id}/adjust`, { delta: 5, reason: 'restock' })).status).toBe(403);
    expect((await om.post('/api/v1/admin/staff', {})).status).toBe(403);
  });

  it('adjusts stock with an audit trail and refuses to go below reserved stock', async () => {
    const { c, user } = await signedInClient('INVENTORY_MANAGER');
    let res = await c.post(`/api/v1/admin/inventory/${cat.sage.id}/adjust`, { delta: 10, type: 'RESTOCK', reason: 'New shipment' });
    expect(res.body).toMatchObject({ onHand: 15 });
    const guest = await client();
    await guest.post('/api/v1/cart/items', { variantId: cat.sage.id, quantity: 3 });
    await guest.post('/api/v1/checkout', checkoutBody(cat));
    res = await c.post(`/api/v1/admin/inventory/${cat.sage.id}/adjust`, { delta: -14, reason: 'Damaged' });
    expect(res.status).toBe(409);
    const m = await prisma.inventoryMovement.findFirstOrThrow({ where: { type: 'RESTOCK' } });
    expect(m).toMatchObject({ quantity: 10, actorId: user.id, reason: 'New shipment', onHandAfter: 15 });
  });

  it('updates order status through allowed transitions with history and delivery sync', async () => {
    const order = await paidOrder();
    const { c } = await signedInClient('ORDER_MANAGER');
    expect((await c.post(`/api/v1/admin/orders/${order.id}/status`, { status: 'DELIVERED' })).status).toBe(409);
    expect((await c.post(`/api/v1/admin/orders/${order.id}/status`, { status: 'PAID' })).status).toBe(400);
    for (const status of ['CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
      const r = await c.post(`/api/v1/admin/orders/${order.id}/status`, { status, courier: 'Campus Rider' });
      expect(r.status).toBe(200);
    }
    const detail = await c.get(`/api/v1/admin/orders/${order.id}`);
    expect(detail.body.order.history.map((h: { to: string }) => h.to)).toEqual(['PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    expect(detail.body.order.delivery).toMatchObject({ status: 'DELIVERED', courier: 'Campus Rider' });
  });

  it('cancels a paid order and optionally returns stock', async () => {
    const order = await paidOrder();
    const { c } = await signedInClient('ADMIN');
    await c.post(`/api/v1/admin/orders/${order.id}/status`, { status: 'CANCELLED', restock: true, note: 'Customer request' });
    expect(await prisma.inventory.findUniqueOrThrow({ where: { variantId: cat.sage.id } })).toMatchObject({ onHand: 5, reserved: 0 });
    expect((await c.post(`/api/v1/admin/orders/${order.id}/status`, { status: 'REFUNDED' })).status).toBe(200);
  });

  it('creates products with variants and initial stock, and uploads validated images', async () => {
    const { c } = await signedInClient('INVENTORY_MANAGER');
    const res = await c.post('/api/v1/admin/catalog/products', {
      categoryId: cat.category.id, name: 'Night Owl Flask', description: 'A flask for late-night reading.', productType: 'BOTTLE', material: 'Steel',
      variants: [{ sku: 'NOF-BLK-500', colorName: 'Black', capacityMl: 500, price: 8000, compareAtPrice: 9000, initialStock: 12 }],
    });
    expect(res.status).toBe(201);
    const product = await prisma.product.findUniqueOrThrow({ where: { id: res.body.product.id }, include: { variants: { include: { inventory: true } } } });
    expect(product.minPriceKobo).toBe(800000);
    expect(product.variants[0]!.inventory!.onHand).toBe(12);

    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#E2553A' } }).png().toBuffer();
    const up = await c.upload(`/api/v1/admin/catalog/products/${product.id}/images`).attach('images', png, { filename: 'photo.png', contentType: 'image/png' });
    expect(up.status).toBe(201);
    expect(up.body.images[0].url).toMatch(/\/uploads\/products\/[0-9a-f-]+\.webp$/);

    const fake = await c
      .upload(`/api/v1/admin/catalog/products/${product.id}/images`)
      .attach('images', Buffer.from('<?php echo "pwned"; ?>'), { filename: 'evil.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);
  });

  it('refuses to hard-delete products that have orders', async () => {
    await paidOrder();
    const { c } = await signedInClient('ADMIN');
    expect((await c.delete(`/api/v1/admin/catalog/products/${cat.product.id}`)).status).toBe(409);
    expect((await c.post(`/api/v1/admin/catalog/products/${cat.product.id}/archive`)).status).toBe(200);
  });

  it('shows dashboard totals for admins', async () => {
    await paidOrder();
    const { c } = await signedInClient('ADMIN');
    const res = await c.get('/api/v1/admin/dashboard');
    expect(res.body.totals).toMatchObject({ revenueKobo: 1050000, sales: 1, orders: 1 });
    expect(res.body.bestSellers[0]).toMatchObject({ name: 'Arctic Bottle', units: 1 });
    const report = await c.get('/api/v1/admin/reports/sales');
    expect(report.status).toBe(200);
    expect(report.body.rows[0].netKobo).toBe(1050000);
  });
});
