# The Drinkware — Architecture (Phase 1)

Student-focused water bottle and aesthetic cup store for Nigerian university students.
This document records the architecture decisions made before implementation. Where the
code later diverges, the code wins and this file should be updated.

## 1. Starting point

The repository `the_drinkware` was empty (no commits, no files). Nothing was overwritten.

## 2. Architecture overview

```
 Browser (React SPA, mobile-first)
        │  HTTPS, JSON (REST /api/v1), cookies
        ▼
 Nginx ──► serves frontend/dist (static) and /uploads (static, product images)
   │
   └──► proxy /api ──► Node.js + Express (TypeScript)  ── PM2 (Windows service), 127.0.0.1 only
                          │  Prisma ORM (parameterised SQL, transactions)
                          ▼
                       PostgreSQL 14+
                          │
 Paystack API ◄──────────┘ (initialize + verify, server-side only)
 Paystack webhooks ─────► POST /api/v1/payments/paystack/webhook (HMAC-SHA512 verified)
 SMTP server   ◄──────── nodemailer (optional; logged to console when not configured)
```

* The frontend never talks to PostgreSQL and holds no secrets. The only "public" config it
  gets is the API base URL.
* All business rules — prices, discounts, delivery fees, stock, payment state — are computed
  on the server. Client-submitted amounts are ignored.
* Local development needs only Node.js and PostgreSQL. Nginx, TLS and PM2 are production-only.

## 3. Key decisions

| Topic | Decision | Why |
|---|---|---|
| Repo layout | npm workspaces monorepo: `backend/`, `frontend/` | One install, clear separation |
| Money | Integers in **kobo** (₦1 = 100 kobo) everywhere | No float errors; Paystack uses kobo |
| Auth | Opaque session token in an `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookie; only a SHA-256 hash stored in `sessions` | Revocable on logout, not readable by JS (XSS-resistant), no JWT revocation problem |
| CSRF | Double-submit token: `csrf_token` cookie + `X-CSRF-Token` header required on every non-GET request (webhook exempt) | Cookie auth needs CSRF protection |
| Passwords | bcrypt (cost 12) via `bcryptjs` | No native build needed on the server |
| Roles | `CUSTOMER`, `ADMIN`, `INVENTORY_MANAGER`, `ORDER_MANAGER` with a permission map checked in middleware | Server-side RBAC |
| Product attributes | Typed nullable columns on `products` (material, insulation, lid type, straw type, handle, hot/cold, dimensions) plus `productType` (BOTTLE / CUP / ACCESSORY) deciding which are shown | Structured, filterable, indexable; no EAV mess |
| Variants | `product_variants` (colour name + hex, capacity ml, option label, price, compare-at price, SKU) | Covers colour/capacity/config options |
| Inventory | `inventory` row per variant: `on_hand`, `reserved`, `low_stock_threshold`; every change writes an `inventory_movements` row | Auditable stock |
| Stock flow | Reserve at order creation (guarded `UPDATE … WHERE on_hand - reserved >= qty`), convert to a sale on confirmed payment, release on cancellation/expiry | No overselling under concurrency |
| Order snapshot | `order_items` copy product name, variant label, SKU, unit price; FKs to product/variant are `SET NULL` | History survives product edits/deletes |
| Payments | Paystack initialize on the server with the server-computed total; order becomes PAID only after server verification (`/transaction/verify`) **and** amount/currency match; webhooks verified by HMAC-SHA512 and stored idempotently | Never trust the client callback |
| Images | `StorageDriver` interface; `LocalStorageDriver` writes to `backend/uploads`, served by Nginx; S3 driver can be added without schema changes (DB stores `storage_key` + `url`) | Physical server now, S3 later |
| Upload safety | multer memory storage, 5 MB limit, magic-byte check, re-encode with `sharp` to WebP (strips metadata/polyglots), random file names | Secure uploads |
| Guest checkout | Guest cart via random `cart_token` cookie; guest orders get a random access token (hash stored) for tracking | Students often buy without accounts |
| Email | `nodemailer` SMTP; when `SMTP_HOST` is empty the email is logged and the notification is stored with status `SKIPPED` | Works locally without credentials |
| Seed images | Generated SVG product illustrations per category/colour | Real photography isn't available here; replace through the admin |

## 4. Folder structure

```
the_drinkware/
├── package.json              # workspaces + convenience scripts
├── README.md
├── docs/
│   ├── ARCHITECTURE.md       # this file
│   ├── API.md                # endpoint reference
│   ├── DEPLOYMENT.md         # Windows server guide (PM2, Nginx, backups)
│   └── PROGRESS.md           # development progress log
├── backend/
│   ├── prisma/  schema.prisma, migrations/, seed.ts, seed-data/
│   ├── src/
│   │   ├── config/        env (zod-validated), logger, prisma client
│   │   ├── middleware/    auth, rbac, csrf, rate limit, error handler, upload
│   │   ├── modules/       one folder per domain: routes + controller + service + schemas
│   │   │   ├── auth/ account/ catalog/ cart/ wishlist/ delivery/ checkout/
│   │   │   ├── orders/ payments/ reviews/ marketing/ admin/ notifications/
│   │   ├── services/      storage/, paystack/, email/
│   │   ├── utils/         money, slug, tokens, http errors, pagination
│   │   ├── app.ts         express app (no listen; used by tests)
│   │   └── server.ts      listen + graceful shutdown
│   ├── tests/             vitest + supertest integration tests (real PostgreSQL)
│   └── uploads/           local image storage (git-ignored)
└── frontend/
    ├── src/
    │   ├── components/    ui/ (design system), product/, layout/, admin/
    │   ├── pages/         storefront, account, checkout, admin
    │   ├── layouts/       StoreLayout, AdminLayout, AccountLayout
    │   ├── context/       Auth, Cart, Wishlist, Toast
    │   ├── services/      axios client + API modules
    │   ├── hooks/ types/ utils/ assets/
    └── public/
