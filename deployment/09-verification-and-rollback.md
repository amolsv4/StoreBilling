# 09 - Verification and rollback

## 1. Smoke tests after every deployment

Run from a machine **outside** the VM's network unless noted. Record pass/fail in the release
checklist (11).

| # | Check | How | Expected |
|---|---|---|---|
| 1 | Service running | On the VM: service status and last log lines | Active, no errors, "Started ..." present |
| 2 | Backend health (local) | On the VM: `http://127.0.0.1:8080/actuator/health` | `UP` |
| 3 | Public health | `https://<your.domain>/actuator/health` | `UP` |
| 4 | HTTP redirects | `http://<your.domain>/` | 301 to HTTPS |
| 5 | UI loads | Open `https://<your.domain>/` | Login page, no console errors |
| 6 | No localhost calls | Browser network tab during login | Requests go to `https://<your.domain>/api/v1/...` only |
| 7 | Login | Log in as a known admin | Succeeds; wrong password is rejected |
| 8 | API protected | Call an `/api/v1/` data endpoint with no token | 401 |
| 9 | Deep-link refresh | Open a route such as `/pos` and press refresh | Page reloads (no 404) |
| 10 | Business flow | On staging/after go-live with an agreed test store: complete one sale/invoice and stock movement | Succeeds, records visible |
| 11 | Docs closed | `https://<your.domain>/swagger-ui.html` and `/v3/api-docs` | Not served (UI fallback or 404), never the Swagger UI |

## 2. Security checks (once per environment, and after network changes)

| Check | Expected |
|---|---|
| External port scan of `<server-ip>` | Only 80, 443 open; 22 only from `<admin-ip-cidr>`; **8080 and 3306 closed** |
| `http://<server-ip>:8080` from outside | Unreachable |
| Response headers on the UI | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` present |
| TLS | Only TLS 1.2/1.3, certificate valid for `<your.domain>` |
| Environment file permissions | Mode `600`, owner root |
| `application-local.yml` / demo data | Not present in the deployed jar / database (production) |

## 3. Rollback

| What went wrong | Roll back by | Notes |
|---|---|---|
| New UI is broken | Switch `/var/www/storebilling/current` back to the previous release folder | Instant, no restart |
| New jar fails or misbehaves, **no new migrations** in this release | Point `/opt/storebilling/current` back to the previous release and restart the service | Safe |
| New jar fails and **new migrations were applied** | Do **not** just start the old jar. Either ship a forward fix, or restore the pre-deployment DB backup (data written since is lost) and then start the old jar | Flyway never rolls back automatically; decide with the DBA and project owners |
| nginx config error | Restore the previous site file, run `nginx -t`, reload | Keep a dated copy before each change |
| Certificate problem | Re-issue/renew; as a stopgap serve the previous certificate | Check expiry dates |

Before every production release make sure: the previous jar and UI folders are still on disk, a DB
backup was taken (05), and the rollback owner is named in 11.

*Draft prepared with AI assistance; requires human review.*
