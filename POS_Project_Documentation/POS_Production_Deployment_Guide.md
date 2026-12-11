# POS Production Deployment Guide

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

> The source code does not define a production deployment: there is no production profile, Dockerfile, CI pipeline or server configuration. Everything below marked **Proposed** is a recommended design; **Observed** items were seen during the first test deployment on an Ubuntu VM. Steps that delete data, commit code or restore databases are described in prose or as review-only SQL, never as scripts.

## 1. Scope, status and decisions required before go-live

1. **Reference data:** roles (incl. `SUPER_ADMIN`), permissions and business types live in `db/seed-dev` and load only under the `local` profile; the application stops at start-up without the `SUPER_ADMIN` role. Decide Mode A (owners move four scripts into `db/migration`) or Mode B (DBA runs them, Flyway disabled) before the first production database exists. See [Database documentation](POS_Database_Documentation.md) section 6.1.
2. **Credentials in git:** credential-looking values are committed in `application.yml` lines 24-25 and 76 (values not repeated). Rotate whatever used them, remove the lines, record the incident.
3. **Checkout defect:** the payment dialog fails against the real API (payments list is a Page; the UI expects an array). Fix and re-test before go-live.
4. **Production API URL:** `environment.ts` must be the relative `/api/v1`; the change was uncommitted at documentation time.
5. **Tests:** four Docker (Testcontainers) tests have never been shown to pass; run the whole suite in CI with Docker first.
6. **Dashboard permissions:** run the DBA review script (`docs/dashboard-rbac-seed-review.md`) or the dashboard shows nothing.
7. **Database rights:** the application user needs DELETE as well as schema rights.
8. **Sizing:** a 1 GB host with MySQL on it did not work. Use at least 2 vCPU / 4 GB for app + MySQL.
9. **Multi-organization use:** organization isolation is incomplete for most master data; do not host unrelated organizations on one deployment yet.

## 2. Target architecture (Proposed)

```mermaid
flowchart LR
    U[Users' browsers] -->|HTTPS 443| N[nginx on the server]
    N -->|/ static files /var/www/storebilling| UI[Angular bundle]
    N -->|/api/ proxy_pass| A[Spring Boot jar 127.0.0.1:8080 under systemd]
    A -->|JDBC| D[(MySQL 8.4 on 127.0.0.1:3306 or a private host)]
```

| Port | Use | Exposure |
|---|---|---|
| 443 / 80 | nginx (80 only redirects) | Public |
| 8080 | Backend | 127.0.0.1 only |
| 3306 | MySQL | Local / private only |
| 22 | SSH | Administrator addresses only |

## 3. Server requirements

