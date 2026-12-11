# 06 - Backend deployment

Performed by the operator on the server. Prerequisites: 02 (artifacts), 04 (server), 05
(database). The service listens only on `127.0.0.1:8080`; nginx (08) is the only public entry.

## 1. Upload and verify the jar

1. Create a release folder `/opt/storebilling/releases/<version>/` (version = git hash from 02).
2. Copy the jar into it using your approved transfer tool (SFTP/SCP) over your SSH key.
3. Compute the SHA-256 checksum on the server and compare it with the value recorded at build
   time. **Stop if they differ.**
4. Point the symlink `/opt/storebilling/current` at the new release folder.

## 2. Environment file

Create `/etc/storebilling/storebilling.env`, owner root, mode `600`. A **human types the secret
values on the server**; never paste them into chat, tickets or this repository. Template:

```
# Spring profile. Production profile name per 01 section 1.2 (Option A); use "local" only for
# a demo/staging server (Option B).
SPRING_PROFILES_ACTIVE=prod

# Database (HeatWave private address). Keep the three query options; require TLS.
SPRING_DATASOURCE_URL=jdbc:mysql://<db-private-ip-or-hostname>:3306/storebilling?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC&sslMode=REQUIRED
DB_USERNAME=<app-db-user>
DB_PASSWORD=<typed-by-operator>

# JWT signing key: at least 32 random bytes, generated with a secure generator
# (for example: openssl rand -base64 48). Changing it logs every user out.
JWT_SECRET=<typed-by-operator>
JWT_EXPIRATION_MS=1800000

# First SUPER_ADMIN, created only if none exists yet. Remove these three lines after the
# first successful start and login (section 5).
BOOTSTRAP_ADMIN_USERNAME=<first-admin-username>
BOOTSTRAP_ADMIN_PASSWORD=<typed-by-operator>
BOOTSTRAP_ADMIN_EMAIL=<admin-email>

# Network and proxy behaviour
SERVER_ADDRESS=127.0.0.1
SERVER_FORWARD_HEADERS_STRATEGY=framework

# Logging
LOGGING_FILE_NAME=/var/log/storebilling/StoreBillingService.log
LOGGING_LEVEL_COM_RETAILPOS=INFO

# Disable the public API documentation in production
SPRINGDOC_SWAGGER_UI_ENABLED=false
SPRINGDOC_API_DOCS_ENABLED=false
```

Why these work: environment variables take precedence over the values packaged in the jar's
`application.yml` (which hardcodes `localhost:3306` and `profiles.active: local`), and Spring
Boot maps `SPRING_DATASOURCE_URL`, `SERVER_ADDRESS`, `LOGGING_FILE_NAME` etc. onto the matching
properties. `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRATION_MS` and
`BOOTSTRAP_ADMIN_*` are read by the application itself. If the UI is ever served from a
**different** origin than the API, also set `APP_CORS_ALLOWED_ORIGINS` (default allows only
`http://localhost:4200`).

## 3. systemd service

Create `/etc/systemd/system/storebilling.service` (for review; adjust the Java path to the real
one noted in 04, and the memory values to the VM size):

```
[Unit]
Description=StoreBilling Service
After=network-online.target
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

Memory: leave a healthy share of the VM's RAM for the OS and nginx; size `-Xmx` after load
testing rather than copying the value above.

## 4. First start

1. Tell systemd to reload its units, enable the service at boot, and start it.
2. Watch the service log (the `journalctl` output for the unit, or the log file) and expect, in
   order: Flyway applying migrations, the bootstrap warning
   `Bootstrapped initial SUPER_ADMIN user ...`, then the Spring Boot "Started ..." line.
3. From the VM itself, request `http://127.0.0.1:8080/actuator/health`; it must report `UP`.
4. If it exits instead, read the first error and see the table in 10. The two typical causes are
   a missing `SUPER_ADMIN` role (01 section 1.2) and a missing/incorrect environment variable.

## 5. After the first successful login

1. Log in through the UI (after 07 and 08) with the bootstrap admin.
2. Create named administrator accounts and **retire the bootstrap account**. Every user can change
   their own password (account menu, Change password) and an administrator can reset someone else's
   (Users, Edit, Reset password), but a shared bootstrap login is still best retired: create a named
   admin with `POST /api/v1/users` (give it the `SUPER_ADMIN` or `ADMIN` role in `roleCodes`), log in
   as that user, then set the bootstrap user inactive with `PUT /api/v1/users/{id}` (`active: false`).
3. Remove the `BOOTSTRAP_ADMIN_*` lines from the environment file and restart. The runner skips
   itself when a `SUPER_ADMIN` already exists, so nothing else is needed.

## 6. Deploying a new version later

1. Read the release notes: are there **new migrations**? If yes, take a DB backup first (05).
2. Upload the new jar to a new release folder, verify its checksum (section 1).
3. Switch the `current` symlink and restart the service.
4. Run the smoke tests in 09. If they fail, roll back per 09.

*Draft prepared with AI assistance; requires human review.*
