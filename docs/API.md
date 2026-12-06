# The Drinkware — REST API reference

Base path: `/api/v1`. All bodies are JSON unless noted. Money fields ending in `Kobo` are integers in kobo
(₦1 = 100 kobo). **Admin write endpoints take whole naira** (`price`, `fee`, `minSubtotal`, …) and convert on the server.

## Conventions

| Topic | Rule |
|---|---|
| Sessions | httpOnly cookie `dw_session` (opaque token; only its SHA-256 hash is stored). Set by register/login. |
| CSRF | Every non-GET request must send header `X-CSRF-Token` equal to the `dw_csrf` cookie. `GET /auth/csrf` issues one. The Paystack webhook is exempt (it is signature-checked instead). |
| Guest cart | Cookie `dw_cart`; merged into the account cart on sign-in. |
| Errors | `{ "error": { "code", "message", "details"? } }`. Codes include BAD_REQUEST, UNAUTHORIZED, FORBIDDEN, NOT_FOUND, CONFLICT, IN_USE, UPLOAD, RATE_LIMITED, INTERNAL. Validation errors carry `details.fieldErrors`. |
| Pagination | `?page=1&pageSize=20` (max 100) → `{ data: [...], meta: { page, pageSize, total, totalPages } }` |
| Rate limits | General API limit per IP; stricter limits on auth, password/verification and checkout/payment routes. |

