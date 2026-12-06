# Deploying The Drinkware on your Windows server

**Confirmed setup:** Windows server · PM2 · manual install · backups to a private GitHub repository.
**Still open:** exact Windows Server version, domain name and public IP (to be configured later).
Placeholders look like `<THIS>`.

Requirements: 64-bit **Windows Server 2016 or newer** (2019 or 2022 recommended), Node.js 22 LTS needs at least
Windows Server 2016. Run every command below in **PowerShell as Administrator** unless it says otherwise.
Nothing here needs Supabase, Firebase, a VPS, a managed database or XAMPP.

## How it fits together

```
Internet ──80/443──▶ Nginx for Windows ─┬─ /          → C:\drinkware\app\frontend\dist   (website files)
   (Windows service)                     ├─ /uploads/  → C:\drinkware\app\backend\uploads (photos)
                                         └─ /api/      → http://127.0.0.1:4000           (Node API under PM2)
                                                               │
                                                               └─▶ PostgreSQL on 127.0.0.1:5432 (not exposed)
```

Only ports 80 and 443 (and Remote Desktop, restricted to you) are open to the internet. The API and
the database listen on `127.0.0.1` only.

Folder layout used in this guide (change it if you like, but keep it consistent):

| Folder | Contents |
|---|---|
| `C:\drinkware\app` | The project files |
| `C:\drinkware\app\backend\uploads` | Uploaded photos |
| `C:\nginx` | Nginx |
| `C:\drinkware-backups` | Local clone of the private backup repository |
| `C:\ProgramData\drinkware` | Backup key and logs |

---

## 1. Prepare Windows

1. Install all Windows updates and restart.
2. Check the clock is right and syncing: `w32tm /query /status`. Paystack signatures and login sessions depend on it.
3. Install these, accepting the defaults:
   * **Node.js 22 LTS** (Windows x64 `.msi`) from nodejs.org. Untick "Tools for native modules"; nothing here needs it.
   * **Git for Windows** from git-scm.com (needed for backups)
   * **7-Zip** from 7-zip.org (encrypts the database backups)
4. Open a new PowerShell and check: `node -v` (v22.x), `npm -v`, `git --version`.

## 2. Install PostgreSQL

1. Download the PostgreSQL **17** Windows installer (EDB) from postgresql.org/download/windows and run it.
   * Components: PostgreSQL Server and Command Line Tools (pgAdmin optional; Stack Builder not needed).
   * Choose a strong password for the `postgres` superuser and store it in your password manager.
   * Port: 5432. Locale: default.
2. Make it listen on this machine only. Open `C:\Program Files\PostgreSQL\17\data\postgresql.conf`, set
   `listen_addresses = 'localhost'`, then restart the service:
   ```powershell
   Restart-Service postgresql-x64-17
   ```
3. Create the database and app user. Choose a **different** strong password for `drinkware`:
   ```powershell
   & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U postgres -h 127.0.0.1 -c "CREATE USER drinkware WITH PASSWORD '<DB_PASSWORD>';"
   & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U postgres -h 127.0.0.1 -c "CREATE DATABASE drinkware OWNER drinkware;"
   & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -U postgres -h 127.0.0.1 -d drinkware -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
   ```
   `pg_trgm` (product search) ships with the Windows installer; creating it needs the superuser once.

## 3. Copy the project onto the server

Copy the project **source** to `C:\drinkware\app`, either with `git clone <REPOSITORY_URL> C:\drinkware\app`
or by downloading the ZIP from GitHub and extracting it there.

Do **not** copy `node_modules`, `dist` or any `.env` file from another computer. Some packages (the image
processor and the database client) contain Windows-specific programs that must be installed on the server itself.

```powershell
cd C:\drinkware\app
npm ci
```

`npm ci` also generates the database client for Windows. Don't set `NODE_ENV=production` as a Windows system
variable: `npm ci` would then skip the build tools. The app reads `NODE_ENV` from its own settings file.

## 4. Configure the settings file

```powershell
Copy-Item backend\.env.example backend\.env
notepad backend\.env
```

| Setting | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` / `PORT` | `127.0.0.1` / `4000` |
| `APP_URL`, `CORS_ORIGINS` | `https://<DOMAIN>` (until the domain exists: `http://<SERVER_LAN_IP>`) |
| `TRUST_PROXY` | `1` |
| `COOKIE_SECURE` | `true` once HTTPS works (`false` while testing over plain http) |
| `DATABASE_URL` | `postgresql://drinkware:<DB_PASSWORD>@127.0.0.1:5432/drinkware?schema=public` |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | Test keys first, then live keys |
| `SMTP_*`, `EMAIL_FROM` | Your email provider's details |
| `UPLOAD_DIR` | `C:/drinkware/app/backend/uploads` (forward slashes are fine) |
| `UPLOAD_PUBLIC_URL` | `https://<DOMAIN>/uploads` (or `http://<SERVER_LAN_IP>/uploads` while testing) |

