import { api } from './api';
import type {
  Address, Banner, Bundle, Cart, Category, DeliveryZone, OrderDetail, OrderSummary, Paged, ProductCard, ProductDetail,
  Review, Testimonial, Totals, University, User,
} from '../types';

export const authApi = {
  me: () => api.get<{ user: User | null }>('/auth/me').then((r) => r.data.user),
  login: (email: string, password: string) => api.post<{ user: User }>('/auth/login', { email, password }).then((r) => r.data.user),
  register: (input: Record<string, unknown>) => api.post<{ user: User }>('/auth/register', input).then((r) => r.data.user),
  logout: () => api.post('/auth/logout'),
  forgot: (email: string) => api.post<{ message: string }>('/auth/forgot-password', { email }).then((r) => r.data),
  reset: (token: string, password: string) => api.post('/auth/reset-password', { token, password }),
  verify: (token: string) => api.post('/auth/verify-email', { token }),
  resendVerification: () => api.post('/auth/resend-verification'),
};

export interface HomeData {
  categories: Category[];
  trending: ProductCard[];
  bestSellers: ProductCard[];
  newArrivals: ProductCard[];
  studentDeals: ProductCard[];
  featured: ProductCard[];
  bundles: Bundle[];
  banners: Banner[];
  testimonials: Testimonial[];
}

export interface Facets {
  materials: string[];
  colors: { name: string; hex: string | null }[];
  capacities: number[];
  priceRange: { minKobo: number; maxKobo: number };
}

export const catalogApi = {
  home: () => api.get<HomeData>('/home').then((r) => r.data),
  categories: () => api.get<{ data: Category[] }>('/categories').then((r) => r.data.data),
  category: (slug: string) => api.get<{ category: Category }>(`/categories/${slug}`).then((r) => r.data.category),
  products: (params: URLSearchParams) => api.get<Paged<ProductCard>>(`/products?${params.toString()}`).then((r) => r.data),
  facets: (category?: string) => api.get<Facets>('/products/facets', { params: { category } }).then((r) => r.data),
  product: (slug: string) => api.get<{ product: ProductDetail }>(`/products/${slug}`).then((r) => r.data.product),
  bundles: () => api.get<{ data: Bundle[] }>('/bundles').then((r) => r.data.data),
  reviews: (slug: string, page = 1) =>
    api.get<Paged<Review> & { distribution: Record<string, number> }>(`/products/${slug}/reviews`, { params: { page, pageSize: 10 } }).then((r) => r.data),
  submitReview: (slug: string, form: FormData) => api.post(`/products/${slug}/reviews`, form),
  subscribe: (email: string) => api.post<{ message: string }>('/newsletter', { email, source: 'footer' }).then((r) => r.data),
};

export const cartApi = {
  get: () => api.get<Cart>('/cart').then((r) => r.data),
  add: (body: { variantId?: string; bundleId?: string; quantity: number }) => api.post<Cart>('/cart/items', body).then((r) => r.data),
  update: (id: string, quantity: number) => api.patch<Cart>(`/cart/items/${id}`, { quantity }).then((r) => r.data),
  remove: (id: string) => api.delete<Cart>(`/cart/items/${id}`).then((r) => r.data),
  applyCoupon: (code: string) => api.post<Cart>('/cart/coupon', { code }).then((r) => r.data),
  removeCoupon: () => api.delete<Cart>('/cart/coupon').then((r) => r.data),
};

export const wishlistApi = {
  get: () => api.get<{ productIds: string[]; products: ProductCard[] }>('/wishlist').then((r) => r.data),
  add: (productId: string) => api.post<{ productIds: string[]; products: ProductCard[] }>(`/wishlist/${productId}`).then((r) => r.data),
  remove: (productId: string) => api.delete<{ productIds: string[]; products: ProductCard[] }>(`/wishlist/${productId}`).then((r) => r.data),
};

export const deliveryApi = {
  universities: () => api.get<{ data: University[] }>('/delivery/universities').then((r) => r.data.data),
  zones: (params: { universityId?: string; campusId?: string; state?: string; city?: string }) =>
    api.get<{ data: DeliveryZone[] }>('/delivery/zones', { params }).then((r) => r.data.data),
};

export interface CheckoutResult {
  order: { orderNumber: string; totalKobo: number; status: string; expiresAt: string };
  guestToken: string | null;
  payment: { authorizationUrl: string; reference: string } | null;
  paymentError: string | null;
}

export const checkoutApi = {
  quote: (body: { deliveryZoneId?: string; email?: string; couponCode?: string }) =>
    api.post<{ totals: Totals; deliveryZone: { id: string; name: string; estimatedDays: string } | null }>('/checkout/quote', body).then((r) => r.data),
  place: (body: Record<string, unknown>) => api.post<CheckoutResult>('/checkout', body).then((r) => r.data),
  verify: (reference: string) =>
    api.post<{ outcome: string; order: { orderNumber: string; status: string; paymentStatus: string; totalKobo: number } }>('/payments/verify', { reference }).then((r) => r.data),
  retryPayment: (orderNumber: string, token?: string) =>
    api.post<{ authorizationUrl: string }>('/payments/initialize', { orderNumber, token }).then((r) => r.data),
  track: (params: { orderNumber: string; token?: string; email?: string }) =>
    api.get<{ order: OrderDetail }>('/orders/track', { params }).then((r) => r.data.order),
};

export const accountApi = {
  updateProfile: (body: Record<string, unknown>) => api.patch('/account/profile', body),
  changePassword: (currentPassword: string, newPassword: string) => api.post('/account/password', { currentPassword, newPassword }),
  addresses: () => api.get<{ data: Address[] }>('/account/addresses').then((r) => r.data.data),
  addAddress: (body: Record<string, unknown>) => api.post<{ address: Address }>('/account/addresses', body).then((r) => r.data.address),
  updateAddress: (id: string, body: Record<string, unknown>) => api.patch<{ address: Address }>(`/account/addresses/${id}`, body).then((r) => r.data.address),
  deleteAddress: (id: string) => api.delete(`/account/addresses/${id}`),
  orders: (page = 1) => api.get<Paged<OrderSummary>>('/account/orders', { params: { page, pageSize: 10 } }).then((r) => r.data),
  order: (orderNumber: string) => api.get<{ order: OrderDetail }>(`/account/orders/${orderNumber}`).then((r) => r.data.order),
};
