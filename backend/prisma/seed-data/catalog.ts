import type { Shape } from './illustrations.js';

export const COLORS = {
  'Blush Pink': '#F2B8C6',
  Sage: '#A8C3A0',
  Lilac: '#C3B1E1',
  'Sky Blue': '#9CC9E6',
  Butter: '#F3DC8C',
  Coral: '#EE7B5E',
  Charcoal: '#3A3633',
  Cream: '#EFE4D2',
  Mint: '#A9DFC9',
  Clear: '#DDEAF0',
  Midnight: '#2B3A55',
  Forest: '#3F6B4F',
  Peach: '#F6B99A',
  'Sunset Gradient': '#F29E7A',
  'Ocean Gradient': '#7FB7D9',
  'Amber Glass': '#E2B07A',
  'Smoke Grey': '#8E8A86',
  Black: '#1F1D1B',
  White: '#F7F5F0',
  Red: '#D9483B',
} as const;
export type ColorName = keyof typeof COLORS;

export interface SeedCategory {
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  accentColor: string;
  hero: { shape: Shape; color: ColorName; glass?: boolean };
}

export const CATEGORIES: SeedCategory[] = [
  {
    slug: 'motivational-bottles', name: 'Motivational Water Bottles', shortName: 'Motivational Bottles',
    tagline: 'Time markers, quotes and big-capacity hydration goals.',
    description: 'Bottles with time markers, motivational quotes and measurement lines that make hitting your daily water goal feel easy — from 8AM lectures to late-night reading.',
    accentColor: '#F2B8C6', hero: { shape: 'gallon', color: 'Sunset Gradient' },
  },
  {
    slug: 'insulated-bottles', name: 'Stainless Steel & Insulated Bottles', shortName: 'Insulated Bottles',
    tagline: 'Ice-cold for 24 hours, hot for 12. Built for Nigerian heat.',
    description: 'Vacuum-insulated, double-wall stainless steel bottles and flasks that keep water cold through the afternoon heat and tea hot for early classes.',
    accentColor: '#9CC9E6', hero: { shape: 'flask', color: 'Sage' },
  },
  {
    slug: 'everyday-sports-bottles', name: 'Everyday & Sports Water Bottles', shortName: 'Everyday & Sports',
    tagline: 'Light, leak-proof and gym-ready.',
    description: 'Lightweight plastic, straw and flip-top bottles for the gym, the pitch, the lab and every trek across campus.',
    accentColor: '#A9DFC9', hero: { shape: 'sports', color: 'Coral' },
  },
  {
    slug: 'glass-cups-with-straws', name: 'Glass Cups with Straws', shortName: 'Glass Cups',
    tagline: 'The iced-coffee aesthetic, made reusable.',
    description: 'Transparent glass cups with lids and straws — can-shaped iced coffee glasses, double-wall glass tumblers and handled glass cups for cold drinks.',
    accentColor: '#E2B07A', hero: { shape: 'glass-can', color: 'Amber Glass', glass: true },
  },
  {
    slug: 'aesthetic-cups-tumblers', name: 'Aesthetic Cups & Tumblers', shortName: 'Aesthetic Cups',
    tagline: 'Colourful, trendy and made to be photographed.',
    description: 'Acrylic cups, studded tumblers and colourful reusable cups with straws — the easiest way to make every drink look good.',
    accentColor: '#C3B1E1', hero: { shape: 'studded', color: 'Lilac' },
  },
  {
    slug: 'travel-insulated-cups', name: 'Travel & Insulated Cups', shortName: 'Travel Cups',
    tagline: 'Spill-resistant tumblers for long days and road trips.',
    description: 'Insulated travel tumblers with handles and straws, stainless steel coffee tumblers and reusable insulated cups for commutes and long study sessions.',
    accentColor: '#EE7B5E', hero: { shape: 'big-tumbler', color: 'Cream' },
  },
];

export interface SeedVariant {
  color: ColorName;
  ml: number;
  price: number; // naira
  compareAt?: number; // naira
  stock: number;
  option?: string;
}

export interface SeedProduct {
  category: string;
  name: string;
  subType: string;
  type: 'BOTTLE' | 'CUP' | 'ACCESSORY';
  short: string;
  description: string;
  material?: string;
  insulation?: string;
  lidType?: string;
  strawType?: string;
  hasHandle?: boolean;
  hasStraw?: boolean;
  temperature?: 'COLD' | 'HOT' | 'HOT_AND_COLD';
  dimensions?: string;
  care?: string;
  tags: string[];
  shape: Shape;
  glass?: boolean;
  flags?: { featured?: boolean; best?: boolean; deal?: boolean; trending?: boolean };
  sold?: number;
  daysOld?: number;
  variants: SeedVariant[];
}