If a password contains `#` or spaces, wrap the whole value in double quotes.

Lock the file down so only administrators and the PM2 service account can read it. With pm2-installer
(step 6) that account is `LOCAL SERVICE`:

```powershell
icacls backend\.env /inheritance:r /grant:r "Administrators:F" "SYSTEM:F" "NT AUTHORITY\LOCAL SERVICE:R"
```

Optional public settings (support email, WhatsApp, social links) go in `frontend\.env`; see `frontend\.env.example`.
They contain nothing secret.

## 5. Create the tables, add starter data, build

```powershell
cd C:\drinkware\app
npm run db:deploy -w backend
$env:SEED_ADMIN_PASSWORD = '<FIRST_ADMIN_PASSWORD>'; npm run db:seed; Remove-Item Env:SEED_ADMIN_PASSWORD
npm run build
```

* `db:deploy` applies migrations and never deletes data. Never run `db:reset` on the server.
* The seed runs only on an empty catalogue. It adds sample products, eight sample universities with sample
  delivery fees, discount codes, and three staff logins (`admin@`, `inventory@` and `orders@thedrinkware.local`).
  Change these and replace the samples before launch.
* `npm run build` produces `backend\dist` (the API) and `frontend\dist` (the website).

Quick check before going further:

```powershell
cd backend; node dist/server.js
# in a second window:  curl.exe http://127.0.0.1:4000/api/health   → {"status":"ok","db":"ok",...}
# then Ctrl+C in the first window
```

## 6. Run the API with PM2 (as a Windows service)

`pm2 startup` does not work on Windows. Use **pm2-installer** (github.com/jessety/pm2-installer). It installs
PM2 as a Windows service that starts at boot, before anyone logs in.

1. Download pm2-installer from GitHub (Code → Download ZIP) and extract it, e.g. to `C:\pm2-installer`.
2. In an Administrator PowerShell, follow its README. At the time of writing that is:
   ```powershell
   cd C:\pm2-installer
   npm run configure
   npm run configure-policy
   npm run setup
   ```
   Close and reopen PowerShell afterwards so the `PM2_HOME` variable it sets is picked up.
3. Give the service account access. It runs as `LOCAL SERVICE`, which must read the app and write uploads:
   ```powershell
   icacls C:\drinkware\app /grant "NT AUTHORITY\LOCAL SERVICE:(OI)(CI)RX" /T /Q
   icacls C:\drinkware\app\backend\uploads /grant "NT AUTHORITY\LOCAL SERVICE:(OI)(CI)M" /T /Q
   ```
4. Start the app from the project's PM2 file and save the process list:
   ```powershell
   cd C:\drinkware\app
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 status          # drinkware-api should be "online"
   pm2 logs drinkware-api --lines 50
   ```

Run only **one** API process (the PM2 file already does). The job that cancels unpaid orders after 60
minutes runs inside it. Restart the server once and confirm `pm2 status` shows the app online again.

## 7. Install Nginx

1. Download the current **stable** Windows build from nginx.org/en/download.html and extract it to `C:\nginx`.
2. Replace `C:\nginx\conf\nginx.conf` with the configuration below. Nginx on Windows needs forward slashes in paths.

```nginx
worker_processes  1;
events { worker_connections 1024; }

http {
    include       mime.types;
    default_type  application/octet-stream;
    sendfile      on;
    keepalive_timeout 65;
    server_tokens off;
    client_max_body_size 30m;           # up to 8 product photos x 5 MB

    server {
        listen 80;
        server_name _;                  # later: <DOMAIN> www.<DOMAIN>

        root  C:/drinkware/app/frontend/dist;
        index index.html;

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
            alias C:/drinkware/app/backend/uploads/;
            expires 30d;
            add_header Cache-Control "public, immutable";
            add_header X-Content-Type-Options nosniff always;
            location ~* \.(html?|js|php)$ { default_type text/plain; }
        }

        location /assets/ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }

        location / {
            try_files $uri /index.html;
            add_header Cache-Control "no-cache";
        }
    }
}
```

