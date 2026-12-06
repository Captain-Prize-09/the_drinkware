import { lazy, Suspense, useState, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { AccountLayout, RequireAuth, ScrollToTop, StoreLayout } from './layouts/StoreLayout';
import { Spinner } from './components/ui/Feedback';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductPage from './pages/ProductPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import CheckoutCompletePage from './pages/CheckoutCompletePage';
import OrderPage from './pages/OrderPage';
import WishlistPage from './pages/WishlistPage';
import BundlesPage from './pages/BundlesPage';
import TrackOrderPage from './pages/TrackOrderPage';
import { ContactPage, DeliveryPage, NotFoundPage } from './pages/InfoPages';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthPages';
import { AccountAddresses, AccountOrderDetail, AccountOrders, AccountOverview, AccountSettings } from './pages/account/AccountPages';

// The admin is code-split so shoppers never download it.
const AdminLayout = lazy(() => import('./layouts/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const RequirePermission = lazy(() => import('./layouts/AdminLayout').then((m) => ({ default: m.RequirePermission })));
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'));
const AdminOrders = lazy(() => import('./pages/admin/OrdersPage'));
const AdminOrderDetail = lazy(() => import('./pages/admin/OrdersPage').then((m) => ({ default: m.OrderDetailPage })));
const AdminCustomers = lazy(() => import('./pages/admin/OrdersPage').then((m) => ({ default: m.CustomersPage })));
const AdminProducts = lazy(() => import('./pages/admin/ProductsPage'));
const AdminProductEdit = lazy(() => import('./pages/admin/ProductsPage').then((m) => ({ default: m.ProductEditPage })));
const AdminCategories = lazy(() => import('./pages/admin/ProductsPage').then((m) => ({ default: m.CategoriesPage })));
const AdminInventory = lazy(() => import('./pages/admin/InventoryPage'));
const AdminMarketing = lazy(() => import('./pages/admin/MarketingPage'));
const AdminDelivery = lazy(() => import('./pages/admin/DeliveryPage'));
const AdminReports = lazy(() => import('./pages/admin/ReportsPage'));
const AdminStaff = lazy(() => import('./pages/admin/StaffPage'));

const gate = (perm: string, el: ReactNode) => <RequirePermission perm={perm}>{el}</RequirePermission>;

export default function App() {
  // Signing in or out swaps the cart (guest cart merges into the account cart), so reload it.
  const [sessionVersion, setSessionVersion] = useState(0);
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ToastProvider>
        <AuthProvider onSessionChange={() => setSessionVersion((v) => v + 1)}>
          <CartProvider reloadKey={sessionVersion}>
            <WishlistProvider>
              <Suspense fallback={<Spinner />}>
                <Routes>
                  <Route element={<StoreLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="shop" element={<ShopPage />} />
                    <Route path="shop/:category" element={<ShopPage />} />
                    <Route path="deals" element={<ShopPage deals />} />
                    <Route path="product/:slug" element={<ProductPage />} />
                    <Route path="bundles" element={<BundlesPage />} />
                    <Route path="cart" element={<CartPage />} />
                    <Route path="checkout" element={<CheckoutPage />} />
                    <Route path="checkout/complete" element={<CheckoutCompletePage />} />
                    <Route path="order/:orderNumber" element={<OrderPage />} />
                    <Route path="track-order" element={<TrackOrderPage />} />
                    <Route path="wishlist" element={<RequireAuth><WishlistPage /></RequireAuth>} />
                    <Route path="delivery" element={<DeliveryPage />} />
                    <Route path="contact" element={<ContactPage />} />
                    <Route path="login" element={<LoginPage />} />
                    <Route path="register" element={<RegisterPage />} />
                    <Route path="forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="reset-password" element={<ResetPasswordPage />} />
                    <Route path="verify-email" element={<VerifyEmailPage />} />
                    <Route path="account" element={<AccountLayout />}>
                      <Route index element={<AccountOverview />} />
                      <Route path="orders" element={<AccountOrders />} />
                      <Route path="orders/:orderNumber" element={<AccountOrderDetail />} />
                      <Route path="addresses" element={<AccountAddresses />} />
                      <Route path="settings" element={<AccountSettings />} />
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                  <Route path="admin" element={<AdminLayout />}>
                    <Route index element={gate('dashboard.view', <DashboardPage />)} />
                    <Route path="orders" element={gate('orders.view', <AdminOrders />)} />
                    <Route path="orders/:id" element={gate('orders.view', <AdminOrderDetail />)} />
                    <Route path="customers" element={gate('customers.view', <AdminCustomers />)} />
                    <Route path="products" element={gate('products.manage', <AdminProducts />)} />
                    <Route path="products/:id" element={gate('products.manage', <AdminProductEdit />)} />
                    <Route path="categories" element={gate('products.manage', <AdminCategories />)} />
                    <Route path="inventory" element={gate('inventory.manage', <AdminInventory />)} />
                    <Route path="marketing" element={<AdminMarketing />} />
                    <Route path="delivery" element={gate('delivery.configure', <AdminDelivery />)} />
                    <Route path="reports" element={gate('dashboard.view', <AdminReports />)} />
                    <Route path="staff" element={gate('staff.manage', <AdminStaff />)} />
                  </Route>
                </Routes>
              </Suspense>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
