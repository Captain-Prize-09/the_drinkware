import { api } from './api';
import type { OrderDetail, Paged } from '../types';

/** Thin wrappers over /api/v1/admin. Every route is permission-checked on the server. */
const get = <T,>(url: string, params?: object) => api.get<T>(`/admin${url}`, { params }).then((r) => r.data);
const post = <T,>(url: string, body?: unknown) => api.post<T>(`/admin${url}`, body).then((r) => r.data);
const patch = <T,>(url: string, body?: unknown) => api.patch<T>(`/admin${url}`, body).then((r) => r.data);
const del = <T,>(url: string) => api.delete<T>(`/admin${url}`).then((r) => r.data);
const upload = <T,>(url: string, field: string, files: File[]) => {
  const fd = new FormData();
  files.forEach((f) => fd.append(field, f));
  return api.post<T>(`/admin${url}`, fd).then((r) => r.data);
};

export interface Dashboard {
  totals: { revenueKobo: number | null; revenue30dKobo: number | null; sales: number; sales30d: number; orders: number; pendingOrders: number; completedOrders: number; customers: number };
  bestSellers: { productId: string; name: string; units: number; revenueKobo: number | null }[];
  lowStock: { variantId: string; sku?: string; productId?: string; productName?: string; label: string | null; available: number; threshold: number }[];
  recentOrders: { id: string; orderNumber: string; fullName: string; status: string; paymentStatus: string; totalKobo: number; createdAt: string }[];
  daily: { day: string; revenueKobo: number; orders: number }[];
}
export interface AdminProductRow {
  id: string; name: string; slug: string; category: string; image: string | null; isActive: boolean; archivedAt: string | null;
  isFeatured: boolean; isStudentDeal: boolean; isBestSeller: boolean; isTrending: boolean; minPriceKobo: number; soldCount: number;
  variantCount: number; stock: number; lowStock: boolean;
}
export interface AdminVariant {
  id: string; sku: string; colorName: string | null; colorHex: string | null; capacityMl: number | null; optionLabel: string | null;
  priceKobo: number; compareAtKobo: number | null; isActive: boolean; sortOrder: number;
  inventory: { onHand: number; reserved: number; lowStockThreshold: number } | null;
}
export interface AdminProduct {
  id: string; categoryId: string; name: string; slug: string; shortDescription: string | null; description: string;
  productType: 'BOTTLE' | 'CUP' | 'ACCESSORY'; subType: string | null; material: string | null; insulation: string | null; lidType: string | null;
  strawType: string | null; hasHandle: boolean | null; hasStraw: boolean | null; temperature: 'COLD' | 'HOT' | 'HOT_AND_COLD' | null;
  dimensions: string | null; weightGrams: number | null; careInstructions: string | null; tags: string[];
  isActive: boolean; isFeatured: boolean; isBestSeller: boolean; isStudentDeal: boolean; isTrending: boolean; dealEndsAt: string | null; archivedAt: string | null;
  images: { id: string; url: string; alt: string | null; sortOrder: number; variantId: string | null }[];
  variants: AdminVariant[];
}
export interface AdminCategory { id: string; name: string; shortName: string; slug: string; tagline: string | null; description: string | null; accentColor: string | null; imageUrl: string | null; isActive: boolean; sortOrder: number; _count: { products: number } }
export interface InventoryRow { variantId: string; sku: string; productId: string; productName: string; label: string | null; isActive: boolean; onHand: number; reserved: number; available: number; lowStockThreshold: number; isLow: boolean }
export interface Movement { id: string; type: string; quantity: number; onHandAfter: number; reservedAfter: number; reason: string | null; createdAt: string; sku: string; productName: string; label: string | null; actor: string | null; orderNumber: string | null }
export interface AdminOrderRow {
  id: string; orderNumber: string; fullName: string; email: string; phone: string; status: string; paymentStatus: string; totalKobo: number;
  createdAt: string; universityName: string | null; deliveryZoneName: string; delivery: { status: string } | null; _count: { items: number };
}
export type AdminOrder = OrderDetail & { customer: { id: string; email: string; firstName: string; lastName: string } | null; stockState: string; allowedTransitions: string[] };
export interface CustomerRow { id: string; email: string; firstName: string; lastName: string; phone: string | null; isActive: boolean; createdAt: string; emailVerifiedAt: string | null; university: string | null; orderCount: number; totalSpentKobo: number }
export interface Coupon {
  id: string; code: string; description: string | null; type: 'PERCENT' | 'FIXED' | 'FREE_DELIVERY'; value: number; minSubtotalKobo: number; maxDiscountKobo: number | null;
  startsAt: string | null; endsAt: string | null; usageLimit: number | null; perUserLimit: number | null; firstOrderOnly: boolean; requiresAccount: boolean; isActive: boolean; timesUsed: number;
}
export interface AdminBundle {
  id: string; name: string; slug: string; description: string; priceKobo: number; compareAtKobo: number | null; imageUrl: string | null; isActive: boolean;
  startsAt: string | null; endsAt: string | null; sortOrder: number;
  items: { variantId: string; quantity: number; variant: { id: string; sku: string; colorName: string | null; capacityMl: number | null; priceKobo: number; product: { name: string } } }[];
}
export interface AdminBanner { id: string; title: string; subtitle: string | null; ctaLabel: string | null; ctaHref: string | null; placement: string; tone: string; imageUrl: string | null; isActive: boolean; startsAt: string | null; endsAt: string | null; sortOrder: number }
export interface AdminTestimonial { id: string; name: string; university: string | null; quote: string; rating: number; isActive: boolean; sortOrder: number }
export interface AdminReview { id: string; rating: number; title: string | null; body: string; status: 'PUBLISHED' | 'HIDDEN'; isVerifiedPurchase: boolean; createdAt: string; product: { name: string; slug: string }; user: { email: string; firstName: string }; images: { url: string }[] }
export interface AdminUniversity { id: string; name: string; shortName: string | null; state: string; city: string; isActive: boolean; campuses: { id: string; name: string; isActive: boolean }[]; _count: { zones: number; orders: number } }
export interface AdminZone {
  id: string; name: string; type: string; universityId: string | null; campusId: string | null; state: string; city: string; feeKobo: number; freeAboveKobo: number | null;
  estimatedDays: string; isActive: boolean; sortOrder: number; university: { name: string; shortName: string | null } | null; campus: { name: string } | null;
}
export interface Staff { id: string; email: string; firstName: string; lastName: string; role: string; isActive: boolean; lastLoginAt: string | null; createdAt: string }

