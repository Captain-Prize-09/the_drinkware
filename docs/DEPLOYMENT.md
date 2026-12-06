# Deploying The Drinkware on your own Linux server

> **Status: template.** Your server's operating system, domain, public IP, network setup (port forwarding,
> NAT, dynamic IP), process manager choice and backup destination have not been confirmed yet.
> Everything in `<ANGLE_BRACKETS>` is a placeholder. Commands are shown for Debian/Ubuntu-family systems
> because they are the most common; equivalents for other distributions are noted where they differ.
> Nothing here requires Supabase, Firebase, a VPS or a managed database. XAMPP is not used.

## Production layout

```
Internet ──HTTPS:443──▶ Nginx ─┬─ /               → frontend/dist (static files, SPA fallback)
                               ├─ /uploads/       → <APP_DIR>/backend/uploads (static, long cache)
                               └─ /api/           → http://127.0.0.1:4000 (Node API, PM2 or systemd)
                                                         │
                                                         └─▶ PostgreSQL on 127.0.0.1:5432 (not exposed)
```

Only ports 80 and 443 (and SSH) are open to the internet. The browser talks to one origin, so session
cookies stay first-party and the database is never reachable from outside.

## 1. Prepare the server

```bash
sudo apt update && sudo apt upgrade -y
sudo adduser --system --group --home <APP_DIR> drinkware     # dedicated, non-login app user
```

Make sure the server's clock is correct (`timedatectl`). Paystack signatures and session expiry depend on it.

## 2. Install Node.js (20.19 or newer; 22 LTS recommended)

Use your distribution's NodeSource package or `nvm`. Check with `node -v`.

## 3. Install PostgreSQL (15 or newer)

```bash
sudo apt install -y postgresql
sudo systemctl enable --now postgresql
```

Keep `listen_addresses = 'localhost'` in `postgresql.conf` (the default). Do not open 5432 in the firewall.

## 4. Create the database and user

```bash
sudo -u postgres psql <<'SQL'
CREATE USER drinkware WITH PASSWORD '<STRONG_DB_PASSWORD>';
CREATE DATABASE drinkware OWNER drinkware;
\c drinkware
CREATE EXTENSION IF NOT EXISTS pg_trgm;
SQL
```

`pg_trgm` powers product search. Creating it needs superuser rights once, which is why it is done here.

## 5. Get the code onto the server

```bash
sudo -u drinkware git clone <REPOSITORY_URL> <APP_DIR>/app
cd <APP_DIR>/app
sudo -u drinkware npm ci
```

## 6. Configure the environment

```bash
sudo -u drinkware cp backend/.env.example backend/.env
sudo chmod 600 backend/.env
```

Set at least:

| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` |
| `APP_URL` | `https://<DOMAIN>` |
| `CORS_ORIGINS` | `https://<DOMAIN>` |
| `TRUST_PROXY` | `1` (behind Nginx) |
| `COOKIE_SECURE` | `true` |
| `DATABASE_URL` | `postgresql://drinkware:<STRONG_DB_PASSWORD>@127.0.0.1:5432/drinkware?schema=public` |
| `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` | Live keys from the Paystack dashboard (test keys on a staging site) |
| `SMTP_*`, `EMAIL_FROM` | Your email provider's SMTP details |
| `UPLOAD_DIR` | `<APP_DIR>/app/backend/uploads` |
| `UPLOAD_PUBLIC_URL` | `https://<DOMAIN>/uploads` |

The frontend has no secrets. Optional public settings (support email, WhatsApp, social links) go in
`frontend/.env`; see `frontend/.env.example`.

## 7. Migrate, seed and build

```bash
cd <APP_DIR>/app
sudo -u drinkware npm run db:deploy -w backend          # applies migrations; never drops data
sudo -u drinkware SEED_ADMIN_PASSWORD='<FIRST_ADMIN_PASSWORD>' npm run db:seed   # first install only
sudo -u drinkware npm run build                          # backend → backend/dist, frontend → frontend/dist
```

The seed refuses to run if products already exist. It creates sample catalogue data, sample campuses and
delivery fees, and three staff accounts (`admin@`, `inventory@`, `orders@thedrinkware.local`).
**Sign in, change the admin email and password, and replace the sample data before launch.**

## 8. Run the API as a service

Pick **one** of these.

**systemd** (no extra software). Save as `/etc/systemd/system/drinkware-api.service`:

```ini
[Unit]
Description=The Drinkware API
After=network.target postgresql.service

[Service]
Type=simple
User=drinkware
WorkingDirectory=<APP_DIR>/app/backend
EnvironmentFile=<APP_DIR>/app/backend/.env
ExecStart=/usr/bin/node dist/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now drinkware-api
journalctl -u drinkware-api -f
```

**PM2**:

```bash
sudo npm install -g pm2
sudo -u drinkware pm2 start <APP_DIR>/app/backend/dist/server.js --name drinkware-api --cwd <APP_DIR>/app/backend
sudo -u drinkware pm2 save
sudo pm2 startup systemd -u drinkware --hp <APP_DIR>
```

Run **one** API process. The unpaid-order expiry sweep runs inside it every five minutes. If you later run
several processes, keep the sweep in one of them or use the `jobs:expire-orders` script from cron.

## 9. Configure Nginx

```bash
sudo apt install -y nginx
```

`/etc/nginx/sites-available/drinkware`:

```nginx
server {
    listen 80;
    server_name <DOMAIN> www.<DOMAIN>;

    root <APP_DIR>/app/frontend/dist;
    index index.html;
    client_max_body_size 30m;           # 8 product photos × up to 5 MB, plus overhead

    # Security headers for the static app (the API sets its own via helmet)
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header X-Frame-Options DENY always;

    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    location /uploads/ {
        alias <APP_DIR>/app/backend/uploads/;
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header X-Content-Type-Options nosniff always;
        location ~ \.(php|html?|js|svg)$ { default_type text/plain; }   # never execute or render uploads as pages
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files $uri /index.html;      # SPA routes
        add_header Cache-Control "no-cache";
    }
}
```

Seed illustrations are SVG files in `uploads/seed/`. If you keep them, remove `svg` from the
`location ~` line above. Customer and admin uploads are always re-encoded to WebP.

```bash
sudo ln -s /etc/nginx/sites-available/drinkware /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 10. Domain, network and SSL

1. Point an `A` record for `<DOMAIN>` (and `www`) at `<PUBLIC_IP>`.
2. If the server sits behind a home or office router, forward TCP 80 and 443 to the server's LAN address.
   If your ISP gives you a dynamic IP, you'll need dynamic DNS. If it blocks inbound 80/443 (common on
   some Nigerian ISPs and mobile networks), check this with your ISP before launch.
3. Issue a certificate:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d <DOMAIN> -d www.<DOMAIN> --redirect
sudo systemctl status certbot.timer        # automatic renewal
```

## 11. Firewall and Paystack

```bash
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

In the Paystack dashboard (Settings → API Keys & Webhooks):

* **Callback URL**: `https://<DOMAIN>/checkout/complete`. The app also sends this with every transaction.
* **Webhook URL**: `https://<DOMAIN>/api/v1/payments/paystack/webhook`

Orders are marked paid only after the server confirms with Paystack. Test the full flow with test keys and
a Paystack test card before switching to live keys.

## 12. Backups, restore and updates

**Database backup** (daily, with 14 days kept), e.g. `/etc/cron.d/drinkware-backup`:

```cron
30 2 * * * drinkware pg_dump -Fc -d "postgresql://drinkware:<STRONG_DB_PASSWORD>@127.0.0.1/drinkware" -f <BACKUP_DIR>/db-$(date +\%F).dump && find <BACKUP_DIR> -name 'db-*.dump' -mtime +14 -delete
45 2 * * * drinkware tar -czf <BACKUP_DIR>/uploads-$(date +\%F).tgz -C <APP_DIR>/app/backend uploads && find <BACKUP_DIR> -name 'uploads-*.tgz' -mtime +14 -delete
```

Copy `<BACKUP_DIR>` off the machine (another disk, another location, or cloud storage). A backup on the
same disk does not survive a disk failure. Test a restore every few months.

**Restore:**

```bash
sudo systemctl stop drinkware-api
pg_restore --clean --if-exists -d "postgresql://drinkware:<STRONG_DB_PASSWORD>@127.0.0.1/drinkware" <BACKUP_DIR>/db-<DATE>.dump
tar -xzf <BACKUP_DIR>/uploads-<DATE>.tgz -C <APP_DIR>/app/backend
sudo systemctl start drinkware-api
```

**Updating to a new version:**

```bash
cd <APP_DIR>/app
sudo -u drinkware git pull
sudo -u drinkware npm ci
sudo -u drinkware npm run db:deploy -w backend
sudo -u drinkware npm run build
sudo systemctl restart drinkware-api        # or: sudo -u drinkware pm2 restart drinkware-api
```

Back up the database before every update that includes a migration.

## Go-live checklist

- [ ] `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, HTTPS working with redirect
- [ ] Live Paystack keys set; webhook URL saved in Paystack; a real low-value payment tested and refunded
- [ ] SMTP working: register a test account and receive the verification email
- [ ] Seed staff passwords changed; unused staff accounts disabled
- [ ] Sample universities, delivery zones and fees replaced with your real ones
- [ ] Sample products and illustrations replaced with real photos, prices and stock counts
- [ ] Support email / WhatsApp set in `frontend/.env`, then frontend rebuilt
- [ ] Backups running and copied off the server; one restore tested
- [ ] `GET https://<DOMAIN>/api/health` returns `{"status":"ok","db":"ok"}`