```

"Module" folders replace the suggested split of `controllers/ services/ routes/ validators/`
at top level: each domain keeps its route, controller, service and zod schemas together,
which keeps a growing codebase navigable. Cross-cutting pieces stay in the top-level folders.

## 5. Database design

PostgreSQL, UUID primary keys (`gen_random_uuid()`), `created_at`/`updated_at` on mutable tables,
`snake_case` table/column names mapped from Prisma.

**Identity**: `users` (email unique, password_hash, role enum, email_verified_at, phone,
university_id, referral_code, referred_by_id), `sessions` (token_hash unique, expires_at),
`auth_tokens` (email verification / password reset; hash, type, expires_at, used_at),
`addresses` (user_id, label, full name, phone, line1, city, state, university/campus/zone, default flag).

> `roles`: implemented as a PostgreSQL enum on `users.role` plus a permission map in code.
> A separate table adds joins without benefit for four fixed roles; it can be promoted to a
> table if custom roles are ever needed.

**Delivery**: `universities` (name, slug, state, city, active), `campuses` (university_id, name),
`delivery_zones` (name, type enum CAMPUS / HOSTEL / FACULTY / RESIDENTIAL_AREA / STANDARD,
university_id?, campus_id?, state, city, fee, estimated days, active). Nothing is hard-coded:
seed data is only a starting example.

**Catalog**: `categories` (slug unique, name, description, image, sort order),
`products` (category_id, slug unique, name, description, product_type, typed attributes,
is_active / archived_at, is_featured, is_student_deal, is_best_seller, deal_ends_at,
sold_count, rating_avg, rating_count), `product_images` (storage_key, url, alt, sort, variant_id?),
`product_variants` (sku unique, colour, colour_hex, capacity_ml, option_label, price, compare_at_price),
`inventory` (variant_id unique, on_hand ≥ 0, reserved ≥ 0, low_stock_threshold),
`inventory_movements` (variant_id, type, quantity, reason, order_id?, actor_id?).

**Shopping**: `carts` (user_id unique? / token unique?, coupon_id?), `cart_items`
(variant_id **or** bundle_id — enforced by a CHECK constraint), `wishlists`, `wishlist_items`
(unique wishlist+product).

**Orders & payments**: `orders` (order_number unique, user_id?, contact + delivery snapshot,
university/campus/zone ids + names, subtotal, discount, delivery_fee, total, status enum,
payment_status enum, coupon_id?, guest_token_hash, stock_state), `order_items` (snapshot),
`order_status_history` (from, to, note, actor, timestamp), `payments` (reference unique,
amount, status, channel, paid_at, gateway_response), `payment_webhooks` (payload hash unique,
event, reference, processed_at, result), `deliveries` (order_id unique, status, courier, notes,
dispatched_at, delivered_at).

**Marketing**: `coupons` (code unique, type PERCENT / FIXED / FREE_DELIVERY, value, min subtotal,
max discount, window, usage limit, per-user limit, first-order-only, active),
`coupon_redemptions` (unique order), `bundles` + `bundle_items`, `banners`, `testimonials`,
`newsletter_subscribers`.

**Reviews**: `reviews` (unique product+user, rating 1–5 CHECK, title, body, is_verified_purchase —
set by the server only when the user has a paid order containing the product, status),
`review_images`.

**Other**: `notifications` (channel, recipient, subject, status, error),
`referrals` (referrer, referee, order?, reward status) — prepared for a later phase.

Transactions are used for: order creation (stock reservation + coupon + cart clearing),
payment confirmation (status + stock conversion + coupon redemption + history), cancellation
(stock release), stock adjustments, and admin order-status changes.

## 6. API design (summary — see `API.md` for the full list)

Base path `/api/v1`. JSON in/out. Errors: `{ "error": { "code", "message", "details?" } }`.
Lists: `?page=&pageSize=` → `{ data, meta: { page, pageSize, total, totalPages } }`.

| Area | Endpoints |
|---|---|
| Auth | `GET /auth/csrf`, `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Account | `PATCH /account/profile`, `POST /account/password`, `GET/POST/PATCH/DELETE /account/addresses[/:id]`, `GET /account/orders`, `GET /account/orders/:orderNumber` |
| Catalog | `GET /home`, `GET /categories`, `GET /categories/:slug`, `GET /products` (q, category, minPrice, maxPrice, colour, material, capacity, inStock, deal, sort, page), `GET /products/facets`, `GET /products/:slug`, `GET /bundles`, `GET /bundles/:slug`, `GET /testimonials`, `POST /newsletter` |
| Reviews | `GET /products/:slug/reviews`, `POST /products/:slug/reviews` (auth, optional photos) |
| Delivery | `GET /delivery/universities`, `GET /delivery/zones` (?universityId, campusId, state, city), `GET /delivery/states` |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`, `POST /cart/coupon`, `DELETE /cart/coupon` |
| Wishlist | `GET /wishlist`, `POST /wishlist/:productId`, `DELETE /wishlist/:productId` |
| Checkout | `POST /checkout/quote`, `POST /checkout` → `{ order, authorizationUrl }` |
| Orders | `GET /orders/track?orderNumber=&token=` (guest) |
| Payments | `POST /payments/verify` (`{ reference }`, re-checks with Paystack), `POST /payments/paystack/webhook` |
| Admin | `/admin/dashboard`, `/admin/products`, `/admin/categories`, `/admin/inventory`, `/admin/orders`, `/admin/customers`, `/admin/coupons`, `/admin/bundles`, `/admin/banners`, `/admin/universities`, `/admin/campuses`, `/admin/delivery-zones`, `/admin/reviews`, `/admin/reports/:type`, `/admin/staff` |

### Role permissions

| Permission | ADMIN | INVENTORY_MANAGER | ORDER_MANAGER |
|---|:-:|:-:|:-:|
| dashboard.view | ✔ | ✔ | ✔ |
| products.manage, categories.manage | ✔ | ✔ | |
| inventory.manage | ✔ | ✔ | |
| orders.view, orders.manage, deliveries.manage | ✔ | | ✔ |
| customers.view | ✔ | | ✔ |
| marketing.manage (coupons, bundles, banners, deals) | ✔ | | |
| delivery.configure (universities, zones, fees) | ✔ | | |
| reports.view | ✔ | ✔ (inventory) | ✔ (orders) |
| staff.manage, customers.manage | ✔ | | |

## 7. Order & payment state machine

```
PENDING_PAYMENT ──(verified payment)──► PAID ──► CONFIRMED ──► PROCESSING ──► READY_FOR_DISPATCH
      │                                  │                                         │
      └─(cancel / expiry: release stock) └─► CANCELLED / REFUNDED (admin)          ▼
                                                     SHIPPED ──► OUT_FOR_DELIVERY ──► DELIVERED
