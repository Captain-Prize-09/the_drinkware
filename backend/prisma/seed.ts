/**
 * Seeds an EMPTY database with a starter catalogue, sample delivery configuration,
 * coupons, bundles, banners and staff accounts.
 *
 *   npm run db:seed                 # refuses to run if products already exist
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run db:seed
 *
 * The universities and delivery zones below are SAMPLE data so the storefront works out of the
 * box. Edit or remove them in Admin → Delivery before launch.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import 'dotenv/config';
import { BUNDLES, CATEGORIES, COLORS, PRODUCTS } from './seed-data/catalog.js';
import { bannerSvg, productSvg } from './seed-data/illustrations.js';

const prisma = new PrismaClient();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? './uploads');
const UPLOAD_URL = (process.env.UPLOAD_PUBLIC_URL ?? 'http://localhost:4000/uploads').replace(/\/$/, '');

const slugify = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const kobo = (naira: number) => naira * 100;

async function saveSvg(key: string, svg: string) {
  const full = path.join(UPLOAD_DIR, key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, svg);
  return { key, url: `${UPLOAD_URL}/${key}` };
}

const UNIVERSITIES = [
  { name: 'University of Lagos', shortName: 'UNILAG', state: 'Lagos', city: 'Akoka', campuses: ['Akoka Main Campus', 'College of Medicine, Idi-Araba'] },
  { name: 'Lagos State University', shortName: 'LASU', state: 'Lagos', city: 'Ojo', campuses: ['Ojo Main Campus'] },
  { name: 'University of Ibadan', shortName: 'UI', state: 'Oyo', city: 'Ibadan', campuses: ['Main Campus'] },
  { name: 'Obafemi Awolowo University', shortName: 'OAU', state: 'Osun', city: 'Ile-Ife', campuses: ['Main Campus'] },
  { name: 'University of Nigeria, Nsukka', shortName: 'UNN', state: 'Enugu', city: 'Nsukka', campuses: ['Nsukka Campus', 'Enugu Campus'] },
  { name: 'University of Benin', shortName: 'UNIBEN', state: 'Edo', city: 'Benin City', campuses: ['Ugbowo Campus'] },
  { name: 'Ahmadu Bello University', shortName: 'ABU', state: 'Kaduna', city: 'Zaria', campuses: ['Samaru Campus'] },
  { name: 'University of Abuja', shortName: 'UniAbuja', state: 'FCT', city: 'Abuja', campuses: ['Main Campus, Gwagwalada'] },
];

const STANDARD_ZONES = [
  { state: 'Lagos', city: 'Lagos Mainland', name: 'Lagos Mainland (Yaba, Surulere, Ikeja…)', fee: 2000, days: '1–2 days' },
  { state: 'Lagos', city: 'Lagos Island', name: 'Lagos Island & Lekki', fee: 2500, days: '1–2 days' },
  { state: 'Lagos', city: '*', name: 'Other Lagos areas', fee: 3000, days: '2–3 days' },
  { state: 'Oyo', city: '*', name: 'Oyo State (doorstep)', fee: 3000, days: '2–4 days' },
  { state: 'Osun', city: '*', name: 'Osun State (doorstep)', fee: 3200, days: '2–4 days' },
  { state: 'Enugu', city: '*', name: 'Enugu State (doorstep)', fee: 3500, days: '3–5 days' },
  { state: 'Edo', city: '*', name: 'Edo State (doorstep)', fee: 3500, days: '3–5 days' },
  { state: 'Kaduna', city: '*', name: 'Kaduna State (doorstep)', fee: 4000, days: '3–5 days' },
  { state: 'FCT', city: '*', name: 'Abuja (doorstep)', fee: 3500, days: '2–4 days' },
];

async function main() {
  if ((await prisma.product.count()) > 0) {
    console.log('Products already exist — seed skipped. (Use `npm run db:reset` in development to start over.)');
    return;
  }

  // ── Staff accounts ──
  const generated = !process.env.SEED_ADMIN_PASSWORD;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(9).toString('base64url');
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@thedrinkware.local').toLowerCase();
  const hash = await bcrypt.hash(adminPassword, 12);
  const staff = [
    { email: adminEmail, firstName: 'Store', lastName: 'Admin', role: 'ADMIN' as const },
    { email: 'inventory@thedrinkware.local', firstName: 'Inventory', lastName: 'Manager', role: 'INVENTORY_MANAGER' as const },
    { email: 'orders@thedrinkware.local', firstName: 'Order', lastName: 'Manager', role: 'ORDER_MANAGER' as const },
  ];
  for (const s of staff) {
    await prisma.user.upsert({ where: { email: s.email }, update: {}, create: { ...s, passwordHash: hash, emailVerifiedAt: new Date() } });
  }
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });

  // ── Categories ──
  const categoryIds = new Map<string, string>();
  for (const [i, c] of CATEGORIES.entries()) {
    const img = await saveSvg(`seed/categories/${c.slug}.svg`, productSvg(c.hero.shape, COLORS[c.hero.color], { glass: c.hero.glass, bg: i }));
    const cat = await prisma.category.create({
      data: { slug: c.slug, name: c.name, shortName: c.shortName, tagline: c.tagline, description: c.description, accentColor: c.accentColor, imageUrl: img.url, sortOrder: i },
    });
    categoryIds.set(c.slug, cat.id);
  }

  // ── Products, variants, images, inventory ──
  const variantIndex = new Map<string, string>(); // "product|color|ml" -> variantId
  for (const [pi, p] of PRODUCTS.entries()) {
    const slug = slugify(p.name);
    const created = await prisma.product.create({
      data: {
        categoryId: categoryIds.get(p.category)!,
        slug, name: p.name, subType: p.subType, productType: p.type, shortDescription: p.short, description: p.description,
        material: p.material, insulation: p.insulation, lidType: p.lidType, strawType: p.strawType,
        hasHandle: p.hasHandle ?? null, hasStraw: p.hasStraw ?? null, temperature: p.temperature, dimensions: p.dimensions,
        careInstructions: p.care, tags: p.tags,
        isFeatured: !!p.flags?.featured, isBestSeller: !!p.flags?.best, isStudentDeal: !!p.flags?.deal, isTrending: !!p.flags?.trending,
        dealEndsAt: p.flags?.deal ? new Date(Date.now() + 14 * 86_400_000) : null,
        soldCount: p.sold ?? 0,
        createdAt: new Date(Date.now() - (p.daysOld ?? 30) * 86_400_000),
      },
    });
    const colorsSeen: string[] = [];
    for (const [vi, v] of p.variants.entries()) {
      const sku = `DW-${slug.split('-').map((w) => w[0]).join('').toUpperCase().slice(0, 5)}-${v.color.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}${v.ml ? `-${v.ml}` : ''}${v.option ? `-${vi}` : ''}`;
      const variant = await prisma.productVariant.create({
        data: {
          productId: created.id, sku, colorName: v.color, colorHex: COLORS[v.color], capacityMl: v.ml || null, optionLabel: v.option,
          priceKobo: kobo(v.price), compareAtKobo: v.compareAt ? kobo(v.compareAt) : null, sortOrder: vi,
          inventory: { create: { onHand: v.stock, lowStockThreshold: 5 } },
        },
      });
      if (v.stock > 0) {
        await prisma.inventoryMovement.create({
          data: { variantId: variant.id, type: 'INITIAL', quantity: v.stock, onHandAfter: v.stock, reservedAfter: 0, reason: 'Seed stock', actorId: admin.id },
        });
      }
      variantIndex.set(`${p.name}|${v.color}|${v.ml}`, variant.id);
      if (!variantIndex.has(`${p.name}|${v.color}|`)) variantIndex.set(`${p.name}|${v.color}|`, variant.id);
      if (!colorsSeen.includes(v.color)) {
        colorsSeen.push(v.color);
        const img = await saveSvg(`seed/products/${slug}-${slugify(v.color)}.svg`, productSvg(p.shape, COLORS[v.color], { glass: p.glass, bg: pi + colorsSeen.length - 1 }));
        await prisma.productImage.create({
          data: { productId: created.id, variantId: variant.id, storageKey: img.key, url: img.url, alt: `${p.name} in ${v.color}`, sortOrder: colorsSeen.length - 1, width: 600, height: 600 },
        });
      }
    }
    const min = Math.min(...p.variants.map((v) => v.price));
    await prisma.product.update({ where: { id: created.id }, data: { minPriceKobo: kobo(min) } });
  }

  // ── Bundles ──
  for (const [i, b] of BUNDLES.entries()) {
    const items = b.items.map((it) => {
      const variantId = variantIndex.get(`${it.product}|${it.color}|${it.ml ?? ''}`);
      if (!variantId) throw new Error(`Bundle "${b.name}": variant not found for ${it.product} / ${it.color}`);
      return { variantId, quantity: it.quantity ?? 1 };
    });
    const parts = b.items.map((it) => PRODUCTS.find((p) => p.name === it.product)!);
    const compareAt = b.items.reduce((s, it) => {
      const p = PRODUCTS.find((x) => x.name === it.product)!;
      const v = p.variants.find((x) => x.color === it.color && (!it.ml || x.ml === it.ml))!;
      return s + v.price * (it.quantity ?? 1);
    }, 0);
    const img = await saveSvg(
      `seed/bundles/${slugify(b.name)}.svg`,
      bannerSvg(['#F3ECE1', '#E7EFE5', '#ECE7F4', '#F7EFD4'][i % 4]!, '#E2553A', b.items.slice(0, 3).map((it, k) => ({ shape: parts[k]!.shape, color: COLORS[it.color], glass: parts[k]!.glass }))),
    );
    await prisma.bundle.create({
      data: { slug: slugify(b.name), name: b.name, description: b.description, priceKobo: kobo(b.price), compareAtKobo: compareAt > b.price ? kobo(compareAt) : null, imageUrl: img.url, sortOrder: i, items: { create: items } },
    });
  }

  // ── Sample delivery configuration (edit in Admin → Delivery) ──
  for (const u of UNIVERSITIES) {
    const uni = await prisma.university.create({ data: { name: u.name, slug: slugify(u.name), shortName: u.shortName, state: u.state, city: u.city } });
    for (const [ci, campusName] of u.campuses.entries()) {
      const campus = await prisma.campus.create({ data: { universityId: uni.id, name: campusName } });
      const base = ci === 0 ? 1000 : 1500;
      await prisma.deliveryZone.createMany({
        data: [
          { name: `${u.shortName} hostels (room delivery)`, type: 'HOSTEL', universityId: uni.id, campusId: campus.id, state: u.state, city: u.city, feeKobo: kobo(base), freeAboveKobo: kobo(25000), estimatedDays: '1–2 days', sortOrder: 1 },
          { name: `${u.shortName} faculty / department pickup`, type: 'FACULTY', universityId: uni.id, campusId: campus.id, state: u.state, city: u.city, feeKobo: kobo(base - 300), estimatedDays: '1–2 days', sortOrder: 2 },
          { name: `${u.shortName} main gate pickup`, type: 'CAMPUS', universityId: uni.id, campusId: campus.id, state: u.state, city: u.city, feeKobo: kobo(base - 500), estimatedDays: '1–2 days', sortOrder: 3 },
        ],
      });
    }
    await prisma.deliveryZone.create({
      data: { name: `Off-campus student areas near ${u.shortName}`, type: 'RESIDENTIAL_AREA', universityId: uni.id, state: u.state, city: u.city, feeKobo: kobo(1800), estimatedDays: '1–3 days', sortOrder: 4 },
    });
  }
  for (const [i, z] of STANDARD_ZONES.entries()) {
    await prisma.deliveryZone.create({ data: { name: z.name, type: 'STANDARD', state: z.state, city: z.city, feeKobo: kobo(z.fee), estimatedDays: z.days, sortOrder: 10 + i } });
  }

  // ── Coupons ──
  await prisma.coupon.createMany({
    data: [
      { code: 'FRESHER10', description: '10% off your first order', type: 'PERCENT', value: 10, maxDiscountKobo: kobo(3000), firstOrderOnly: true, perUserLimit: 1 },
      { code: 'STUDENT500', description: '₦500 off orders above ₦5,000', type: 'FIXED', value: kobo(500), minSubtotalKobo: kobo(5000), perUserLimit: 3 },
      { code: 'FREEDELIVERY', description: 'Free delivery on orders above ₦15,000', type: 'FREE_DELIVERY', value: 0, minSubtotalKobo: kobo(15000), perUserLimit: 2 },
      { code: 'WEEKLYDEAL', description: 'This week only: 15% off (max ₦2,500)', type: 'PERCENT', value: 15, maxDiscountKobo: kobo(2500), endsAt: new Date(Date.now() + 7 * 86_400_000), usageLimit: 200, perUserLimit: 1 },
    ],
  });

  // ── Banners & testimonials ──
  const heroImg = await saveSvg('seed/banners/hero.svg', bannerSvg('#F3ECE1', '#E2553A', [
    { shape: 'gallon', color: COLORS['Sunset Gradient'] }, { shape: 'glass-can', color: COLORS['Amber Glass'], glass: true }, { shape: 'big-tumbler', color: COLORS.Sage },
  ]));
  const midImg = await saveSvg('seed/banners/student-deals.svg', bannerSvg('#ECE7F4', '#E2553A', [
    { shape: 'studded', color: COLORS.Lilac }, { shape: 'flask', color: COLORS.Midnight }, { shape: 'acrylic', color: COLORS.Peach },
  ]));
  await prisma.banner.createMany({
    data: [
      { placement: 'announcement', title: 'Free hostel delivery on orders above ₦25,000 · New students: use FRESHER10', tone: 'charcoal', sortOrder: 0 },
      { placement: 'home_hero', title: 'Hydration, but make it aesthetic.', subtitle: 'Bottles and cups designed for campus life — from 8AM lectures to late-night reading. Delivered to your hostel.', ctaLabel: 'Shop the collection', ctaHref: '/shop', imageUrl: heroImg.url, tone: 'cream', sortOrder: 0 },
      { placement: 'home_mid', title: 'Student deals, every week.', subtitle: 'Fresh discounts every Monday. Bundles from ₦4,900.', ctaLabel: 'See deals', ctaHref: '/deals', imageUrl: midImg.url, tone: 'lilac', sortOrder: 0 },
    ],
  });
  await prisma.testimonial.createMany({
    data: [
      { name: 'Tolu A.', university: 'UNILAG', quote: 'The time-marker bottle actually got me drinking water during lectures. Delivered to my hostel in a day!', rating: 5, sortOrder: 0 },
      { name: 'Chiamaka O.', university: 'UNN', quote: 'My glass can is the most complimented thing I own. Packaged so well it arrived without a scratch.', rating: 5, sortOrder: 1 },
      { name: 'Ibrahim S.', university: 'ABU', quote: 'Insulated bottle keeps water cold through the Zaria heat. Worth every naira.', rating: 5, sortOrder: 2 },
      { name: 'Precious E.', university: 'UNIBEN', quote: 'Got the Best Friends bundle for me and my roommate. Cute, affordable and fast delivery.', rating: 4, sortOrder: 3 },
    ],
  });

  console.log('\nSeed complete.');
  console.log(`  Categories: ${CATEGORIES.length}, products: ${PRODUCTS.length}, bundles: ${BUNDLES.length}`);
  console.log(`  Staff accounts: ${staff.map((s) => `${s.email} (${s.role})`).join(', ')}`);
  if (generated) {
    console.log(`  Generated staff password (shown once — change it after first sign-in): ${adminPassword}`);
  }
  console.log('  Universities and delivery zones are SAMPLE data — review them in Admin → Delivery.\n');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