## Health
| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ status, db }` — checks the database. Not under `/v1`. |

## Auth — `/auth`
| Method | Path | Auth | Body / notes |
|---|---|---|---|
| GET | `/csrf` | – | Issues the CSRF cookie |
| POST | `/register` | – | `email, password, firstName, lastName, phone?, universityId?, marketingOptIn?, referralCode?` → `{ user }`, signs in |
| POST | `/login` | – | `email, password` → `{ user }` |
| POST | `/logout` | – | Ends the session |
| GET | `/me` | – | `{ user \| null }` (includes `permissions`) |
| POST | `/verify-email` | – | `token` |
| POST | `/resend-verification` | user | |
| POST | `/forgot-password` | – | `email` — always answers the same way (no account enumeration) |
| POST | `/reset-password` | – | `token, password` — signs out every session |

Passwords: 8–128 chars, at least one letter and one number. Phone numbers: Nigerian formats (`080…`, `+234…`).

## Account — `/account` (signed-in user only; every query is scoped to that user)
| Method | Path | Notes |
|---|---|---|
| PATCH | `/profile` | `firstName?, lastName?, phone?, universityId?, marketingOptIn?` |
| POST | `/password` | `currentPassword, newPassword` — signs out other sessions |
| GET / POST | `/addresses` | Address: `label, fullName, phone, line1, line2?, city, state, universityId?, campusId?, deliveryZoneId?, hostel?, instructions?, isDefault?` |
| PATCH / DELETE | `/addresses/:id` | |
| GET | `/orders` | Paged order summaries |
| GET | `/orders/:orderNumber` | Order detail |

## Catalog (public)
| Method | Path | Notes |
|---|---|---|
| GET | `/home` | Categories, trending, best sellers, new arrivals, student deals, featured, bundles, banners, testimonials |
| GET | `/categories`, `/categories/:slug` | |
| GET | `/products` | `q, category, minPrice, maxPrice` (naira), `color` (comma list), `capacity` (`min-max` ml bands, comma list), `material`, `inStock`, `deal`, `sort` (`newest`, `popular`, `price_asc`, `price_desc`, `rating`), paging |
| GET | `/products/facets?category=` | Colours, materials, capacities, price range |
| GET | `/products/:slug` | Detail with variants, live availability, type-specific attributes, related products |
| GET | `/products/:slug/reviews` | Published reviews + rating distribution |
| POST | `/products/:slug/reviews` | user · multipart: `rating, title?, body, photos[]` (≤3 images). One review per product per user. Verified-purchase flag is computed server-side |
| GET | `/bundles`, `/bundles/:slug`, `/deals`, `/testimonials` | |
| POST | `/newsletter` | `email, source?` |

## Cart — `/cart` (guest or user)
| Method | Path | Notes |
|---|---|---|
| GET | `/` | Cart with server-computed prices, availability and totals |
| POST | `/items` | `variantId` **or** `bundleId`, `quantity` (1–50) |
| PATCH / DELETE | `/items/:id` | |
| POST / DELETE | `/coupon` | `code` |

Prices in the cart are always recomputed on the server; client-sent prices are never accepted.

## Wishlist — `/wishlist` (user)
`GET /`, `POST /:productId`, `DELETE /:productId`.

## Delivery (public)
| Method | Path | Notes |
|---|---|---|
| GET | `/delivery/universities` | Active universities and campuses |
| GET | `/delivery/states` | States with delivery |
| GET | `/delivery/zones` | `universityId?, campusId?, state?, city?` → matching active options |

## Checkout and payments
| Method | Path | Notes |
|---|---|---|
| POST | `/checkout/quote` | `deliveryZoneId?, email?` → totals for the current cart |
| POST | `/checkout` | Contact + address + `deliveryZoneId` + `saveAddress?`. In one transaction: re-prices the cart, validates the coupon, **reserves stock**, creates the order (status `PENDING_PAYMENT`, expires after `ORDER_PAYMENT_WINDOW_MINUTES`). Then initialises Paystack. → `{ order, guestToken, payment: { authorizationUrl, reference } \| null, paymentError }` |
| POST | `/payments/verify` | `reference` — server asks Paystack; marks paid only if Paystack says success **and** amount, currency and reference match. → `{ outcome: paid \| already_paid \| pending \| failed \| mismatch \| paid_after_expiry, order }` |
| POST | `/payments/initialize` | `orderNumber, token?` — new Paystack session for an unpaid order (owner or guest token) |
| POST | `/payments/paystack/webhook` | Paystack only. Raw body, `x-paystack-signature` HMAC-SHA512 check, de-duplicated by payload hash, then the same server-side verification as above |
| GET | `/orders/track` | `orderNumber` + (`token` from checkout **or** `email`) |

Order states: `PENDING_PAYMENT → PAID → CONFIRMED → PROCESSING → READY_FOR_DISPATCH → SHIPPED → OUT_FOR_DELIVERY → DELIVERED`, plus `CANCELLED` and `REFUNDED`.
`PAID` can only be reached through verified payment — never through the admin status endpoint or the browser callback.

## Admin — `/admin` (staff only; each route checks a permission)

| Area | Endpoints | Permission |
|---|---|---|
| Dashboard | `GET /dashboard` (revenue hidden without `reports.sales`) | `dashboard.view` |
| Reports | `GET /reports/:type` (`sales`, `revenue`, `orders`, `products`, `inventory`, `customers`) `?from&to&groupBy` | per type: `reports.sales` / `reports.inventory` / `reports.customers` |
| Categories | `GET/POST /catalog/categories`, `PATCH /catalog/categories/:id`, `POST /catalog/categories/:id/image` | `products.manage` |
| Products | `GET/POST /catalog/products`, `GET/PATCH/DELETE /catalog/products/:id` (delete only if never ordered), `POST /catalog/products/:id/archive`, `/restore` | `products.manage` |
| Variants | `POST /catalog/products/:id/variants`, `PATCH/DELETE /catalog/variants/:id` (ordered variants are deactivated, not deleted) | `products.manage` |
| Images | `POST /catalog/products/:id/images` (multipart `images[]`, ≤8), `PATCH/DELETE /catalog/images/:id` | `products.manage` |
| Inventory | `GET /inventory?q&lowStock`, `POST /inventory/:variantId/adjust` (`delta, type: ADJUSTMENT\|RESTOCK, reason`), `PATCH /inventory/:variantId` (`lowStockThreshold`), `GET /inventory/movements` | `inventory.manage` |
| Orders | `GET /orders?q&status&paymentStatus&deliveryStatus&universityId&from&to`, `GET /orders/:id` | `orders.view` |
| | `POST /orders/:id/status` (`status, note?, restock?, courier?, riderPhone?, trackingNote?`), `PATCH /orders/:id/delivery`, `POST /orders/:id/reverify-payment` | `orders.manage` |
| Customers | `GET /customers`, `GET /customers/:id` | `customers.view` |
| | `PATCH /customers/:id` (`isActive`, `isAmbassador`) | `customers.manage` |
| Marketing | coupons, bundles (+ image), banners (+ image), `POST /marketing/merchandising`, testimonials, newsletter | `marketing.manage` |
| Reviews | `GET /marketing/reviews`, `PATCH /marketing/reviews/:id` (`PUBLISHED\|HIDDEN`) | `reviews.moderate` |
| Delivery | universities, campuses, zones (`fee`, `freeAbove` in naira; `city: "*"` = whole state) | `delivery.configure` |
| Staff | `GET/POST /staff`, `PATCH /staff/:id` (role / active; not yourself) | `staff.manage` |

### Roles

| Permission | Administrator | Inventory manager | Order manager |
|---|:-:|:-:|:-:|
| dashboard.view | ✓ | ✓ | ✓ |
| products.manage, inventory.manage, reports.inventory | ✓ | ✓ | |
| orders.view, orders.manage, customers.view, reports.sales | ✓ | | ✓ |
| customers.manage, marketing.manage, delivery.configure, reviews.moderate, reports.customers, staff.manage | ✓ | | |