```
Admin transitions are validated against an allowed-transition table; every change writes
`order_status_history`. Only the payment service can move an order to PAID.

## 8. Development milestones

1. **Phase 1** — this document, API reference, progress log.
2. **Phase 2/3** — backend foundation (config, Prisma schema, migration, seed), auth,
   catalog, cart, wishlist, delivery, checkout, orders, inventory; storefront UI with the
   design system, homepage, listing, product details, wishlist, cart, checkout.
3. **Phase 4** — admin dashboard: overview, products/variants/images, inventory, orders,
   customers, marketing (coupons, bundles, banners, deals), delivery config, reports.
4. **Phase 5** — Paystack (initialize, verify, webhook), email notifications, storage driver.
5. **Phase 6** — test suite, security review, deployment guide for the physical server.

## 9. Dependencies

Backend: express 5, zod 3, @prisma/client + prisma 6, bcryptjs, cookie-parser, helmet, cors,
express-rate-limit, multer, sharp, nodemailer, pino + pino-http, dotenv.
Dev: typescript, tsx, vitest, supertest.

Frontend: react 19, react-dom, react-router 7, axios, lucide-react, tailwindcss 4
(+ @tailwindcss/vite), @fontsource-variable fonts (self-hosted — no Google Fonts calls).
Dev: vite 7, typescript, vitest, @testing-library/react, jsdom, @playwright/test (E2E).

## 10. Credentials and settings needed from the owner

* Paystack secret + public keys (test keys for staging, live keys for production).
* SMTP host/port/user/password and the "from" address.
* For deployment (answered): Windows server, PM2, manual install, backups to a private GitHub
  repository. Still open: exact Windows Server version, domain name, public IP / network setup.

## 11. Frontend design system

| Token | Value | Use |
|---|---|---|
| rice | `#F7F4EE` | Page background |
| cream | `#EDE5D6` | Panels, image wells |
| ink | `#262320` | Text, secondary buttons |
| zobo (hibiscus) | `#A3195B` | Primary actions, sale prices, progress |
| sage / lilac / butter / sky | `#DCE7D9` / `#E6E0F2` / `#F6EBC8` / `#DCEAF2` | Pastel highlights for categories and status badges |

* **Type:** Unbounded (display) and Instrument Sans (body), self-hosted through Fontsource. No requests go to font CDNs.
* **Signature device:** the time-marker ruler from motivational bottles. It is the hourly fill gauge in the hero and the small tick marks beside section headings.
* **Shape:** 4px radius for images and inputs, 8px for buttons and panels.
* **Mobile first:** every page is laid out for a 360–390px phone first. Admin tables collapse to stacked rows on phones.
* **Accessibility:** visible focus rings, a skip link, labelled form fields with inline errors, `aria-current` on navigation and order progress, and a hidden data table behind the revenue chart for screen readers.

## 12. Testing

* **Backend:** Vitest and Supertest against a real PostgreSQL test database (`*_test`). Global setup runs `prisma migrate deploy` (never a reset), and each suite truncates its tables. Covers auth, catalogue filters, cart, coupons, checkout, concurrent oversell protection, Paystack webhook signature and replay, expiry, admin permissions and the order state machine.
* **Frontend:** Vitest and Testing Library for formatting, redirect safety and key components.
* **E2E:** Playwright against the running app: browsing and filtering, guest checkout, payment-return handling, registration with admin lockout, and admin navigation.
