export type Role = 'CUSTOMER' | 'ADMIN' | 'INVENTORY_MANAGER' | 'ORDER_MANAGER';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  emailVerifiedAt: string | null;
  universityId: string | null;
  referralCode: string | null;
  marketingOptIn: boolean;
  permissions: string[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string | null;
  description: string | null;
  imageUrl: string | null;
  accentColor: string | null;
  productCount?: number;
}

export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  subType: string | null;
  productType: 'BOTTLE' | 'CUP' | 'ACCESSORY';
  category: { slug: string; name: string; shortName: string };
  images: { url: string; alt: string | null }[];
  priceKobo: number;
  compareAtKobo: number | null;
  discountPercent: number;
  defaultVariantId: string | null;
  variantCount: number;
  colors: { name: string; hex: string | null }[];
  capacities: number[];
  inStock: boolean;
  ratingAvg: number;
  ratingCount: number;
  isStudentDeal: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  dealEndsAt: string | null;
}

export interface Variant {
  id: string;
  sku: string;
  colorName: string | null;
  colorHex: string | null;
  capacityMl: number | null;
  optionLabel: string | null;
  priceKobo: number;
  compareAtKobo: number | null;
  available: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
}

export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  subType: string | null;
  productType: 'BOTTLE' | 'CUP' | 'ACCESSORY';
  shortDescription: string | null;
  description: string;
  category: { slug: string; name: string; shortName: string };
  images: { id: string; url: string; alt: string | null; variantId: string | null }[];
  variants: Variant[];
  attributes: { label: string; value: string }[];
  tags: string[];
  ratingAvg: number;
  ratingCount: number;
  isStudentDeal: boolean;
  dealEndsAt: string | null;
  related: ProductCard[];
}

export interface Bundle {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceKobo: number;
  compareAtKobo: number | null;
  imageUrl: string | null;
  endsAt: string | null;
  items: { quantity: number; name: string; label: string }[];
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
  imageUrl: string | null;
  placement: string;
  tone: string;
}

export interface Testimonial {
  id: string;
  name: string;
  university: string | null;
  quote: string;
  rating: number;
}

export interface Totals {
  subtotalKobo: number;
  discountKobo: number;
  deliveryFeeKobo: number;
  totalKobo: number;
  coupon: { code: string; description: string | null; applied: boolean; message?: string } | null;
}

export interface CartLine {
  id: string;
  kind: 'variant' | 'bundle';
  variantId?: string;
  bundleId?: string;
  productSlug?: string;
  bundleSlug?: string;
  name: string;
  variantLabel: string | null;
  imageUrl: string | null;
  unitPriceKobo: number;
  compareAtKobo: number | null;
  quantity: number;
  lineTotalKobo: number;
  available: number;
  purchasable: boolean;
  issue?: string;
}

export interface Cart {
  id: string | null;
  items: CartLine[];
  itemCount: number;
  totals: Totals;
}

export interface University {
  id: string;
  name: string;
  shortName: string | null;
  state: string;
  city: string;
  campuses: { id: string; name: string }[];
}

export interface DeliveryZone {
  id: string;
  name: string;
  type: 'CAMPUS' | 'HOSTEL' | 'FACULTY' | 'RESIDENTIAL_AREA' | 'STANDARD';
  feeKobo: number;
  freeAboveKobo: number | null;
  estimatedDays: string;
  state: string;
  city: string;
}

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  universityId: string | null;
  campusId: string | null;
  deliveryZoneId: string | null;
  hostel: string | null;
  instructions: string | null;
  isDefault: boolean;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalKobo: number;
  createdAt: string;
  items: { productName: string; imageUrl: string | null; quantity: number }[];
  _count: { items: number };
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus: string;
  fullName: string;
  email: string;
  phone: string;
  address: { line1: string; line2: string | null; city: string; state: string; hostel: string | null; instructions: string | null };
  universityName: string | null;
  campusName: string | null;
  deliveryZoneName: string;
  estimatedDelivery: string | null;
  subtotalKobo: number;
  discountKobo: number;
  deliveryFeeKobo: number;
  totalKobo: number;
  couponCode: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  items: { id: string; productName: string; variantLabel: string | null; imageUrl: string | null; unitPriceKobo: number; quantity: number; lineTotalKobo: number; sku: string | null; bundleContents: unknown }[];
  history: { from: string | null; to: string; label?: string; note: string | null; at: string; actor?: string | null }[];
  payments: { reference: string; status: string; amountKobo: number; channel: string | null; paidAt: string | null; createdAt: string }[];
  delivery: { status: string; courier: string | null; riderPhone: string | null; trackingNote: string | null; dispatchedAt: string | null; deliveredAt: string | null } | null;
}

export interface Paged<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Review {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  images: string[];
  author: string;
  university: string | null;
}