| Item | Production requirement | Evidence / notes |
|---|---|---|
| OS | Ubuntu 24.04 LTS (Proposed; the only server verified). Production OS is not defined in source. | ONBOARDING section 8; first test deployment |
| RAM | Minimum 2 GB, recommended 4 GB when MySQL runs on the same host (Proposed). | Observed: with MySQL on a 952 MiB VM and no swap the service never became healthy (connection timeouts) - Re-size after load testing. Do not run the app and MySQL on a 1 GB server. |
| CPU | 2 vCPU or more (Proposed). A fractional-CPU VM made start-up take several minutes. | Observed on the test server |
| Disk space | 20 GB or more (Proposed). Release jar is about 66 MB; log file rolls at 10 MB (Spring Boot default); MySQL data grows with sales. | target/storebilling-service.jar size; application.yml logging.file.name |
| JDK | Amazon Corretto 25 (apt package java-25-amazon-corretto-jdk). | storebilling-service/pom.xml lines 23-24 - The build fails on older JDKs (UnsupportedClassVersionError / invalid release). |
| Maven | Not needed on the server if the jar is built elsewhere. | .mvn/wrapper/maven-wrapper.properties - If ./mvnw fails to unpack its distribution (permission error), use a system Maven 3.9.x. |
| Node.js | Not needed on the server (the UI is static files). | ng version |
| npm | Not needed. | npm -v - Use npm ci in CI for reproducible installs (package-lock.json is present). |
| Angular CLI | Not needed. | frontend/package.json - A global install is optional. |
| MySQL | MySQL 8.4 LTS. 8.0 is untested and past Oracle's end-of-life (April 2026). | docker-compose.yml line 3; README - Create the schema as utf8mb4. |
| Docker | Not required. | docker-compose.yml; src/test - Without Docker those 4 tests fail with 'Could not find a valid Docker environment'. |
| Application server | Embedded Tomcat inside the Spring Boot jar (no external application server); reverse proxy nginx 1.24+ in front (Proposed). | pom.xml spring-boot-starter-web |
| Web server for the UI | nginx serving static files and proxying /api/ (Proposed). | angular.json; deployment/08 - Path routing needs a try_files fallback to index.html. |
| Ports | Public 80/443 only. 8080 on 127.0.0.1. 3306 local/private only. 22 SSH restricted to admin addresses. | application.yml server.port; docker-compose.yml - Never publish 3306 or 8080 to the internet. |
| Firewall | Two layers: cloud security rules and the host firewall. OCI Ubuntu images ship restrictive iptables rules. | First test deployment - Both layers must allow 80/443. |
| Outbound access | OS package repositories, certificate authority (certificate issuance/renewal), Google Fonts (user browsers). | frontend/src/index.html lines 9-10 - Consider self-hosting fonts. |
| Browser | Current Chrome, Edge or Firefox (exact support matrix: TO BE CONFIRMED). | package.json karma-chrome-launcher |
| TLS certificate | Certificate for <your.domain> (for example Let's Encrypt), TLS 1.2 or higher. | deployment/08 - Needs a DNS name; HTTP-only is for throwaway tests. |
| Time and time zone | NTP enabled; server time zone UTC recommended. | application.yml hibernate.jdbc.time_zone=UTC - Set each store's timezone (default UTC) so 'today' follows the shop clock. |
| Runtime dependencies | None beyond the database; no payment, SMS or e-mail provider is integrated. | NoOpNotificationServiceImpl |

## 4. Server preparation

#### Step 1 - Choose the server  _(Proposed / Observed)_

Ubuntu 24.04 LTS, 2 vCPU or more, 4 GB RAM recommended when MySQL runs on the same host. A 1 GB host did not work.

**Command**

```text
ssh <admin-user>@<server-ip>
```

**Expected result:** SSH login works with your key.

**Verification:** `uname -a` shows the expected OS.

#### Step 2 - Update the OS  _(Proposed)_

Apply pending updates; reboot if the OS asks for it.

**Command**

```text
sudo apt update
sudo apt upgrade
```

**Expected result:** Packages updated.

**Verification:** Re-login shows no 'restart required'.

#### Step 3 - Create a dedicated service user  _(Proposed)_

The application must not run as a login or sudo user.

**Command**

```text
sudo useradd --system --home-dir /opt/storebilling --shell /usr/sbin/nologin storebilling
```

**File / location:** /opt/storebilling

**Expected result:** System user exists.

**Verification:** `id storebilling`

#### Step 4 - Install Java 25 (Amazon Corretto)  _(Proposed)_

Add Amazon's apt repository and key per the Corretto 25 user guide, then install the package.

**Command**

```text
sudo apt install java-25-amazon-corretto-jdk
```

**File / location:** /usr/lib/jvm/java-25-amazon-corretto

**Expected result:** Java installed.

**Verification:** `java -version` reports 25; note `which java` for the unit file.

#### Step 5 - Install nginx  _(Proposed)_

Serves the UI and proxies /api/.

**Command**

```text
sudo apt install nginx
```

**File / location:** /etc/nginx

**Expected result:** nginx running.

**Verification:** `nginx -v`; default page on port 80.

#### Step 6 - Create directories  _(Proposed)_

Jar releases, environment file, logs, UI files, backups.

**Command**

```text
sudo mkdir -p /opt/storebilling/releases /etc/storebilling /var/log/storebilling /var/www/storebilling /var/backups/storebilling
sudo chown storebilling:storebilling /var/log/storebilling
```

**File / location:** see sheet 20

**Expected result:** Folders exist; log folder owned by storebilling.

**Verification:** `ls -ld /opt/storebilling /etc/storebilling /var/log/storebilling`

#### Step 7 - Cloud security rules  _(Proposed)_

Allow inbound TCP 80 and 443; allow 22 only from the administrators' addresses; never 3306 or 8080.

**Command**

```text
(cloud console)
```

**Expected result:** Rules saved.

**Verification:** External port scan shows only 80/443 (and 22 from allowed addresses).

#### Step 8 - Host firewall  _(Observed)_

Cloud images often ship restrictive iptables rules. Inspect, then allow 80/443 above the final reject rule and persist the change.

**Command**

```text
sudo iptables -L INPUT -n --line-numbers
```

**File / location:** host firewall

**Expected result:** 80/443 reachable from outside.

**Verification:** Test from another network.

#### Step 9 - DNS  _(Proposed)_

Create an A record for <your.domain> pointing at the server's public IP.

**Command**

```text
nslookup <your.domain>
```

**File / location:** DNS provider

**Expected result:** Resolves to <server-ip>.

#### Step 10 - TLS certificate  _(Proposed)_

Obtain a certificate (for example Let's Encrypt with certbot) while only the port-80 site is active; enable renewal.

**Command**

```text
sudo certbot --nginx -d <your.domain>
sudo certbot renew --dry-run
```

**File / location:** /etc/letsencrypt/live/<your.domain>/

**Expected result:** Certificate and key files exist; dry run succeeds.

**Verification:** `curl -I https://<your.domain>`

#### Step 11 - Database host decision  _(Proposed)_

Either MySQL 8.4 on the same host (needs the larger RAM size, local backups) or a managed MySQL on a private network.

**Expected result:** Decision recorded.

## 5. Database deployment

#### Step 12 - Create the production database  _(Proposed)_

REVIEW-ONLY SQL, run by the DBA.

**Command**

```text
-- REVIEW ONLY
CREATE DATABASE storebilling CHARACTER SET utf8mb4;
```

**File / location:** MySQL

**Expected result:** Database exists.

**Verification:** `SHOW DATABASES;`

#### Step 13 - Create the restricted application user  _(Proposed)_

REVIEW-ONLY. The user needs DELETE as well as schema rights while Flyway runs from the application. Host part must match where the app connects from (localhost for a local MySQL).

**Command**

```text
-- REVIEW ONLY; password typed by the DBA
CREATE USER '<app-db-user>'@'localhost' IDENTIFIED BY '<password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON storebilling.* TO '<app-db-user>'@'localhost';
```

**File / location:** MySQL

**Expected result:** User can connect.

**Verification:** `mysql -h 127.0.0.1 -u <app-db-user> -p storebilling -e "SELECT 1"`

#### Step 14 - Execute migrations - decide the mode  _(Existing (limitation) / Proposed (modes))_

BLOCKER first: roles, permissions and business types (V6, V14, V20, V26) live in db/seed-dev and load only under the `local` profile, but SuperAdminBootstrapRunner needs the SUPER_ADMIN role. Mode A: the owners move the four reference-data scripts into db/migration, then Flyway applies everything at start-up. Mode B: a DBA runs the 19 schema scripts and the 4 reference-data scripts by hand in version order and the service runs with SPRING_FLYWAY_ENABLED=false. Staging only: run the `local` profile (also loads demo data).

**Command**

```text
(see POS_Database_Documentation.md for the ordered script list)
```

**File / location:** db/migration, db/seed-dev

**Expected result:** 34 tables and the reference rows exist.

**Verification:** `SELECT code FROM role` includes SUPER_ADMIN; table count 34.

#### Step 15 - Initial data  _(Existing)_

Reference data (roles, permissions, business types), the DASHBOARD_* permissions script, store timezone, and the first admin from BOOTSTRAP_ADMIN_* (remove those variables after first login).

**File / location:** docs/dashboard-rbac-seed-review.md

**Expected result:** Dashboard widgets appear for admin roles.

**Verification:** GET /api/v1/me lists DASHBOARD_* codes.

#### Step 16 - Configure backups  _(Proposed)_

See sheet 13.

**File / location:** /var/backups/storebilling

**Expected result:** Daily dump scheduled.

**Verification:** A dump file appears and restores into a scratch database.

#### Step 17 - Verify database connectivity  _(Proposed)_

From the application host as the application user.

**Command**

```text
mysql -h 127.0.0.1 -u <app-db-user> -p storebilling -e "SELECT COUNT(*) AS tables_found FROM information_schema.tables WHERE table_schema = 'storebilling'"
```

**Expected result:** tables_found = 34

## 6. Backend deployment

#### Step 18 - Build the production jar  _(Proposed)_

Clean checkout in CI, JDK 25, Docker available.

**Command**

```text
mvn -B package
```

**File / location:** storebilling-service/target/storebilling-service.jar

**Expected result:** BUILD SUCCESS, all tests green.

**Verification:** Jar listing has no application-local.yml or static/ files; checksum recorded.

#### Step 19 - Transfer the jar  _(Proposed)_

Copy to a staging folder on the server over SSH/SFTP, then verify the checksum.

**Command**

```text
scp storebilling-service.jar <admin-user>@<server-ip>:<staging-dir>/
sha256sum <staging-dir>/storebilling-service.jar
```

**File / location:** <staging-dir>

**Expected result:** File present.

**Verification:** Checksum equals the recorded value; stop if it differs.

#### Step 20 - Place the release  _(Proposed)_

One folder per version and a `current` link that the service uses.

**Command**

```text
sudo mkdir -p /opt/storebilling/releases/<version>
sudo cp <staging-dir>/storebilling-service.jar /opt/storebilling/releases/<version>/
sudo ln -sfn /opt/storebilling/releases/<version> /opt/storebilling/current
```

**File / location:** /opt/storebilling/current

**Expected result:** Link points at the new release.

**Verification:** `ls -l /opt/storebilling/current`

#### Step 21 - Production configuration (environment file)  _(Existing (names) / Proposed (values))_

Create the file as root with mode 600 and type secrets on the server. Variables: SPRING_PROFILES_ACTIVE (not `local`), SPRING_DATASOURCE_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET, JWT_EXPIRATION_MS, BOOTSTRAP_ADMIN_*, SERVER_ADDRESS=127.0.0.1, SERVER_FORWARD_HEADERS_STRATEGY=framework, LOGGING_FILE_NAME, LOGGING_LEVEL_COM_RETAILPOS=INFO, SPRINGDOC_SWAGGER_UI_ENABLED=false, SPRINGDOC_API_DOCS_ENABLED=false (+ SPRING_FLYWAY_ENABLED=false in manual-DB mode).

**Command**

```text
sudo nano /etc/storebilling/storebilling.env
sudo chmod 600 /etc/storebilling/storebilling.env
```

**File / location:** /etc/storebilling/storebilling.env

**Expected result:** File exists, readable only by root.

**Verification:** `sudo ls -l /etc/storebilling/` shows -rw-------

#### Step 22 - Database connectivity  _(Existing / Proposed)_

JDBC URL to the database (127.0.0.1 for a local MySQL). Use TLS for a remote database (sslMode=REQUIRED).

**File / location:** environment file

**Expected result:** Backend can log in.

**Verification:** No 'Communications link failure' or 'Access denied' in the log.

#### Step 23 - Application port  _(Proposed)_

Bind to localhost so only nginx can reach it.

**File / location:** SERVER_ADDRESS=127.0.0.1; server.port 8080

**Expected result:** Port 8080 listens on 127.0.0.1 only.

**Verification:** `ss -ltn | grep 8080`

#### Step 24 - Log directory  _(Proposed)_

Absolute log path writable by the service user.

**File / location:** LOGGING_FILE_NAME=/var/log/storebilling/StoreBillingService.log

**Expected result:** Log file created on start.

**Verification:** `ls -l /var/log/storebilling/`

#### Step 25 - Service startup and restart policy  _(Proposed)_

Install the systemd unit (text in POS_Production_Deployment_Guide.md): User=storebilling, EnvironmentFile, ExecStart java -jar, Restart=on-failure, RestartSec=10, SuccessExitStatus=143. Size -Xms/-Xmx to the host.

**Command**

```text
sudo systemctl daemon-reload
sudo systemctl enable --now storebilling
```

**File / location:** /etc/systemd/system/storebilling.service

**Expected result:** Service active and enabled at boot.

**Verification:** `systemctl status storebilling --no-pager`

#### Step 26 - Verify backend health  _(Existing / Proposed)_

Wait for start-up (minutes on small hosts).

**Command**

```text
curl -i http://127.0.0.1:8080/actuator/health
journalctl -u storebilling -n 100 --no-pager
```

**Expected result:** 200 and {"status":"UP"}; log shows 'Started' and, on first run, the bootstrap-admin message.

**Verification:** No ERROR lines.

### 6.1 Environment variables (names verified from the code; values are placeholders)

| Variable | Purpose | Example / placeholder | Required |
|---|---|---|---|
| SPRING_PROFILES_ACTIVE | Spring profile. Anything except `local`. | prod | Yes |
| SPRING_DATASOURCE_URL | JDBC URL. Add `&sslMode=REQUIRED` for a remote database. | jdbc:mysql://127.0.0.1:3306/storebilling?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC | Yes |
| DB_USERNAME | Application database user. | <app-db-user> | Yes |
| DB_PASSWORD | Its password. Typed on the server. | <typed-on-the-server> | Yes |
| JWT_SECRET | Signing secret: 32+ random bytes (64+ characters recommended). | <typed-on-the-server> | Yes |
| JWT_EXPIRATION_MS | Token lifetime in milliseconds. | 1800000 | No |
| BOOTSTRAP_ADMIN_USERNAME / _PASSWORD / _EMAIL | First SUPER_ADMIN; remove after the first login. | <first-admin>, <typed-on-the-server>, <admin-email> | First start only |
| SERVER_ADDRESS | Bind to localhost behind nginx. | 127.0.0.1 | Recommended |
| SERVER_FORWARD_HEADERS_STRATEGY | Trust the reverse proxy's X-Forwarded-* headers. | framework | Recommended |
| LOGGING_FILE_NAME | Log file path. | /var/log/storebilling/StoreBillingService.log | Recommended |
| LOGGING_LEVEL_COM_RETAILPOS | Application log level. | INFO | Recommended |
| SPRINGDOC_SWAGGER_UI_ENABLED / SPRINGDOC_API_DOCS_ENABLED | Turn the public API documentation off. | false | Recommended |
| SPRING_FLYWAY_ENABLED | `false` when a DBA ran the SQL scripts by hand. | false (manual mode only) | Conditional |
| APP_CORS_ALLOWED_ORIGINS | Only when the UI is served from another origin. | https://<ui-origin> | No |

The environment file is read by systemd **without a shell**: `KEY=value` lines, no quotes, no spaces around `=`, comments on their own lines, avoid passwords containing spaces, `#`, quotes or backslashes. Create it as root with mode 600 and type the secrets on the server; never keep a copy with real values in the repository, a ticket or a chat.

### 6.2 systemd unit (Proposed)

Install as `/etc/systemd/system/storebilling.service`. Check the real path of `java` and size `-Xms/-Xmx` to the host (leave room for MySQL).

```ini
[Unit]
Description=StoreBilling Service
After=network-online.target mysql.service
Wants=network-online.target

[Service]
User=storebilling
Group=storebilling
EnvironmentFile=/etc/storebilling/storebilling.env
WorkingDirectory=/opt/storebilling
ExecStart=/usr/bin/java -Xms512m -Xmx1g -XX:+ExitOnOutOfMemoryError -jar /opt/storebilling/current/storebilling-service.jar
SuccessExitStatus=143
Restart=on-failure
RestartSec=10
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/var/log/storebilling

[Install]
WantedBy=multi-user.target
```


## 7. Frontend deployment

#### Step 27 - Generate the production bundle  _(Existing)_

Production is the default configuration; check the relative API URL first.

**Command**

```text
cd <repo-root>/frontend
npm install
npx ng build
```

**File / location:** frontend/dist/frontend/browser

**Expected result:** Build succeeds; 74 files at documentation time.

**Verification:** Search the .js files for 'localhost:8080' - none expected.

#### Step 28 - Production API URL  _(Existing (uncommitted at documentation time))_

environment.ts apiBaseUrl must be /api/v1 (relative) so the same host serves UI and API.

**File / location:** frontend/src/environments/environment.ts

**Expected result:** Bundle calls /api/v1/...

**Verification:** Browser Network tab shows same-origin /api/v1 calls.

#### Step 29 - Upload the files  _(Proposed)_

Copy the whole contents of dist/frontend/browser (never a subset: file names are content-hashed and refer to each other).

**Command**

```text
scp -r <local-folder>/. <admin-user>@<server-ip>:<staging-dir>/ui/
```

**File / location:** <staging-dir>/ui

**Expected result:** index.html and all chunk files present.

**Verification:** File count equals the build.

#### Step 30 - Deploy the static files  _(Observed / Proposed)_

Copy into nginx's web root and make them world-readable (nginx cannot serve from a home folder that is not traversable).

**Command**

```text
sudo cp -r <staging-dir>/ui/. /var/www/storebilling/
sudo chmod -R a+rX /var/www/storebilling
```

**File / location:** /var/www/storebilling

**Expected result:** index.html directly in the folder.

**Verification:** `ls /var/www/storebilling/index.html`

#### Step 31 - Configure the web server  _(Observed)_

Install the nginx site (HTTP-only test file or HTTPS file), disable the default site by removing its link from sites-enabled, test, reload.

**Command**

```text
sudo cp nginx-storebilling-https.conf /etc/nginx/sites-available/storebilling
sudo ln -s /etc/nginx/sites-available/storebilling /etc/nginx/sites-enabled/storebilling
sudo nginx -t
sudo systemctl reload nginx
```

**File / location:** /etc/nginx/sites-available/storebilling

**Expected result:** `nginx -t` reports syntax ok.

**Verification:** `curl -I http://localhost/` shows the UI's index.html (not the 615-byte nginx welcome page).

#### Step 32 - Routing fallback  _(Existing design / Proposed config)_

location / { try_files $uri $uri/ /index.html; } so refreshing a deep link like /pos/sale works; js/css use try_files $uri =404.

**File / location:** nginx site file

**Expected result:** Deep links load after refresh.

**Verification:** Open /admin/product and press F5.

#### Step 33 - HTTPS  _(Proposed)_

Redirect port 80 to 443; TLS 1.2+; add HSTS only after HTTPS is verified.

**File / location:** nginx site file

**Expected result:** http:// redirects (301) to https://.

**Verification:** `curl -I http://<your.domain>`

#### Step 34 - Verify frontend access  _(Proposed)_

Open the site in a browser.

**Expected result:** Login page; Network tab shows /api/v1 calls on the same host.

**Verification:** No console errors.

### 7.1 nginx site with TLS (Proposed)

Use this once the certificate exists (nginx cannot start the TLS block before then). For a closed test without a certificate use `nginx-storebilling.conf` (HTTP only) from the release package; remove the default site first or `nginx -t` fails with a duplicate `default_server`.

```nginx
# nginx site for StoreBilling - HTTPS. FOR REVIEW. Use this INSTEAD of nginx-storebilling.conf once you
# have a domain name pointing at the server and a TLS certificate.
#
# Steps (a human action, with sudo):
#   1. Get the certificate first (see deployment/08-nginx-and-tls.md). While no certificate exists, nginx -t
#      fails on the ssl_certificate lines, so use the HTTP-only file until the certificate is issued.
#   2. Replace every <your.domain> below.
#   3. Install as /etc/nginx/sites-available/storebilling, link it into sites-enabled, and make sure
#      the HTTP-only file is NOT also enabled and /etc/nginx/sites-enabled/default is removed.
#   4. Run "sudo nginx -t" and only reload if it says OK.
# The UI files must be in /var/www/storebilling/ (index.html directly inside) and be world-readable.

server {
    listen 80;
    listen [::]:80;
    server_name <your.domain>;

    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$host$request_uri; }
}

server {
    # "http2" on the listen line works on every nginx version; newer releases (1.25.1+) also
    # accept a separate "http2 on;" directive and warn that this form is deprecated.
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name <your.domain>;

    ssl_certificate     /etc/letsencrypt/live/<your.domain>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<your.domain>/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /var/www/storebilling;
    index index.html;
    client_max_body_size 10m;

    gzip on;
    gzip_types text/css text/javascript application/javascript application/json image/svg+xml;

    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    # Enable HSTS only after HTTPS has been verified end to end:
    # add_header Strict-Transport-Security "max-age=31536000" always;

    # API -> Spring Boot (bound to localhost only)
    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # Public health endpoint (status only; details need authentication in the app)
    location = /actuator/health { proxy_pass http://127.0.0.1:8080; }

    # Hashed assets: long cache; a missing file is a 404, never index.html.
    # (add_header inside a location replaces inherited headers, so the security header is repeated.)
    location ~* \.(js|css)$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header X-Content-Type-Options nosniff always;
        try_files $uri =404;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
        add_header X-Content-Type-Options nosniff always;
    }

    # Angular path routing: unknown routes fall back to index.html (fixes 404 on refresh)
    location / { try_files $uri $uri/ /index.html; }
}
```


## 8. SSL and network configuration

- **TLS:** terminate at nginx with a certificate for `<your.domain>` (for example Let's Encrypt via certbot); TLS 1.2 or higher; redirect 80 to 443; add HSTS only after HTTPS works. The application itself serves plain HTTP.
- **Two firewalls:** the cloud security rules and the host firewall must both allow 80/443 (OCI-style Ubuntu images ship restrictive iptables rules - Observed). Keep SSH restricted; never open 3306 or 8080.
- **DNS:** an A record for `<your.domain>` pointing at the server's public address.
- **Headers:** the supplied nginx site sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`; add a tested Content-Security-Policy.
- **Swagger:** not proxied (only `/api/` and `/actuator/health` are) and disabled in the application.

## 9. Service management

| Task | Command (Linux / systemd) | Expected result | Notes |
|---|---|---|---|
| Start backend service | sudo systemctl start storebilling | Service becomes active (start-up may take minutes on small hosts). | Watch the log while it starts. |
| Stop backend service | sudo systemctl stop storebilling | Service inactive; port 8080 closed. | SuccessExitStatus=143 means a normal SIGTERM stop is not a failure. |
| Restart backend service | sudo systemctl restart storebilling | Service active again; health UP after start-up. | Always restart after changing the environment file or switching the `current` jar link. |
| Check service status | systemctl status storebilling --no-pager | Active: active (running), Main PID shown. | Shows the last log lines. |
| View application logs (journal) | journalctl -u storebilling -n 100 --no-pager<br>journalctl -u storebilling -f | Recent lines / live follow. | Press Ctrl+C to stop following. |
| View application log file | sudo tail -n 100 /var/log/storebilling/StoreBillingService.log | Same content as the console. | Rolls over at 10 MB. |
| Check running processes | ps aux --sort=-%mem \| head -15 | Java process with -jar storebilling-service.jar and mysqld near the top. | - |
| Check memory usage | free -h | Available memory is not near zero; swap in use is small. | A 1 GB host with MySQL starved the app of memory (Observed). |
| Check disk space | df -h | Root and /var have free space. | Logs and database data are the growth areas. |
| Check CPU utilisation | uptime<br>top -bn1 \| head -15 | Load average below the CPU count after start-up. | High load right after boot is normal on small hosts. |
| Check active ports | ss -ltn | 80/443 (nginx), 127.0.0.1:8080 (app), 3306 on 127.0.0.1 or private only. | 8080 or 3306 on 0.0.0.0 is a misconfiguration. |
| Check database connectivity | mysql -h 127.0.0.1 -u <app-db-user> -p storebilling -e "SELECT 1" | Returns 1. | Password is typed at the prompt. |
| Check application health | curl -i http://127.0.0.1:8080/actuator/health | 200 {"status":"UP"}. | Public endpoint; details hidden unless authorized. |
| Test and reload the web server | sudo nginx -t<br>sudo systemctl reload nginx | 'syntax is ok'; reload without dropping connections. | Never reload if the test fails. |
| Restart the web server | sudo systemctl restart nginx | nginx active. | Brief interruption of the UI. |
| Restart the database (only where operationally approved) | sudo systemctl restart mysql | MySQL active; the app reconnects (pool recovers). | Restarting MySQL interrupts sales. Do it in a window; check the app log afterwards. |
| Start automatically after reboot | sudo systemctl enable storebilling<br>sudo systemctl enable nginx<br>sudo systemctl enable mysql | Units show 'enabled'. | Observed: after a reboot the service started by itself; MySQL had to be up first (unit ordering After=mysql.service). |
| Service unit file location | sudo systemctl cat storebilling | Prints the unit. | File: /etc/systemd/system/storebilling.service (text in POS_Production_Deployment_Guide.md). |
| Windows hosting | (not applicable) | - | The discovered and proposed architecture is Linux. A Windows service wrapper was not evaluated: TO BE CONFIRMED if a Windows host is required. |

## 10. Backup and restoration

| Topic | Procedure | Command / method | Frequency / retention | Verification | Basis |
|---|---|---|---|---|---|
| Database backup procedure | Take a consistent logical dump of the storebilling schema with a dedicated backup account (SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT, and PROCESS if tablespaces are dumped). Write to the backup directory with a timestamped name; compress it. | mysqldump --single-transaction --no-tablespaces -u <backup-user> -p storebilling > /var/backups/storebilling/storebilling-<yyyymmdd-HHMM>.sql | Before every release with migrations and daily | File ends with '-- Dump completed'; size is plausible. | Proposed |
| Automated backup scheduling | Schedule the dump with cron or a systemd timer under an operator-owned account. The scheduler entry is authored by the operator (described in prose here on purpose); credentials come from a root-only option file, never the command line. | (operator-authored schedule) | Daily, off-peak | Dump files appear daily; alert if none in 26 hours. | Proposed |
| Backup directory | Local staging folder, then copy off the host (object storage or another server). | /var/backups/storebilling (local); off-host target: TO BE CONFIRMED | - | Folder owned by the backup account, mode 700. | Proposed |
| Backup retention policy | Keep 7 daily, 4 weekly and 6 monthly copies; the number is a starting proposal. | (retention enforced by a human or an approved job) | As stated | Listing shows the expected set. | Proposed |
| Managed-database backups | If a managed MySQL (for example OCI HeatWave) is used, enable automated backups with the agreed retention and take an on-demand backup before releases with new migrations. | (cloud console) | Daily + before releases | Backup status 'Succeeded'. | Proposed |
| Restore procedure | A restore overwrites data, so it is a human, change-controlled action: stop the application, restore the dump into a scratch database first, verify, then restore into the target (or switch the application to the verified copy), start the application. The statements are DBA-run review scripts; no restore command is listed here on purpose. | (human-run; see POS_Database_Documentation.md) | On demand | Row counts and the checks below match expectations. | Proposed |
| Application artifact backup | Keep the last three release folders (jar) and UI releases on the server and every released artifact with its checksum in the artifact store. | /opt/storebilling/releases/<version> | Per release | Previous jar can be selected by repointing the `current` link. | Proposed |
| Configuration backup | Keep nginx site, systemd unit and the environment file template under change control. The real environment file (secrets) is stored only in a password manager or vault, never in the repository. | - | On every change | A new server can be configured from these files. | Proposed |
| Recovery validation | After any restore check: table count 34; role SUPER_ADMIN exists; a sale list loads; the latest invoice number is not lower than before; health is UP; a test login works. | mysql ... -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='storebilling'" | After every restore and quarterly drill | All checks pass. | Proposed |
| Disaster recovery procedure | Rebuild a server from the release package and config templates (sheet 10), restore the latest verified dump, repoint DNS, run the smoke tests (sheet 19). If new migrations were applied after the dump, apply them in version order. | - | - | Smoke tests pass. | Proposed |
| Recovery Point Objective (RPO) | TO BE CONFIRMED by the business owner. Starting proposal: 24 hours (daily dump); shorter needs binary-log based recovery or a managed database. | - | - | - | Proposed |
| Recovery Time Objective (RTO) | TO BE CONFIRMED by the business owner. Starting proposal: 4 hours, which requires rehearsed restores. | - | - | - | Proposed |
| Flyway and restores | Restoring a dump from before a migration while running a newer jar causes a schema mismatch; restoring one from after a migration under an older jar breaks Hibernate validation. Always match the jar version to the dump. | - | - | Application starts with ddl-auto=validate. | Existing |

## 11. Logging and monitoring

- **Application log:** `/var/log/storebilling/StoreBillingService.log` (10 MB rolling) and the systemd journal (`journalctl -u storebilling`).
- **nginx logs:** `/var/log/nginx/access.log`, `error.log`.
- **Watch for:** `ERROR`, `Exception`, `Communications link failure`, `Access denied`, out-of-memory kills (`journalctl -k`), 5xx at nginx, disk above 80%.
- **Proposed monitoring:** an external uptime check on `/actuator/health`, host CPU / memory / disk alarms, certificate-expiry alert, backup-age alert. None is configured by the source.
- Logs must not contain personal data; do not share log excerpts without removing it.

## 12. Rollback and recovery

| Situation | Action |
|---|---|
| New UI is broken | Copy back the previous UI folder (kept as a dated copy). No restart needed. |
| New jar misbehaves and no migration ran | Repoint `/opt/storebilling/current` to the previous release folder and restart the service. |
| New jar misbehaves and a migration ran | Do not just start the old jar. Restore the pre-release backup (data since is lost) or ship a forward fix: decision by the DBA and owners. Flyway never rolls back. |
| nginx configuration error | Restore the previous site file, `nginx -t`, reload. |
| Server lost | Rebuild from the release package and templates, restore the latest verified dump, repoint DNS, run the post-deployment checks. |

## 13. Post-deployment validation

#### Step 35 - Frontend accessible  _(Proposed)_

**Command**

```text
curl -I https://<your.domain>/
```

**Expected result:** 200, Content-Type text/html.

**Verification:** Page renders in a browser.

#### Step 36 - Backend health  _(Proposed)_

**Command**

```text
curl -i https://<your.domain>/actuator/health
```

**Expected result:** 200 {"status":"UP"}.

#### Step 37 - API connectivity and protection  _(Proposed)_

An unauthenticated call must be refused; Swagger must not be reachable through nginx.

**Command**

```text
curl -i https://<your.domain>/api/v1/me
```

**Expected result:** 401. /swagger-ui.html returns the UI fallback or 404, never Swagger.

#### Step 38 - Database connectivity  _(Proposed)_

Application logs show no connection errors; sign-in works.

**Command**

```text
journalctl -u storebilling -n 100 --no-pager
```

**Expected result:** No 'Communications link failure'.

#### Step 39 - Login  _(Existing behaviour)_

Sign in as the bootstrap admin, create named admins, deactivate the bootstrap user (every user can change their own password from the account menu, Change password; an administrator can reset another user's via Users, Edit, Reset password).

**Expected result:** Login succeeds; wrong password is rejected.

#### Step 40 - POS billing  _(Existing (defect))_

Pick store and terminal, scan an item, add a payment, complete the sale.

**Expected result:** Invoice number {storeCode}-{yyyyMMdd}-{sequence}.

**Verification:** KNOWN DEFECT: the payment dialog fails against the real API (payments list shape) until fixed - sheet 17.

#### Step 41 - Invoice printing  _(Existing (limitation))_

Print the receipt dialog.

**Expected result:** Browser print dialog opens.

**Verification:** Known limitation: no print stylesheet, minimal content.

#### Step 42 - Sales and inventory updates  _(Existing)_

After a completed sale the ledger shows a deduction.

**File / location:** Inventory screens

**Expected result:** inventory_transaction row with the sale reference; quantity_on_hand decreased.

**Verification:** Negative stock is allowed by design.

#### Step 43 - Reports  _(Existing (limitation))_

Dashboard widgets only; no report module exists.

**Expected result:** Widgets render (needs DASHBOARD_* seed).

#### Step 44 - Logs  _(Proposed)_

**Command**

```text
sudo tail -n 100 /var/log/storebilling/StoreBillingService.log
```

**File / location:** /var/log/storebilling

**Expected result:** No ERROR or Exception lines.

#### Step 45 - Scheduled processes and integrations  _(Existing)_

None exist in the code (no schedulers, no external integrations). Only the operator-configured database backup job applies.

**Expected result:** Not applicable.

## 14. Security hardening summary

| Severity | Area | Finding | Recommendation |
|---|---|---|---|
| Critical | Secrets | Credential-looking values committed in application.yml | Treat as compromised: rotate everything that ever used them, delete the lines, decide with the owners whether history must be cleaned, record the incident. |
| High | Authentication | Brute-force protection | Add attempt counting with temporary lockout and rate limiting (nginx limit_req on /api/v1/auth/ as a first layer). |
| High | Authentication | Default profile fails open | Make production an explicit profile; refuse to start with `local` on a non-local host; owners to move reference data out of seed-dev. |
| Critical | Authorization | Multi-organization isolation | Enforce organization scoping in every service or repository query; add cross-organization tests. Severity drops to High if exactly one organization is ever hosted. |
| High | Authorization | Customer PII across tenants | Same fix as isolation; add consent and retention fields. |
| High | Authorization | Discount and price authority | Add a discount permission and limits with approval. |
| High | Financial integrity | Sale amount validation | Validate non-negative totals; apportion discounts to lines before tax. |
| High | API security | Duplicate-submit protection | Add idempotency keys and a payment-vs-total check. |
| High | Transport | HTTPS / TLS | Never expose the plain-HTTP layout beyond a closed test; use a certificate and redirect. |
| High | Logging | Audit coverage | Audit all state-changing operations and expose a viewer. |

The full list with evidence is in workbook sheet 14.

## 15. Maintenance and upgrades

| Task | Procedure | Commands | Verification | Notes |
|---|---|---|---|---|
| Upgrade the frontend | Build the new bundle (production configuration), upload the complete contents of dist/frontend/browser, publish it to the nginx folder. Take a dated copy of the previous UI first so rollback is a copy back. | cd <repo-root>/frontend<br>npm install<br>npx ng build | Smoke tests; hard refresh; the Network tab loads the new hashed files. | Open browser tabs may fail to load old lazy chunks until refreshed. No nginx restart needed. |
| Upgrade the backend | Back up the database, upload the new jar to a new release folder, verify its checksum, repoint `current`, restart, watch the log. | sudo ln -sfn /opt/storebilling/releases/<new-version> /opt/storebilling/current<br>sudo systemctl restart storebilling | Health UP; new migrations (if any) applied; smoke tests. | Flyway is forward-only: rolling back the jar after migrations needs a DB restore or a forward fix. |
| Upgrade Java | Apply Corretto 25 security updates through apt and restart. A major Java upgrade changes pom.xml maven.compiler.release, needs a full test run and dependency compatibility check. | sudo apt update<br>sudo apt install --only-upgrade java-25-amazon-corretto-jdk<br>sudo systemctl restart storebilling | `java -version`; health UP. | Spring Boot 4.1 / Hibernate 7 / springdoc 2.8.5 compatibility with newer Java: TO BE CONFIRMED. |
| Upgrade Angular and npm dependencies | Plan one major version at a time with the Angular update guide (`ng update`), update Angular Material together, rebuild, run ng test and a manual smoke test. Angular 19 support window: TO BE CONFIRMED against angular.dev release policy. | npx ng update | Build passes; widget and POS screens work; no new budget errors. | There is no ESLint/Prettier or e2e suite, so manual regression is needed. |
| Upgrade Spring Boot and other backend dependencies | Bump the parent version, rebuild, run all tests including the Docker tests, review the Boot migration notes. springdoc 2.8.5 vs Boot 4.1: TO BE CONFIRMED. | mvn -B package | All tests green; Swagger (if enabled) still works. | Run a dependency vulnerability scan: none is configured today. |
| Upgrade the database schema | Add a new Flyway script with the next free version (check both db/migration and db/seed-dev), never edit an applied script, test on a copy of production data, take a backup, deploy the jar that contains it. Scripts are authored and reviewed by humans. | - | flyway_schema_history shows the new version with success=1; application starts. | MySQL DDL is not transactional: a failed script can leave a half-applied schema, hence the backup. |
| Deploy a hotfix | Branch from the released commit, fix, build and test, deploy as a new patch version through the normal steps; merge the fix back into the working branch. Described in prose; repository operations are human-only. | - | Smoke tests for the affected area. | Keep the previous release folder for rollback. |
| Roll back a release | UI: copy back the previous UI folder. Backend without new migrations: repoint `current` to the previous release and restart. Backend with new migrations: restore the pre-release database backup (data since is lost) or ship a forward fix - decide with the DBA and owners. | sudo ln -sfn /opt/storebilling/releases/<previous-version> /opt/storebilling/current<br>sudo systemctl restart storebilling | Health UP; smoke tests. | Never start an older jar on a newer schema without checking Hibernate validation. |
| Maintain application configuration | Environment file, nginx site and systemd unit are the production configuration; business settings live in app_configuration (administration screen). Review after each release; keep templates in source control without secrets. | - | Diff against the templates. | Changing the environment file needs a service restart. |
| Rotate credentials | JWT_SECRET: new random value, restart (signs everyone out). Database password: change in MySQL first, then the environment file, then restart. Bootstrap admin: deactivate after named admins exist. Any secret exposed in chat, tickets or git is treated as compromised and rotated at once. | - | Login works; no 'Access denied' in the log. | Credential-looking values committed in application.yml must be rotated and removed. |
| Rotate certificates | Let's Encrypt renews automatically; confirm the timer and test renewal. For other CAs install the new chain and reload nginx. | sudo certbot renew --dry-run<br>sudo nginx -t<br>sudo systemctl reload nginx | Browser shows the new expiry date. | Alert at 21 days before expiry. |
| Monitor logs | Review the application log and the journal for ERROR / Exception daily at first; alert on repeated 'Communications link failure', 'Access denied' and out-of-memory kills. | journalctl -u storebilling --since today --no-pager \| grep -E "ERROR\|Exception" | No unexplained errors. | The audit log table only covers login and logout events. |
| Validate after an upgrade | Run the production smoke tests: health, login, POS sale, inventory movement, dashboard, logs (sheet 19). | - | All checks pass. | Record version, date and result in the release record. |

## 16. Troubleshooting (production)

| Issue | Possible cause | Diagnostic | Solution | Verification |
|---|---|---|---|---|
| Database connection failure: Access denied for user | Wrong credentials, wrong host part of the grant, or the literal text ${DB_USERNAME} (variable not exported / environment file not loaded). | mysql -h 127.0.0.1 -u <app-db-user> -p storebilling -e "SELECT 1" | Fix the variables; create the user for the host the app connects from (localhost for a local MySQL). | The mysql command works and the app starts. |
| Communications link failure / Connection attempt exceeded defined timeout; 'Unable to determine Dialect without JDBC metadata' | MySQL not reachable or too slow to answer, typically a host without enough RAM/CPU (Observed on a 1 GB host: no swap, load average 9). | free -h<br>ss -ltn \| grep 3306<br>sudo journalctl -k -b \| grep -Ei "out of memory\|oom\|killed process" | Use a host with at least 2-4 GB; add swap as a stopgap; lower JVM heap (for example -Xmx320m) and trim MySQL memory. | Service becomes healthy within minutes; no OOM kills. |
| Flyway: Found non-empty schema without schema history table | The SQL scripts were applied by hand, so Flyway has no history. | SELECT version FROM flyway_schema_history (fails if absent) | Set SPRING_FLYWAY_ENABLED=false for manual-script mode, or restore the database and let Flyway run. | Application starts. |
| Flyway: checksum mismatch / migration failed | An applied script was edited, or a script failed midway (MySQL DDL cannot roll back). | Read the first Flyway error in the log; compare script versions | Never edit applied scripts. Restore the pre-release backup or add a forward-fix script; no `repair` without DBA and owner approval. | Application starts; flyway_schema_history shows success. |
| Hibernate schema-validation error (missing table or wrong column type) | A script did not run, or the database is from another version. | Log: 'Schema-validation'; table count query (expect 34) | Apply the missing scripts in version order; match jar and database versions. | Start-up passes validation. |
| Incorrect API URL: the browser calls localhost:8080 from a deployed site | The bundle was built with the old production environment.ts. | Search the built .js files for localhost:8080 | Set apiBaseUrl to /api/v1 and rebuild. | Network tab shows same-origin /api/v1 calls. |
| CORS error in the browser console | UI origin is not in app.cors.allowed-origins, or UI and API are on different origins. | Browser console message; check the Origin header | Serve both through nginx on one origin, or set APP_CORS_ALLOWED_ORIGINS. | Calls succeed. |
| Authentication failure: 401 on every call after some time | JWT expired (30 minutes) or JWT_SECRET changed. | Decode expiry; check recent restarts / secret rotation | Sign in again; adjust JWT_EXPIRATION_MS if needed. | Calls return 200. |
| 403 ACCESS_DENIED on dashboard endpoints for everyone, including SUPER_ADMIN | DASHBOARD_* permissions are not in the database. | GET /api/v1/me and look for DASHBOARD_* codes | A DBA applies docs/dashboard-rbac-seed-review.md (review script). | Widgets appear. |
| 403 / save error when editing users, roles, tax groups or draft documents | The database user lacks DELETE (the application hard-deletes link rows and draft documents). | SHOW GRANTS FOR '<app-db-user>'@'localhost' | Add DELETE to the grants (DBA). | The edit succeeds. |
| Application server failure: service exits repeatedly | Out-of-memory, bad environment values, database not reachable at boot. | systemctl status storebilling --no-pager<br>journalctl -u storebilling -n 200 --no-pager | Fix the first error shown; check unit ordering (After=mysql.service for a local MySQL). | Service stays active. |
| Service not restarting after reboot | Unit not enabled, or MySQL not ready. | systemctl is-enabled storebilling mysql nginx | Enable the units; keep After=/Wants= ordering. | After a reboot the health endpoint is UP. |
| nginx shows the 'Welcome to nginx' page (615 bytes) | The default site is still enabled or the StoreBilling site is not linked / reloaded. | ls -l /etc/nginx/sites-enabled/<br>sudo nginx -T \| grep -E "server_name\|root\|default_server"<br>curl -I http://localhost/ | Remove the default site's link, link the StoreBilling site, run `nginx -t`, reload. `nginx -t` fails if two sites claim default_server. | curl -I returns the UI's index.html size, not 615 bytes. |
| nginx 403 Forbidden for UI files | Files are under a home folder that nginx cannot traverse, or not world-readable. | namei -l /var/www/storebilling/index.html | Serve from /var/www/storebilling with world-readable permissions. | Page loads. |
| nginx 502 Bad Gateway on /api/ | Backend not running or not on 127.0.0.1:8080. | systemctl status storebilling<br>ss -ltn \| grep 8080 | Start the service; check SERVER_ADDRESS and the proxy_pass address. | /api/v1/me returns 401, not 502. |
| 404 when refreshing a deep link | try_files fallback to index.html missing. | Review location / in the nginx site | Restore `try_files $uri $uri/ /index.html;`. | Refresh on /admin/product works. |
| Site works on the server but not from outside | Cloud security rule or host firewall (iptables) blocks 80/443, or DNS is wrong. | sudo iptables -L INPUT -n --line-numbers<br>nslookup <your.domain> | Open both layers; fix DNS. | External request succeeds. |
| SSL issue: certificate error or expired certificate | Renewal failed (port 80 blocked, DNS changed), wrong certificate paths. | sudo certbot renew --dry-run<br>sudo nginx -t | Fix the cause, renew, reload nginx. | Browser shows a valid certificate. |
| Insufficient disk space | Logs, old releases or database growth. | df -h<br>sudo du -sh /var/log/storebilling /opt/storebilling/releases | A human removes old releases and rotated logs; extend the volume; add an alarm. | df shows free space. |
| High memory consumption / host unresponsive | JVM heap larger than the host allows after MySQL; no swap. | free -h<br>ps aux --sort=-%mem \| head | Right-size -Xmx; add RAM or swap; trim MySQL memory. | free -h shows headroom. |
| Dashboard says 'No dashboard widgets are enabled for your role' | User's role lacks DASHBOARD_* permissions (or they are not seeded). | GET /api/v1/me | Seed the permissions, then assign roles. | Widgets appear. |
| Checkout payment dialog fails (spinner or error) | Known defect: GET /sales/{id}/payments returns a Page but the UI expects an array. | Browser console TypeError in payment-dialog.component.ts | Fix the Angular SaleService (unwrap content) or return a list from the API. | Payment dialog lists tenders. |
| Store form business-type dropdown is empty | Known defect: GET /business-types returns a plain list; the UI expects a page. | Network tab response shape | Fix BusinessTypeService to accept a list. | Dropdown shows GOLD, GROCERY, GENERAL. |
| Duplicate or orphan draft sales at the POS | Two quick scans before the first create completes (no busy guard). | Query sale rows with status DRAFT for the terminal | Add a busy guard in the POS screen; a human decides how to remove orphan drafts. | One draft per cart. |
| Invoice printing issue: printout contains the whole page or little information | Receipt uses window.print() with no print stylesheet and minimal content. | Browser print preview | Add an @media print layout and the missing receipt fields. | Print preview shows only the receipt. |
| Incorrect stock update (negative or unexpected quantities) | Negative stock is allowed by design; a duplicate payment or repeated action; stock take posted over live movement. | GET /api/v1/inventory-transactions?productId=<id> | Read the ledger (balance_after) to find the movement; correct with a stock adjustment or stock take. | inventory.quantity_on_hand equals the last balance_after. |
| HTTP 500 on concurrent actions (double complete, receive, deadlock) | Optimistic or pessimistic lock exceptions are not mapped to a friendly error. | Log: ObjectOptimisticLockingFailureException / deadlock | Retry the action; add lock-exception handlers in a later release. | Single success. |
| Database migration failure during deployment | Script error; MySQL DDL cannot roll back. | Application log first error; flyway_schema_history | Stop; restore the pre-release backup (human decision with the DBA), fix the script as a new version. | Application starts on the restored schema. |

## 17. Release record (copy per deployment)

| Field | Value |
|---|---|
| Release version / git commit |  |
| Jar SHA-256 |  |
| UI bundle SHA-256 / file count |  |
| New migrations |  |
| Database backup file and time |  |
| Deployed by / reviewed by |  |
| Date / window |  |
| Smoke-test result |  |
| Rollback owner |  |