export const PRODUCTS: SeedProduct[] = [
  // ── 1. Motivational water bottles ──
  {
    category: 'motivational-bottles', name: 'Daily Goals 1L Time-Marker Bottle', subType: 'Time-marker bottle', type: 'BOTTLE',
    short: 'Hourly time markers from 8AM to 6PM so you never fall behind on water.',
    description: 'Our best-selling everyday bottle. Printed hourly markers from 8AM to 6PM keep you on track through lectures, and the carry loop clips onto any backpack. BPA-free Tritan that does not hold smells.',
    material: 'Tritan (BPA-free)', lidType: 'Flip-top with lock', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '27cm × 8cm', care: 'Hand wash. Not for hot liquids.', tags: ['time marker', 'motivational', 'hydration', '1 litre'],
    shape: 'tall-bottle', flags: { best: true, trending: true, featured: true }, sold: 412, daysOld: 120,
    variants: [
      { color: 'Blush Pink', ml: 1000, price: 4500, compareAt: 5500, stock: 40 },
      { color: 'Sage', ml: 1000, price: 4500, compareAt: 5500, stock: 35 },
      { color: 'Lilac', ml: 1000, price: 4500, compareAt: 5500, stock: 28 },
      { color: 'Sky Blue', ml: 1000, price: 4500, compareAt: 5500, stock: 4 },
    ],
  },
  {
    category: 'motivational-bottles', name: '2L "You Got This" Half-Gallon Bottle', subType: 'Large-capacity bottle', type: 'BOTTLE',
    short: 'Two litres, motivational quotes and a straw lid — for serious hydration days.',
    description: 'A big, bold half-gallon bottle with quotes that cheer you on from "You got this" to "Done!". Comes with a straw lid and a removable strap — perfect for long library days and gym sessions.',
    material: 'PETG (BPA-free)', lidType: 'Straw lid with flip spout', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '29cm × 11cm', care: 'Hand wash. Cold drinks only.', tags: ['motivational', 'quote', '2 litre', 'large', 'straw'],
    shape: 'gallon', flags: { trending: true, best: true }, sold: 356, daysOld: 90,
    variants: [
      { color: 'Sunset Gradient', ml: 2000, price: 6500, compareAt: 8000, stock: 30 },
      { color: 'Ocean Gradient', ml: 2000, price: 6500, compareAt: 8000, stock: 26 },
      { color: 'Lilac', ml: 2000, price: 6500, stock: 18 },
    ],
  },
  {
    category: 'motivational-bottles', name: 'Gradient Glow Motivational Bottle', subType: 'Gradient-coloured bottle', type: 'BOTTLE',
    short: 'Soft ombré colours with measurement lines and a sporty carry handle.',
    description: 'Dreamy ombré colours with ml measurement lines and small daily reminders. Lightweight, leak-proof and sized to fit most backpack side pockets.',
    material: 'Tritan (BPA-free)', lidType: 'Bounce lid', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '25cm × 7.5cm', care: 'Hand wash recommended.', tags: ['gradient', 'measurement', 'aesthetic'],
    shape: 'tall-bottle', flags: { deal: true }, sold: 140, daysOld: 40,
    variants: [
      { color: 'Sunset Gradient', ml: 750, price: 3800, compareAt: 4800, stock: 22 },
      { color: 'Ocean Gradient', ml: 750, price: 3800, compareAt: 4800, stock: 20 },
      { color: 'Sunset Gradient', ml: 1000, price: 4300, compareAt: 5200, stock: 16 },
    ],
  },
  {
    category: 'motivational-bottles', name: 'Hydration Reminder Bottle with Straw', subType: 'Hydration reminder bottle', type: 'BOTTLE',
    short: 'Straw sipping and hourly reminders — drink more without thinking about it.',
    description: 'Sip through the soft silicone straw and follow the hourly reminder print. The wide mouth fits ice cubes and fruit slices for infused water.',
    material: 'Tritan (BPA-free)', lidType: 'Straw lid', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '26cm × 8cm', care: 'Hand wash. Replace straw every 3–6 months.', tags: ['reminder', 'straw', 'wide mouth'],
    shape: 'straw-bottle', sold: 98, daysOld: 20,
    variants: [
      { color: 'Mint', ml: 900, price: 5000, stock: 25 },
      { color: 'Peach', ml: 900, price: 5000, stock: 25 },
      { color: 'Clear', ml: 900, price: 4800, stock: 30 },
    ],
  },
  {
    category: 'motivational-bottles', name: 'Study Buddy 600ml Quote Bottle', subType: 'Motivational quote bottle', type: 'BOTTLE',
    short: 'Compact, cute and full of encouragement — fits every bag.',
    description: 'A compact everyday bottle printed with short study-friendly quotes. Small enough for a tote, big enough to get you through a three-hour lecture.',
    material: 'Tritan (BPA-free)', lidType: 'Screw cap with loop', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '21cm × 7cm', care: 'Hand wash.', tags: ['quote', 'compact', 'study'],
    shape: 'tall-bottle', flags: { deal: true }, sold: 77, daysOld: 10,
    variants: [
      { color: 'Butter', ml: 600, price: 2900, compareAt: 3500, stock: 40 },
      { color: 'Blush Pink', ml: 600, price: 2900, compareAt: 3500, stock: 36 },
    ],
  },

  // ── 2. Stainless steel & insulated bottles ──
  {
    category: 'insulated-bottles', name: 'Arctic 24H Vacuum-Insulated Bottle', subType: 'Vacuum-insulated bottle', type: 'BOTTLE',
    short: '24 hours cold, 12 hours hot. Powder-coated, sweat-free grip.',
    description: 'Double-wall vacuum insulation keeps water icy through the hottest afternoons and tea hot for early lectures. Powder-coated finish means no condensation on your notes.',
    material: '18/8 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Leak-proof screw cap with handle', hasHandle: true, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '26cm × 7.3cm', care: 'Hand wash. Not microwave or freezer safe.', tags: ['stainless steel', 'insulated', 'thermal', 'hot', 'cold'],
    shape: 'flask', flags: { best: true, featured: true }, sold: 389, daysOld: 150,
    variants: [
      { color: 'Sage', ml: 500, price: 9500, stock: 30 },
      { color: 'Midnight', ml: 500, price: 9500, stock: 30 },
      { color: 'Sage', ml: 750, price: 12500, stock: 20 },
      { color: 'Cream', ml: 750, price: 12500, stock: 3 },
      { color: 'Midnight', ml: 1000, price: 15500, stock: 12 },
    ],
  },
  {
    category: 'insulated-bottles', name: 'Campus Thermal Flask 500ml', subType: 'Portable insulated flask', type: 'BOTTLE',
    short: 'Slim thermal flask for tea, coffee or pap on the go.',
    description: 'A slim, bag-friendly thermal flask with a tea infuser and a cup lid. Ideal for hostel mornings and long practicals.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Cup lid with infuser', hasHandle: false, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '24cm × 6.5cm', care: 'Hand wash. Empty after use.', tags: ['flask', 'thermal', 'tea', 'coffee'],
    shape: 'slim-flask', flags: { deal: true }, sold: 120, daysOld: 60,
    variants: [
      { color: 'Black', ml: 500, price: 8000, compareAt: 9500, stock: 25 },
      { color: 'White', ml: 500, price: 8000, compareAt: 9500, stock: 22 },
      { color: 'Red', ml: 500, price: 8000, compareAt: 9500, stock: 18 },
    ],
  },
  {
    category: 'insulated-bottles', name: 'Double-Wall Sport Steel Bottle', subType: 'Double-wall insulated bottle', type: 'BOTTLE',
    short: 'Steel bottle with a sport straw lid — insulated and gym-ready.',
    description: 'Double-wall steel bottle with a one-hand sport straw lid. Fits standard car and gym cup holders and keeps drinks cold for up to 20 hours.',
    material: '18/8 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Sport straw lid', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '25cm × 7.5cm', care: 'Hand wash.', tags: ['steel', 'sport', 'straw', 'insulated'],
    shape: 'flask', sold: 88, daysOld: 30,
    variants: [
      { color: 'Coral', ml: 650, price: 11000, stock: 18 },
      { color: 'Forest', ml: 650, price: 11000, stock: 18 },
      { color: 'Lilac', ml: 650, price: 11000, stock: 15 },
    ],
  },
  {
    category: 'insulated-bottles', name: 'Hot & Cold 1.2L Big Steel Bottle', subType: 'Hot and cold water bottle', type: 'BOTTLE',
    short: 'Large-capacity insulated bottle for all-day hydration.',
    description: 'A 1.2 litre insulated steel bottle with a carry handle — one fill-up covers your whole school day.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Screw cap with handle', hasHandle: true, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '30cm × 9cm', care: 'Hand wash only.', tags: ['large', 'steel', 'hot', 'cold'],
    shape: 'flask', flags: { trending: true }, sold: 65, daysOld: 14,
    variants: [
      { color: 'Charcoal', ml: 1200, price: 17500, compareAt: 19500, stock: 12 },
      { color: 'Sky Blue', ml: 1200, price: 17500, compareAt: 19500, stock: 10 },
    ],
  },
  {
    category: 'insulated-bottles', name: 'Mini Thermal Bottle 350ml', subType: 'Thermal bottle', type: 'BOTTLE',
    short: 'Pocket-size insulated bottle for small bags.',
    description: 'A tiny insulated bottle that fits a jacket pocket or mini bag. Great for tea between classes.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Screw cap', hasHandle: false, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '17cm × 6.5cm', care: 'Hand wash.', tags: ['mini', 'thermal', 'pocket'],
    shape: 'slim-flask', sold: 40, daysOld: 5,
    variants: [
      { color: 'Blush Pink', ml: 350, price: 6500, stock: 20 },
      { color: 'Cream', ml: 350, price: 6500, stock: 20 },
      { color: 'Mint', ml: 350, price: 6500, stock: 0 },
    ],
  },

  // ── 3. Everyday & sports water bottles ──
  {
    category: 'everyday-sports-bottles', name: 'Flip-Top Gym Bottle', subType: 'Gym bottle', type: 'BOTTLE',
    short: 'One-click flip top, grippy waist and a lockable spout.',
    description: 'A tough, lightweight gym bottle with an easy-grip waist and a lockable flip-top spout. Throw it in your gym bag without worrying about leaks.',
    material: 'Food-grade PP (BPA-free)', lidType: 'Flip-top with lock', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '24cm × 7.5cm', care: 'Top-rack dishwasher safe.', tags: ['gym', 'flip-top', 'sports'],
    shape: 'sports', flags: { best: true, deal: true }, sold: 290, daysOld: 100,
    variants: [
      { color: 'Coral', ml: 750, price: 2800, compareAt: 3500, stock: 50 },
      { color: 'Black', ml: 750, price: 2800, compareAt: 3500, stock: 50 },
      { color: 'Sky Blue', ml: 750, price: 2800, compareAt: 3500, stock: 40 },
    ],
  },
  {
    category: 'everyday-sports-bottles', name: 'Squeeze Sports Bottle', subType: 'Sports bottle', type: 'BOTTLE',
    short: 'Squeezable bottle with a push-pull valve for matches and training.',
    description: 'A soft-squeeze sports bottle with a push-pull valve, designed for quick drinks during football, basketball and athletics training.',
    material: 'LDPE (BPA-free)', lidType: 'Push-pull valve', hasHandle: false, hasStraw: false, temperature: 'COLD',
    dimensions: '23cm × 7cm', care: 'Hand wash.', tags: ['sports', 'squeeze', 'training'],
    shape: 'sports', sold: 110, daysOld: 70,
    variants: [
      { color: 'Forest', ml: 650, price: 2500, stock: 40 },
      { color: 'Red', ml: 650, price: 2500, stock: 40 },
      { color: 'White', ml: 650, price: 2500, stock: 35 },
    ],
  },
  {
    category: 'everyday-sports-bottles', name: 'Clear Everyday Straw Bottle', subType: 'Straw water bottle', type: 'BOTTLE',
    short: 'Transparent bottle with a straw lid and carry handle.',
    description: 'A crystal-clear everyday bottle so you can see exactly how much you have left. Straw lid with a folding carry handle.',
    material: 'Tritan (BPA-free)', lidType: 'Straw lid with handle', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '24cm × 7.5cm', care: 'Hand wash.', tags: ['transparent', 'straw', 'handle', 'everyday'],
    shape: 'straw-bottle', glass: true, flags: { trending: true }, sold: 150, daysOld: 25,
    variants: [
      { color: 'Clear', ml: 700, price: 3500, stock: 45 },
      { color: 'Blush Pink', ml: 700, price: 3500, stock: 30 },
      { color: 'Mint', ml: 700, price: 3500, stock: 30 },
    ],
  },
  {
    category: 'everyday-sports-bottles', name: 'Handle-Grip Everyday Bottle 1.5L', subType: 'Bottle with handle', type: 'BOTTLE',
    short: 'Big everyday bottle with a sturdy handle for hostel and class.',
    description: 'A sturdy 1.5 litre bottle with a moulded handle — great for keeping water by your bed in the hostel and refilling less often.',
    material: 'PETG (BPA-free)', lidType: 'Screw cap', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '28cm × 9.5cm', care: 'Hand wash.', tags: ['large', 'handle', 'everyday', 'hostel'],
    shape: 'gallon', sold: 70, daysOld: 45,
    variants: [
      { color: 'Smoke Grey', ml: 1500, price: 3900, stock: 30 },
      { color: 'Clear', ml: 1500, price: 3700, stock: 30 },
    ],
  },
  {
    category: 'everyday-sports-bottles', name: 'Pocket Portable Bottle 500ml', subType: 'Portable everyday bottle', type: 'BOTTLE',
    short: 'Slim, light and cheap — the ideal spare bottle.',
    description: 'Slim enough for any side pocket and light enough to forget you are carrying it. The budget-friendly everyday option.',
    material: 'Food-grade PP (BPA-free)', lidType: 'Screw cap with loop', hasHandle: true, hasStraw: false, temperature: 'COLD',
    dimensions: '22cm × 6.5cm', care: 'Dishwasher safe.', tags: ['budget', 'portable', 'slim'],
    shape: 'sports', flags: { deal: true }, sold: 210, daysOld: 80,
    variants: [
      { color: 'Butter', ml: 500, price: 1800, compareAt: 2300, stock: 60 },
      { color: 'Lilac', ml: 500, price: 1800, compareAt: 2300, stock: 60 },
      { color: 'Sky Blue', ml: 500, price: 1800, compareAt: 2300, stock: 60 },
    ],
  },

  // ── 4. Glass cups with straws ──
  {
    category: 'glass-cups-with-straws', name: 'Iced Coffee Glass Can with Bamboo Lid', subType: 'Aesthetic iced coffee cup', type: 'CUP',
    short: 'The can-shaped glass everyone wants — bamboo lid and glass straw included.',
    description: 'A can-shaped borosilicate glass with a bamboo lid and a glass straw. Perfect for iced coffee, zobo, smoothies and every drink you want to photograph.',
    material: 'Borosilicate glass', lidType: 'Bamboo lid', strawType: 'Glass straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '12cm × 7cm', care: 'Hand wash. Avoid sudden temperature changes.', tags: ['glass', 'iced coffee', 'can glass', 'bamboo', 'aesthetic'],
    shape: 'glass-can', glass: true, flags: { best: true, trending: true, featured: true }, sold: 455, daysOld: 110,
    variants: [
      { color: 'Clear', ml: 400, price: 3500, stock: 60 },
      { color: 'Clear', ml: 550, price: 4200, stock: 45 },
      { color: 'Amber Glass', ml: 400, price: 3900, stock: 30 },
      { color: 'Smoke Grey', ml: 400, price: 3900, stock: 2 },
    ],
  },
  {
    category: 'glass-cups-with-straws', name: 'Double-Wall Glass Tumbler with Straw', subType: 'Double-wall glass cup', type: 'CUP',
    short: 'Double-wall glass that stays cool to touch, with lid and straw.',
    description: 'Double-wall glass keeps cold drinks colder for longer and stops condensation. Comes with a silicone-sealed lid and a reusable straw.',
    material: 'Double-wall borosilicate glass', insulation: 'Double-wall glass', lidType: 'Silicone-sealed lid', strawType: 'Glass straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '15cm × 8.5cm', care: 'Hand wash.', tags: ['double wall', 'glass', 'tumbler'],
    shape: 'glass-tumbler', glass: true, flags: { featured: true }, sold: 132, daysOld: 50,
    variants: [
      { color: 'Clear', ml: 450, price: 5500, stock: 25 },
      { color: 'Blush Pink', ml: 450, price: 5800, stock: 20 },
    ],
  },
  {
    category: 'glass-cups-with-straws', name: 'Handled Glass Cup with Straw', subType: 'Glass cup with handle and straw', type: 'CUP',
    short: 'Cute handled glass with a straw — your smoothie upgrade.',
    description: 'A handled glass cup with a lid and coloured straw. Great for smoothies, juice and iced tea at the hostel.',
    material: 'Glass', lidType: 'Wooden lid', strawType: 'Glass straw', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '13cm × 8cm', care: 'Hand wash.', tags: ['handle', 'glass', 'smoothie'],
    shape: 'glass-handle', glass: true, flags: { deal: true }, sold: 95, daysOld: 35,
    variants: [
      { color: 'Clear', ml: 500, price: 4500, compareAt: 5500, stock: 30 },
      { color: 'Lilac', ml: 500, price: 4700, compareAt: 5700, stock: 20 },
    ],
  },
  {
    category: 'glass-cups-with-straws', name: 'Ribbed Glass Tumbler with Lid', subType: 'Glass tumbler', type: 'CUP',
    short: 'Ribbed glass with a lid and straw — understated and pretty.',
    description: 'A ribbed glass tumbler with a snug lid and straw. Minimal, elegant and gift-ready.',
    material: 'Glass', lidType: 'Snap lid', strawType: 'Glass straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '14cm × 8cm', care: 'Hand wash.', tags: ['ribbed', 'glass', 'gift'],
    shape: 'glass-tumbler', glass: true, sold: 60, daysOld: 8,
    variants: [
      { color: 'Clear', ml: 380, price: 4000, stock: 30 },
      { color: 'Amber Glass', ml: 380, price: 4300, stock: 20 },
    ],
  },
  {
    category: 'glass-cups-with-straws', name: 'Cold Brew Glass Cup Set of 2', subType: 'Reusable cold-drink glass cup', type: 'CUP',
    short: 'Two can glasses with lids and straws — share with your bestie.',
    description: 'A pair of can-shaped glasses with bamboo lids and glass straws. A favourite for roommates and best friends.',
    material: 'Borosilicate glass', lidType: 'Bamboo lid', strawType: 'Glass straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '12cm × 7cm (each)', care: 'Hand wash.', tags: ['set', 'glass', 'gift', 'pair'],
    shape: 'glass-can', glass: true, flags: { trending: true }, sold: 85, daysOld: 18,
    variants: [{ color: 'Clear', ml: 400, price: 6500, compareAt: 7000, stock: 20, option: 'Set of 2' }],
  },

  // ── 5. Aesthetic cups & tumblers ──
  {
    category: 'aesthetic-cups-tumblers', name: 'Studded Acrylic Tumbler', subType: 'Acrylic cup', type: 'CUP',
    short: 'Textured studded tumbler with straw — the trend everyone is carrying.',
    description: 'A double-wall acrylic tumbler with a diamond-studded texture, a screw lid and a reusable straw. Cute, sturdy and very photogenic.',
    material: 'Acrylic (BPA-free)', insulation: 'Double-wall acrylic', lidType: 'Screw lid', strawType: 'Reusable plastic straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '22cm × 9cm', care: 'Hand wash.', tags: ['studded', 'acrylic', 'aesthetic', 'trendy'],
    shape: 'studded', flags: { best: true, trending: true }, sold: 330, daysOld: 75,
    variants: [
      { color: 'Lilac', ml: 700, price: 4500, compareAt: 5200, stock: 40 },
      { color: 'Blush Pink', ml: 700, price: 4500, compareAt: 5200, stock: 40 },
      { color: 'Mint', ml: 700, price: 4500, compareAt: 5200, stock: 35 },
      { color: 'Butter', ml: 700, price: 4500, compareAt: 5200, stock: 5 },
    ],
  },
  {
    category: 'aesthetic-cups-tumblers', name: 'Pastel Cup with Straw', subType: 'Plastic cup with straw', type: 'CUP',
    short: 'Affordable pastel cup with lid and straw — collect every colour.',
    description: 'A lightweight reusable cup with a lid and straw in soft pastel colours. The budget-friendly way to drink in style.',
    material: 'PP (BPA-free)', lidType: 'Snap lid', strawType: 'Reusable plastic straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '18cm × 9cm', care: 'Top-rack dishwasher safe.', tags: ['pastel', 'budget', 'straw', 'colourful'],
    shape: 'acrylic', flags: { deal: true }, sold: 260, daysOld: 95,
    variants: [
      { color: 'Peach', ml: 600, price: 2200, compareAt: 2800, stock: 70 },
      { color: 'Sky Blue', ml: 600, price: 2200, compareAt: 2800, stock: 70 },
      { color: 'Lilac', ml: 600, price: 2200, compareAt: 2800, stock: 70 },
      { color: 'Mint', ml: 600, price: 2200, compareAt: 2800, stock: 70 },
    ],
  },
  {
    category: 'aesthetic-cups-tumblers', name: '40oz Handle Tumbler', subType: 'Large-capacity tumbler', type: 'CUP',
    short: 'Big 1.2L tumbler with handle and straw — fits car cup holders.',
    description: 'A large-capacity tumbler with a comfortable handle, a rotating straw lid and a tapered base that fits most car cup holders.',
    material: 'BPA-free plastic', lidType: 'Rotating straw lid', strawType: 'Reusable plastic straw', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '31cm × 10cm', care: 'Hand wash.', tags: ['40oz', 'tumbler', 'handle', 'large'],
    shape: 'big-tumbler', flags: { featured: true }, sold: 140, daysOld: 28,
    variants: [
      { color: 'Cream', ml: 1200, price: 6000, stock: 25 },
      { color: 'Blush Pink', ml: 1200, price: 6000, stock: 25 },
      { color: 'Sage', ml: 1200, price: 6000, stock: 22 },
    ],
  },
  {
    category: 'aesthetic-cups-tumblers', name: 'Clear Party Cup with Straw', subType: 'Transparent aesthetic cup', type: 'CUP',
    short: 'Crystal-clear reusable cup with a coloured straw.',
    description: 'A transparent, shatter-resistant cup with a coloured lid and straw — great for parties, picnics and everyday drinks.',
    material: 'AS plastic (BPA-free)', lidType: 'Snap lid', strawType: 'Reusable plastic straw', hasHandle: false, hasStraw: true, temperature: 'COLD',
    dimensions: '17cm × 9cm', care: 'Hand wash.', tags: ['clear', 'party', 'transparent'],
    shape: 'acrylic', glass: true, sold: 80, daysOld: 12,
    variants: [
      { color: 'Clear', ml: 500, price: 2000, stock: 80 },
      { color: 'Coral', ml: 500, price: 2100, stock: 60 },
    ],
  },
  {
    category: 'aesthetic-cups-tumblers', name: 'Handle & Straw Lifestyle Cup', subType: 'Cup with handle and straw', type: 'CUP',
    short: 'Trendy cup with a handle and straw in matte colours.',
    description: 'A matte-finish reusable cup with a handle and straw. The everyday lifestyle cup for hostel, class and hangouts.',
    material: 'BPA-free plastic', lidType: 'Straw lid', strawType: 'Silicone-tip straw', hasHandle: true, hasStraw: true, temperature: 'COLD',
    dimensions: '20cm × 9cm', care: 'Hand wash.', tags: ['handle', 'matte', 'lifestyle', 'trendy'],
    shape: 'big-tumbler', sold: 55, daysOld: 4,
    variants: [
      { color: 'Butter', ml: 750, price: 3500, stock: 30 },
      { color: 'Sky Blue', ml: 750, price: 3500, stock: 30 },
    ],
  },

  // ── 6. Travel & insulated cups ──
  {
    category: 'travel-insulated-cups', name: 'Voyager 40oz Insulated Travel Tumbler', subType: 'Insulated cup with straw', type: 'CUP',
    short: 'Insulated steel tumbler with handle and straw — ice lasts all day.',
    description: 'A double-wall vacuum insulated stainless steel tumbler with a comfortable handle, a 3-position lid and a reusable straw. Ice lasts all day; coffee stays hot for hours.',
    material: '18/8 stainless steel', insulation: 'Double-wall vacuum', lidType: '3-position rotating lid', strawType: 'Reusable plastic straw', hasHandle: true, hasStraw: true, temperature: 'HOT_AND_COLD',
    dimensions: '31cm × 10cm', care: 'Hand wash. Lid is top-rack dishwasher safe.', tags: ['insulated', 'travel', 'tumbler', '40oz', 'handle'],
    shape: 'big-tumbler', flags: { best: true, featured: true, trending: true }, sold: 310, daysOld: 85,
    variants: [
      { color: 'Cream', ml: 1200, price: 18500, compareAt: 21000, stock: 20 },
      { color: 'Sage', ml: 1200, price: 18500, compareAt: 21000, stock: 18 },
      { color: 'Blush Pink', ml: 1200, price: 18500, compareAt: 21000, stock: 18 },
      { color: 'Charcoal', ml: 1200, price: 18500, compareAt: 21000, stock: 3 },
    ],
  },
  {
    category: 'travel-insulated-cups', name: 'Commuter Steel Travel Tumbler', subType: 'Travel tumbler', type: 'CUP',
    short: 'Slide-lock lid, fits cup holders — built for the daily commute.',
    description: 'A stainless steel travel tumbler with a slide-lock, spill-resistant lid. Fits most car and bus cup holders.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Slide-lock lid', hasHandle: false, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '19cm × 8.5cm', care: 'Hand wash.', tags: ['travel', 'steel', 'commute'],
    shape: 'travel', sold: 105, daysOld: 55,
    variants: [
      { color: 'Midnight', ml: 500, price: 9000, stock: 25 },
      { color: 'Coral', ml: 500, price: 9000, stock: 20 },
      { color: 'White', ml: 500, price: 9000, stock: 20 },
    ],
  },
  {
    category: 'travel-insulated-cups', name: 'Morning Brew Coffee Tumbler', subType: 'Portable coffee tumbler', type: 'CUP',
    short: 'Insulated coffee tumbler with a cork-look band and sip lid.',
    description: 'An insulated coffee tumbler with a cork-look grip band and a splash-proof sip lid. Keeps coffee hot through 8AM lectures.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Sip lid', hasHandle: false, hasStraw: false, temperature: 'HOT',
    dimensions: '17cm × 8cm', care: 'Hand wash.', tags: ['coffee', 'tumbler', 'hot'],
    shape: 'coffee-tumbler', flags: { deal: true }, sold: 90, daysOld: 42,
    variants: [
      { color: 'Cream', ml: 400, price: 8500, compareAt: 10000, stock: 25 },
      { color: 'Black', ml: 400, price: 8500, compareAt: 10000, stock: 25 },
    ],
  },
  {
    category: 'travel-insulated-cups', name: 'Handled Travel Mug-Tumbler 600ml', subType: 'Handled travel cup', type: 'CUP',
    short: 'Insulated travel cup with a handle and straw lid.',
    description: 'A compact insulated travel cup with a handle and a flip straw lid — the right size for desks and dashboards.',
    material: '18/8 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Flip straw lid', strawType: 'Stainless steel straw', hasHandle: true, hasStraw: true, temperature: 'HOT_AND_COLD',
    dimensions: '20cm × 9cm', care: 'Hand wash.', tags: ['handle', 'insulated', 'travel', 'straw'],
    shape: 'big-tumbler', sold: 48, daysOld: 6,
    variants: [
      { color: 'Lilac', ml: 600, price: 11500, stock: 15 },
      { color: 'Mint', ml: 600, price: 11500, stock: 15 },
    ],
  },
  {
    category: 'travel-insulated-cups', name: 'Reusable Insulated Cup 350ml', subType: 'Reusable insulated drinking cup', type: 'CUP',
    short: 'Small insulated cup — your reusable alternative to disposable cups.',
    description: 'A small, stackable insulated cup with a press lid. Bring it to the cafeteria and skip disposable cups.',
    material: '304 stainless steel', insulation: 'Double-wall vacuum', lidType: 'Press-fit lid', hasHandle: false, hasStraw: false, temperature: 'HOT_AND_COLD',
    dimensions: '12cm × 8.5cm', care: 'Hand wash.', tags: ['reusable', 'small', 'insulated'],
    shape: 'travel', flags: { deal: true }, sold: 60, daysOld: 22,
    variants: [
      { color: 'Peach', ml: 350, price: 6000, compareAt: 7000, stock: 30 },
      { color: 'Sky Blue', ml: 350, price: 6000, compareAt: 7000, stock: 30 },
    ],
  },

  // ── Complementary add-ons (accessories, not a primary category) ──
  {
    category: 'glass-cups-with-straws', name: 'Replacement Glass Straws (4-pack + brush)', subType: 'Accessory — replacement straws', type: 'ACCESSORY',
    short: 'Spare glass straws with a cleaning brush.',
    description: 'Four spare borosilicate glass straws (two straight, two bent) with a cleaning brush. Fits our glass cans and tumblers.',
    material: 'Borosilicate glass', dimensions: '20cm × 0.8cm', care: 'Dishwasher safe.', tags: ['accessory', 'straw', 'replacement'],
    shape: 'straws', glass: true, sold: 70, daysOld: 60,
    variants: [{ color: 'Clear', ml: 0, price: 1500, stock: 80, option: '4-pack' }],
  },
  {
    category: 'everyday-sports-bottles', name: 'Bottle Cleaning Brush Set', subType: 'Accessory — cleaning brush', type: 'ACCESSORY',
    short: 'Long bottle brush plus straw and lid brushes.',
    description: 'A 3-piece cleaning set: long bottle brush, straw brush and lid-gap brush. Keeps every bottle fresh.',
    material: 'Nylon bristles, PP handle', care: 'Rinse and air dry.', tags: ['accessory', 'cleaning', 'brush'],
    shape: 'brush', sold: 45, daysOld: 60,
    variants: [{ color: 'Sage', ml: 0, price: 1200, stock: 80, option: '3-piece set' }],
  },
  {
    category: 'insulated-bottles', name: 'Neoprene Bottle Sleeve', subType: 'Accessory — sleeve', type: 'ACCESSORY',
    short: 'Protective sleeve with a carry handle for 500–750ml bottles.',
    description: 'A soft neoprene sleeve that protects your bottle from dents and adds a carry handle. Fits 500–750ml bottles.',
    material: 'Neoprene', care: 'Hand wash.', tags: ['accessory', 'sleeve'],
    shape: 'sleeve', sold: 25, daysOld: 30,
    variants: [
      { color: 'Black', ml: 0, price: 1800, stock: 40, option: 'Fits 500–750ml' },
      { color: 'Lilac', ml: 0, price: 1800, stock: 40, option: 'Fits 500–750ml' },
    ],
  },
  {
    category: 'motivational-bottles', name: 'Adjustable Bottle Carrying Strap', subType: 'Accessory — carrying strap', type: 'ACCESSORY',
    short: 'Cross-body strap that fits most bottles and tumblers.',
    description: 'An adjustable cross-body strap with a silicone holder — carry your bottle hands-free between classes.',
    material: 'Polyester webbing, silicone', care: 'Hand wash.', tags: ['accessory', 'strap'],
    shape: 'strap', sold: 30, daysOld: 30,
    variants: [
      { color: 'Charcoal', ml: 0, price: 2000, stock: 40, option: 'Adjustable' },
      { color: 'Blush Pink', ml: 0, price: 2000, stock: 40, option: 'Adjustable' },
    ],
  },
];

