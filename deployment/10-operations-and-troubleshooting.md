# 10 - Operations and troubleshooting

## 1. Where to look

| What | Where |
|---|---|
| Application log | `/var/log/storebilling/StoreBillingService.log` (rolls over at 10 MB by Spring Boot's default policy) and the systemd journal for the service |
| nginx | `/var/log/nginx/access.log`, `/var/log/nginx/error.log` |
| OS | The system journal; OCI Console for VM and DB metrics |

Logs must not contain personal data. If you ever see names, emails, phone numbers, card numbers
or tokens in them, report it to the developers - do not share the log excerpt outside the team.

## 2. Backups and restore

- DB: OCI automated backups plus an on-demand backup before any release with migrations. Check
  weekly that backups succeed; do a **test restore** before go-live and at least quarterly.
- VM: keep the release folders (jar and UI) so a rollback needs no rebuild. The environment file
  is backed up in the password manager/Vault, not in the repository.

## 3. Monitoring and alerting

- OCI Monitoring alarms: VM CPU/memory/disk, DB storage and CPU.
- An external uptime check on `https://<your.domain>/actuator/health`.
- Alert on certificate expiry (renewal normally runs automatically).

## 4. Patching cadence

| Component | Action |
|---|---|
| Ubuntu | Security updates automatic; monthly manual review and reboot window |
| Java (Corretto 25) | Update on each Corretto security release; restart the service |
| nginx / certbot | Update with the OS |
| MySQL HeatWave | Not auto-upgraded; plan manual minor upgrades in a maintenance window |
| Application dependencies | Review for CVEs on each release (Spring Boot, JJWT, MySQL driver, Angular packages) |

## 5. Secret rotation

| Secret | Procedure | Impact |
|---|---|---|
| `JWT_SECRET` | Generate a new value, update the environment file, restart | **All users are signed out** and must log in again |
| App DB password | Change it in MySQL first, then update `DB_PASSWORD`, then restart | Short outage between the two steps; do it in a window |
| Bootstrap admin password | Change it from the account menu (Change password), or create a named admin and deactivate the bootstrap user (06 section 5); remove `BOOTSTRAP_ADMIN_*`. Another administrator can also reset it (Users, Edit, Reset password) | None |
| DB admin password | Change in OCI, update the password manager | None to the app |
| Any secret exposed in chat/tickets/repo | Treat as compromised: rotate immediately and record an incident | |

## 6. Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| Service exits at start: `SUPER_ADMIN role not found in the database` | Reference-data migration V6 was not applied (non-`local` profile) | Resolve the decision in 01 section 1.2; do not create roles by hand |
| Exits: `BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD must both be set` | No admin exists and the variables are missing | Set both in the environment file, restart; remove afterwards |
| Flyway: checksum mismatch / validate failed | A migration file changed after being applied, or the wrong jar was deployed | Deploy the correct build; never edit applied migrations; no `repair` without DBA/owner approval |
| `Access denied for user` | Wrong credentials, wrong host part in the grant, or the environment file was not loaded | Check the `EnvironmentFile=` path and file mode, the user's host (`<vm-private-ip>`), and that values are not the literal text `${DB_USERNAME}` |
| `Communications link failure` / timeout to DB | OCI rule for 3306, wrong address, DB not running, TLS option | Test connectivity from the VM (05 section 1); check `sslMode` and the DB state |
| nginx `502 Bad Gateway` | Backend not running or not listening on 127.0.0.1:8080 | Check the service status and log; confirm `SERVER_ADDRESS` is `127.0.0.1`, not a different interface |
| UI shows the login page but every request fails | Browser calling `localhost:8080` | Frontend was built with the old `environment.ts`; rebuild (02) |
| Every API call returns 401 after a while | JWT expired (default 30 minutes) or `JWT_SECRET` changed | Log in again; check `JWT_EXPIRATION_MS` |
| 404 when refreshing a route | `try_files` fallback missing | Restore the `location /` block in 08 |
| Blank page or chunk-load error after a release | Browser cached an old `index.html`, or open tab during release (07 section 4) | Hard refresh; verify `index.html` is served `no-cache` |
| CORS errors in the browser console | UI served from a different origin than the API | Serve both through nginx on one origin, or set `APP_CORS_ALLOWED_ORIGINS` |
| Works on the VM, unreachable from the internet | OCI rule, **or** the VM's own firewall (04 section 2), or DNS | Check each layer in turn; test with the reserved IP and with the domain |
| Disk full | Logs or old releases | Remove old release folders and rotated logs (human action); add an alarm |
| Certificate expired | Renewal failed (port 80 blocked, DNS changed) | Run a renewal dry run, fix the cause |

## 7. Support information to gather before escalating

Release version (git hash), time of the incident, the first error in the application log
(redacted of any personal data), `nginx -t` output, and what changed last. Never include
secrets or full environment files.

*Draft prepared with AI assistance; requires human review.*