export const adminApi = {
  dashboard: () => get<Dashboard>('/dashboard'),
  report: <T,>(type: string, params: object) => get<T>(`/reports/${type}`, params),

  categories: () => get<{ data: AdminCategory[] }>('/catalog/categories').then((r) => r.data),
  updateCategory: (id: string, body: object) => patch(`/catalog/categories/${id}`, body),
  categoryImage: (id: string, file: File) => upload(`/catalog/categories/${id}/image`, 'image', [file]),
  products: (params: object) => get<Paged<AdminProductRow>>('/catalog/products', params),
  product: (id: string) => get<{ product: AdminProduct }>(`/catalog/products/${id}`).then((r) => r.product),
  createProduct: (body: object) => post<{ product: { id: string } }>('/catalog/products', body).then((r) => r.product),
  updateProduct: (id: string, body: object) => patch(`/catalog/products/${id}`, body),
  archiveProduct: (id: string) => post(`/catalog/products/${id}/archive`),
  restoreProduct: (id: string) => post(`/catalog/products/${id}/restore`),
  deleteProduct: (id: string) => del(`/catalog/products/${id}`),
  addVariant: (productId: string, body: object) => post(`/catalog/products/${productId}/variants`, body),
  updateVariant: (id: string, body: object) => patch(`/catalog/variants/${id}`, body),
  deleteVariant: (id: string) => del<{ deleted: boolean; deactivated: boolean }>(`/catalog/variants/${id}`),
  uploadImages: (productId: string, files: File[]) => upload(`/catalog/products/${productId}/images`, 'images', files),
  updateImage: (id: string, body: object) => patch(`/catalog/images/${id}`, body),
  deleteImage: (id: string) => del(`/catalog/images/${id}`),

  inventory: (params: object) => get<Paged<InventoryRow>>('/inventory', params),
  adjustStock: (variantId: string, body: { delta: number; type: string; reason: string }) => post(`/inventory/${variantId}/adjust`, body),
  setThreshold: (variantId: string, lowStockThreshold: number) => patch(`/inventory/${variantId}`, { lowStockThreshold }),
  movements: (params: object) => get<Paged<Movement>>('/inventory/movements', params),

  orders: (params: object) => get<Paged<AdminOrderRow>>('/orders', params),
  order: (id: string) => get<{ order: AdminOrder }>(`/orders/${id}`).then((r) => r.order),
  setStatus: (id: string, body: object) => post(`/orders/${id}/status`, body),
  updateDelivery: (id: string, body: object) => patch(`/orders/${id}/delivery`, body),
  reverify: (id: string) => post<{ results: { reference: string; outcome: string }[] }>(`/orders/${id}/reverify-payment`),

  customers: (params: object) => get<Paged<CustomerRow>>('/customers', params),
  customer: (id: string) => get<{ customer: Record<string, unknown> & { orders: AdminOrderRow[]; addresses: unknown[]; totalSpentKobo: number; paidOrderCount: number } }>(`/customers/${id}`).then((r) => r.customer),
  updateCustomer: (id: string, body: object) => patch(`/customers/${id}`, body),

  coupons: (params: object) => get<Paged<Coupon>>('/marketing/coupons', params),
  createCoupon: (body: object) => post('/marketing/coupons', body),
  updateCoupon: (id: string, body: object) => patch(`/marketing/coupons/${id}`, body),
  bundles: () => get<{ data: AdminBundle[] }>('/marketing/bundles').then((r) => r.data),
  createBundle: (body: object) => post<{ bundle: { id: string } }>('/marketing/bundles', body).then((r) => r.bundle),
  updateBundle: (id: string, body: object) => patch(`/marketing/bundles/${id}`, body),
  bundleImage: (id: string, file: File) => upload(`/marketing/bundles/${id}/image`, 'image', [file]),
  deleteBundle: (id: string) => del(`/marketing/bundles/${id}`),
  banners: () => get<{ data: AdminBanner[] }>('/marketing/banners').then((r) => r.data),
  createBanner: (body: object) => post<{ banner: { id: string } }>('/marketing/banners', body).then((r) => r.banner),
  updateBanner: (id: string, body: object) => patch(`/marketing/banners/${id}`, body),
  bannerImage: (id: string, file: File) => upload(`/marketing/banners/${id}/image`, 'image', [file]),
  deleteBanner: (id: string) => del(`/marketing/banners/${id}`),
  merchandise: (body: { productIds: string[]; flag: string; value: boolean; dealEndsAt?: string | null }) => post('/marketing/merchandising', body),
  testimonials: () => get<{ data: AdminTestimonial[] }>('/marketing/testimonials').then((r) => r.data),
  createTestimonial: (body: object) => post('/marketing/testimonials', body),
  updateTestimonial: (id: string, body: object) => patch(`/marketing/testimonials/${id}`, body),
  deleteTestimonial: (id: string) => del(`/marketing/testimonials/${id}`),
  newsletter: (params: object) => get<Paged<{ id: string; email: string; source: string | null; createdAt: string }>>('/marketing/newsletter', params),
  reviews: (params: object) => get<Paged<AdminReview>>('/marketing/reviews', params),
  moderateReview: (id: string, status: 'PUBLISHED' | 'HIDDEN') => patch(`/marketing/reviews/${id}`, { status }),

  universities: () => get<{ data: AdminUniversity[] }>('/delivery/universities').then((r) => r.data),
  createUniversity: (body: object) => post('/delivery/universities', body),
  updateUniversity: (id: string, body: object) => patch(`/delivery/universities/${id}`, body),
  createCampus: (body: object) => post('/delivery/campuses', body),
  updateCampus: (id: string, body: object) => patch(`/delivery/campuses/${id}`, body),
  zones: () => get<{ data: AdminZone[] }>('/delivery/zones').then((r) => r.data),
  createZone: (body: object) => post('/delivery/zones', body),
  updateZone: (id: string, body: object) => patch(`/delivery/zones/${id}`, body),
  deleteZone: (id: string) => del<{ deleted: boolean; deactivated: boolean }>(`/delivery/zones/${id}`),

  staff: () => get<{ data: Staff[] }>('/staff').then((r) => r.data),
  createStaff: (body: object) => post('/staff', body),
  updateStaff: (id: string, body: object) => patch(`/staff/${id}`, body),
};

/** "YYYY-MM-DDTHH:mm" for <input type="datetime-local"> from an ISO string. */
export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