export interface SeedBundle {
  name: string;
  description: string;
  price: number;
  items: { product: string; color: ColorName; ml?: number; quantity?: number }[];
}

export const BUNDLES: SeedBundle[] = [
  { name: 'Campus Essentials', description: 'A time-marker bottle for class and an insulated flask for tea — everything you need for a full campus day.', price: 12500,
    items: [{ product: 'Daily Goals 1L Time-Marker Bottle', color: 'Sage' }, { product: 'Campus Thermal Flask 500ml', color: 'Black' }] },
  { name: 'Study Essentials', description: 'Quote bottle plus a coffee tumbler for long library nights.', price: 10500,
    items: [{ product: 'Study Buddy 600ml Quote Bottle', color: 'Butter' }, { product: 'Morning Brew Coffee Tumbler', color: 'Cream' }] },
  { name: 'Gym Essentials', description: 'Flip-top gym bottle, squeeze bottle and a cleaning brush set.', price: 5900,
    items: [{ product: 'Flip-Top Gym Bottle', color: 'Black' }, { product: 'Squeeze Sports Bottle', color: 'Red' }, { product: 'Bottle Cleaning Brush Set', color: 'Sage' }] },
  { name: 'Hydration Collection', description: '2L motivational bottle plus a 24-hour insulated bottle — never run dry.', price: 15000,
    items: [{ product: '2L "You Got This" Half-Gallon Bottle', color: 'Ocean Gradient' }, { product: 'Arctic 24H Vacuum-Insulated Bottle', color: 'Sage', ml: 500 }] },
  { name: 'Aesthetic Cup Collection', description: 'Iced coffee glass can, studded tumbler and a pastel cup — the full aesthetic.', price: 9500,
    items: [{ product: 'Iced Coffee Glass Can with Bamboo Lid', color: 'Clear', ml: 400 }, { product: 'Studded Acrylic Tumbler', color: 'Lilac' }, { product: 'Pastel Cup with Straw', color: 'Peach' }] },
  { name: 'Best Friends Bundle', description: 'Two matching studded tumblers — one for you, one for your bestie.', price: 8200,
    items: [{ product: 'Studded Acrylic Tumbler', color: 'Blush Pink', quantity: 2 }] },
  { name: 'His and Hers', description: 'Matching insulated travel tumblers in Charcoal and Blush Pink.', price: 34000,
    items: [{ product: 'Voyager 40oz Insulated Travel Tumbler', color: 'Charcoal' }, { product: 'Voyager 40oz Insulated Travel Tumbler', color: 'Blush Pink' }] },
  { name: 'Student Starter Pack', description: 'Pocket bottle, pastel cup and replacement straws — the affordable starter kit.', price: 4900,
    items: [{ product: 'Pocket Portable Bottle 500ml', color: 'Lilac' }, { product: 'Pastel Cup with Straw', color: 'Mint' }, { product: 'Replacement Glass Straws (4-pack + brush)', color: 'Clear' }] },
];