3. Test the configuration: `cd C:\nginx; .\nginx.exe -t`
4. Run Nginx as a Windows service. Nginx has no built-in service mode; use **WinSW** (github.com/winsw/winsw):
   download `WinSW-x64.exe` into `C:\nginx`, rename it `nginx-service.exe`, and create `C:\nginx\nginx-service.xml`:
   ```xml
   <service>
     <id>nginx</id>
     <name>Nginx (The Drinkware)</name>
     <description>Web server for The Drinkware</description>
     <executable>C:\nginx\nginx.exe</executable>
     <workingdirectory>C:\nginx</workingdirectory>
     <stopexecutable>C:\nginx\nginx.exe</stopexecutable>
     <stoparguments>-s quit</stoparguments>
     <startmode>Automatic</startmode>
     <log mode="roll"></log>
   </service>
   ```
   ```powershell
   cd C:\nginx
   .\nginx-service.exe install
   Start-Service nginx
   ```
   After editing `nginx.conf` later: `.\nginx.exe -t` then `Restart-Service nginx`.

> nginx.org describes the Windows build as less capable than the Linux one (about 1,000 simultaneous connections
> per worker). That is plenty for this store's traffic. If you ever outgrow it, IIS with the URL Rewrite and ARR
> modules can do the same job; the app needs no changes.

Open `http://<SERVER_LAN_IP>/` from another computer on your network. The store should load, and
`http://<SERVER_LAN_IP>/admin` should show the admin login.

## 8. Windows Firewall

```powershell
New-NetFirewallRule -DisplayName "Drinkware HTTP"  -Direction Inbound -Protocol TCP -LocalPort 80  -Action Allow
New-NetFirewallRule -DisplayName "Drinkware HTTPS" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow
```

Do **not** add rules for 4000 (API) or 5432 (PostgreSQL). If Windows ever asks whether Node.js or PostgreSQL may
accept connections on public networks, answer **No**. Restrict Remote Desktop to your own IP addresses, or use a VPN.

## 9. Domain, public IP and HTTPS (later)

When the domain and IP are ready:

1. Point an `A` record for `<DOMAIN>` (and `www`) to `<PUBLIC_IP>`.
2. If the server is behind a router, forward TCP 80 and 443 to the server's LAN IP. Some Nigerian ISPs give
   dynamic IPs or block inbound 80/443. Confirm a static IP and open ports with your ISP, or use dynamic DNS.
3. In `nginx.conf` set `server_name <DOMAIN> www.<DOMAIN>;`.
4. Get a free Let's Encrypt certificate with **win-acme** (win-acme.com). Choose the manual/full options:
   HTTP validation from `C:/drinkware/app/frontend/dist` (webroot), and store the certificate as **PEM files**
   in `C:\nginx\ssl`. win-acme creates a scheduled task that renews it automatically. Add a renewal script that
   runs `Restart-Service nginx`.
5. Add an HTTPS server block and redirect HTTP to HTTPS:
   ```nginx
   server {
       listen 80;
       server_name <DOMAIN> www.<DOMAIN>;
       location /.well-known/acme-challenge/ { root C:/drinkware/app/frontend/dist; }
       location / { return 301 https://<DOMAIN>$request_uri; }
   }
   server {
       listen 443 ssl;
       http2 on;
       server_name <DOMAIN> www.<DOMAIN>;
       ssl_certificate     C:/nginx/ssl/<DOMAIN>-chain.pem;
       ssl_certificate_key C:/nginx/ssl/<DOMAIN>-key.pem;
       ssl_protocols TLSv1.2 TLSv1.3;
       add_header Strict-Transport-Security "max-age=31536000" always;
       # ...then the same root / locations as the port-80 server above
   }
   ```
6. In `backend\.env` set `APP_URL`, `CORS_ORIGINS` and `UPLOAD_PUBLIC_URL` to the `https://<DOMAIN>` values,
   and `COOKIE_SECURE=true`. Then run `pm2 restart drinkware-api`.
7. In the Paystack dashboard (Settings → API Keys & Webhooks), set:
   * Callback URL: `https://<DOMAIN>/checkout/complete`
   * Webhook URL: `https://<DOMAIN>/api/v1/payments/paystack/webhook`

   Paystack needs the public HTTPS address to send webhooks. Until then, payments still confirm when the
   customer returns to the site, because the server checks with Paystack directly.

## 10. Backups to GitHub

### What gets backed up, and the rules

* **Database:** a daily `pg_dump`, **encrypted with 7-Zip AES-256** before it leaves the server. It holds
  customers' names, phone numbers, addresses, emails and password hashes. Never push it unencrypted, even to a
  private repository. This also keeps you on the right side of Nigeria's data-protection law.
* **Uploads:** product, banner and review photos, copied as normal files. They are already public on the website.
* The repository must be **private** and used **only for backups**.
* Pushing uses a **deploy key**, which can write to that one repository and nothing else.
* GitHub rejects files over 100 MB, and repositories work best under about 1 GB. Git keeps every old backup
  in its history, so the repository grows a little every day. The script warns you near 1 GB; then create a
  new backup repository and archive the old one.

