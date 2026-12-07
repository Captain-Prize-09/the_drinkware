# Development progress log

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1. Architecture | Architecture, folder structure, database design, API design, milestones, dependencies | Done (`ARCHITECTURE.md`, `API.md`) |
| 2. Storefront | Design system, header and navigation, homepage, shop listing with filters and sorting, product page, bundles, wishlist, cart, checkout, payment return, order tracking | Done |
| 3. Accounts | Register, login, logout, email verification, password reset, profile, addresses, order history, guest checkout | Done |
| 4. Orders and payments | Cart, coupons, delivery zones, stock reservation, order state machine, Paystack initialise, verify and webhook, expiry sweep | Done (live payments need keys) |
| 5. Admin | Overview, products, variants, images, categories, inventory, orders, customers, coupons, bundles, banners, merchandising, testimonials, reviews, newsletter, delivery config, reports with CSV export, staff and roles | Done |
| 6. Quality and deployment | Backend integration tests, frontend unit tests, E2E tests, deployment guide | Done. Windows guide written; domain and IP still to come |

## Log

**2026-12-06**
* Backend: database schema and initial migration (including CHECK constraints, case-insensitive unique email and coupon code, trigram search index), seed data, all public, account, checkout, payment and admin APIs. 35 integration tests against real PostgreSQL, covering a concurrent-checkout oversell test, webhook signature and replay, and payment expiry.
* Frontend: storefront, account area and admin dashboard. Admin code is split into its own bundle, so shoppers don't download it.
* Order emails now link to `/order/<number>`. That page works for signed-in customers and for guests (with the checkout token or the order email).
* Fixed: newer Chromium returns a Promise from `window.scrollTo`, and a scroll effect that returned it crashed the app. Fixed duplicate React and Vite installs. Status labels now match between API and UI.
* Tests: backend 35, frontend unit 11, Playwright E2E 5 (browse and filter, guest checkout to a pending order, unknown payment reference, register and admin lockout, admin navigation). All passing.
* Deployment target confirmed: Windows server, PM2, manual install, backups to GitHub. The API now binds to `127.0.0.1` (`HOST`) and stops cleanly on PM2's Windows shutdown message. Added `ecosystem.config.cjs`, `.gitattributes` (keeps migration files byte-identical across Windows checkouts), and `ops/windows/` backup, restore and password scripts (7-Zip AES-256 encrypted database dumps). `DEPLOYMENT.md` rewritten for Windows: PostgreSQL, PM2 via pm2-installer, Nginx via WinSW, firewall, win-acme and backups.

**2026-12-07**
* Added five small Lottie animations (empty bag, empty wishlist, page not found, payment confirmed, waiting for the bank), recoloured to the brand palette. The player loads only on those pages, and reduced-motion users see a still frame. Sources and licences are in `docs/CREDITS.md`.
* The user plans to move hosting from Windows to an Ubuntu server; the deployment guide still describes Windows until the Ubuntu version is confirmed.

## Incomplete or external integrations

| Item | State | What's needed |
|---|---|---|
| Paystack live payments | Code complete. Tested with a fake gateway in tests; no real transaction run here | Paystack test keys first, then live keys. Save the webhook URL in the Paystack dashboard |
| Email delivery | Code complete. Without SMTP, emails are logged and stored as SKIPPED | SMTP host, port, user, password and from-address |
| Image storage | Local disk driver in use. The storage interface is ready for an S3-compatible driver | Only if you later want object storage: bucket, endpoint and keys, plus a small driver class |
| Referral programme | Codes, referral links, referral records and "qualified on first paid order" tracking are built. **Rewards are not paid out yet** | Decide the reward (credit, coupon or cash) and its rules |
| Contact details and social links | Read from `frontend/.env`; hidden when empty | Support email, WhatsApp number, Instagram, TikTok and X URLs |
| Product photography | Seed uses generated illustrations | Real photos uploaded through Admin → Products |
| Campuses and delivery fees | 8 sample universities with sample fees | Your real campuses, hostels, fees and delivery times (Admin → Delivery) |
| Refund money movement | Admin records refunds and restocks; the money goes back through the Paystack dashboard | Optional later: refunds through the Paystack Refund API |
| Production deployment | Windows + PM2 guide, PM2 config and backup/restore scripts written | Exact Windows Server version, domain, public IP and network (router, NAT, ISP); PowerShell scripts not yet run on Windows |

## Credentials and settings the owner must provide

| Setting | Where it goes |
|---|---|
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | `backend/.env` (server only) |
| Paystack webhook URL `https://<DOMAIN>/api/v1/payments/paystack/webhook` | Paystack dashboard |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | `backend/.env` |
| Database password | `backend/.env` → `DATABASE_URL` |
| First admin password | `SEED_ADMIN_PASSWORD` when seeding; change it after the first sign-in |
| Backup encryption password | `ops/windows/save-backup-password.ps1` on the server, **and** your password manager |
| Backup repository deploy key | GitHub → backup repo → Deploy keys (write access, that repo only) |
| `pg_dump` database password | `%APPDATA%\postgresql\pgpass.conf` of the backup user |
| Domain and public IP | DNS, Nginx, `APP_URL`, `CORS_ORIGINS`, `UPLOAD_PUBLIC_URL` |
| Support email, WhatsApp, social URLs | `frontend/.env` (public values only) |

None of these are in the repository. `.env` files are git-ignored. The frontend holds no secrets.

## Known limitations / next steps

* Search uses PostgreSQL trigram matching. That is fine for hundreds of products; revisit at thousands.
* The main storefront bundle is about 140 KB gzipped. Route-level splitting for the storefront would trim it further.
* Off-site backups: `ops/windows/backup.ps1` pushes an encrypted database dump and the uploads to a private GitHub repository daily (Task Scheduler). The scripts could not be run here (no PowerShell in the build environment); do the manual first run in `DEPLOYMENT.md` step 10 and one test restore.
* A security pass is worth repeating once the real Paystack and SMTP accounts are connected.
