import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, resetDb, seedCatalog } from './helpers.js';
import { prisma } from '../src/config/prisma.js';

describe('catalog', () => {
  beforeAll(async () => {
    await resetDb();
    await seedCatalog();
  });

  it('lists active products with naira prices, discount and colours', async () => {
    const res = await request(app).get('/api/v1/products?sort=price_asc');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    const bottle = res.body.data.find((p: { slug: string }) => p.slug === 'arctic-bottle');
    expect(bottle).toMatchObject({ priceKobo: 950000, compareAtKobo: 1200000, discountPercent: 21, inStock: true });
    expect(bottle.colors.map((c: { name: string }) => c.name)).toEqual(['Sage', 'Navy']);
    expect(res.body.data[0].slug).toBe('glass-can'); // cheaper first
  });

  it('filters by category, price, colour, material, capacity and stock', async () => {
    const q = (s: string) => request(app).get(`/api/v1/products?${s}`).then((r) => r.body.data.map((p: { slug: string }) => p.slug));
    expect(await q('category=glass-cups-with-straws')).toEqual(['glass-can']);
    expect(await q('minPrice=5000')).toEqual(['arctic-bottle']);
    expect(await q('maxPrice=4000')).toEqual(['glass-can']);
    expect(await q('color=navy')).toEqual(['arctic-bottle']);
    expect(await q('material=Borosilicate%20glass')).toEqual(['glass-can']);
    expect(await q('capacity=700-800')).toEqual(['arctic-bottle']);
    expect(await q('color=Sage&capacity=750')).toEqual([]); // must be the same variant
    expect(await q('inStock=true')).toEqual(['arctic-bottle']);
    expect(await q('q=glass')).toEqual(['glass-can']);
  });

  it('hides archived products', async () => {
    await prisma.product.update({ where: { slug: 'glass-can' }, data: { archivedAt: new Date() } });
    const res = await request(app).get('/api/v1/products');
    expect(res.body.data.map((p: { slug: string }) => p.slug)).toEqual(['arctic-bottle']);
    expect((await request(app).get('/api/v1/products/glass-can')).status).toBe(404);
    await prisma.product.update({ where: { slug: 'glass-can' }, data: { archivedAt: null } });
  });

  it('returns product details with only the attributes relevant to the product type', async () => {
    const res = await request(app).get('/api/v1/products/arctic-bottle');
    expect(res.status).toBe(200);
    const labels = res.body.product.attributes.map((a: { label: string }) => a.label);
    expect(labels).toEqual(expect.arrayContaining(['Capacity', 'Material', 'Insulation', 'Lid type', 'Handle', 'Straw', 'Hot / cold']));
    expect(labels).not.toContain('Straw type');
    expect(res.body.product.variants[1]).toMatchObject({ sku: 'ARC-NAVY-750', stockStatus: 'low_stock', available: 2 });
    const cup = await request(app).get('/api/v1/products/glass-can');
    expect(cup.body.product.attributes.map((a: { label: string }) => a.label)).toContain('Straw type');
    expect(cup.body.product.variants[0].stockStatus).toBe('out_of_stock');
  });

  it('validates query parameters', async () => {
    expect((await request(app).get('/api/v1/products?sort=hack')).status).toBe(400);
    expect((await request(app).get('/api/v1/products?pageSize=1000')).status).toBe(400);
  });
});