### One-time setup

1. On GitHub, create a new **private** repository, e.g. `drinkware-backups`.
2. Create an SSH key on the server, as the Windows user that will run the backups:
   ```powershell
   ssh-keygen -t ed25519 -f $env:USERPROFILE\.ssh\drinkware_backup -N '""' -C "drinkware-backup"
   Get-Content $env:USERPROFILE\.ssh\drinkware_backup.pub
   ```
   In the backup repository: Settings → Deploy keys → Add deploy key. Paste the key and tick **Allow write access**.
3. Make git use that key for this repository and clone it:
   ```powershell
   git clone -c core.sshCommand="ssh -i $env:USERPROFILE/.ssh/drinkware_backup -o IdentitiesOnly=yes" git@github.com:<GITHUB_USER>/drinkware-backups.git C:\drinkware-backups
   cd C:\drinkware-backups
   git config user.name "Drinkware backup"; git config user.email "backup@<DOMAIN_OR_LOCAL>"
   ```
4. Store the database password for `pg_dump` in `%APPDATA%\postgresql\pgpass.conf` (create the folder if needed):
   ```
   127.0.0.1:5432:drinkware:drinkware:<DB_PASSWORD>
   ```
5. Configure the backup script:
   ```powershell
   cd C:\drinkware\app\ops\windows
   Copy-Item backup.config.example.psd1 backup.config.psd1
   notepad backup.config.psd1          # check the paths, especially the PostgreSQL version in PgBin
   .\save-backup-password.ps1          # choose the encryption password
   ```
   **Also save that password in your password manager.** It is the only way to open the backups on a new server.
6. Run it once by hand and check GitHub shows a `db\` folder with a `.7z` file and an `uploads\` folder:
   ```powershell
   powershell -ExecutionPolicy Bypass -File C:\drinkware\app\ops\windows\backup.ps1
   ```
7. Schedule it daily at 02:30, as the **same user** that ran `save-backup-password.ps1`:
   ```powershell
   $action  = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -ExecutionPolicy Bypass -File C:\drinkware\app\ops\windows\backup.ps1'
   $trigger = New-ScheduledTaskTrigger -Daily -At 2:30am
   Register-ScheduledTask -TaskName 'Drinkware backup' -Action $action -Trigger $trigger -User "$env:USERDOMAIN\$env:USERNAME" -Password (Read-Host 'Your Windows password') -RunLevel Highest
   ```
   Results are logged to `C:\ProgramData\drinkware\backup.log`. Check it weekly.

### Restoring

On this server, or a new one set up through step 5:

```powershell
cd C:\drinkware\app\ops\windows
.\restore.ps1 -Archive C:\drinkware-backups\db\drinkware-<DATE>.7z -RestoreUploads
```

It asks for the backup password, stops the API, replaces the database, copies the photos back and starts
the API again. Practise a restore every few months. On a spare database you can point `PgDatabase` in the
config file at a test database.

## 11. Installing an update

1. Back up first: `powershell -File C:\drinkware\app\ops\windows\backup.ps1`
2. Copy the new project files over `C:\drinkware\app`. Keep `backend\.env`, `frontend\.env`,
   `backend\uploads` and `ops\windows\backup.config.psd1`. With git, `git pull` handles this.
3. Then:
   ```powershell
   cd C:\drinkware\app
   npm ci
   npm run db:deploy -w backend
   npm run build
   pm2 restart drinkware-api
   ```
4. Check `pm2 status`, `pm2 logs drinkware-api --lines 30` and `http://127.0.0.1:4000/api/health`.

## 12. Go-live checklist

- [ ] Health check returns `{"status":"ok","db":"ok"}` through Nginx: `http://<SERVER>/api/health`
- [ ] Server restarted once: PostgreSQL, PM2 (`drinkware-api`) and Nginx all came back by themselves
- [ ] Seed staff passwords and emails changed; unused staff accounts disabled
- [ ] Real universities, delivery zones and fees entered; samples removed
- [ ] Real product photos, prices and stock counts entered
- [ ] SMTP works: a test registration receives its verification email
- [ ] Domain, HTTPS, `COOKIE_SECURE=true` and Paystack callback/webhook URLs set (step 9)
- [ ] Paystack test-key purchase completed end to end, then live keys and one small real payment, refunded
- [ ] Daily backup ran, appears on GitHub, and one restore has been tested
- [ ] Support email and WhatsApp set in `frontend\.env`, then `npm run build` again
