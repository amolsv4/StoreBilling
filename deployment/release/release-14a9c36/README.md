# release-14a9c36 - deployable files

Everything the operator needs to deploy this release, in one place. Read `RELEASE-NOTES.md` first
(it lists what is **not** yet verified), then follow
`../../00-deployment-runbook-jar-ui-db.md`.

```
release-14a9c36/
  backend/storebilling-service.jar.jar         the Spring Boot jar (contains the DB scripts too).
                                               NOTE: the double ".jar.jar" is a rename slip; on the
                                               server the file must be exactly "storebilling-service.jar"
  frontend/                                    the complete UI (index.html, main-*.js, chunk-*.js, ...)
  db/
    1-schema/                                  19 table/index scripts
    2-reference-data/                          4 scripts: roles, permissions, business types
    3-demo-data-NOT-FOR-PRODUCTION/            4 demo/sample-data scripts
    RUN-ORDER.md                               strict order + which scripts are for production
  config/
    storebilling.env.template                  environment variables (placeholders, no secrets)
    storebilling.service                       systemd unit (for review)
    nginx-storebilling.conf                    nginx site, HTTP only (testing without a domain)
    nginx-storebilling-https.conf              nginx site with TLS (use once you have a domain + certificate)
  checksums.sha256                             SHA-256 of every file here
  RELEASE-NOTES.md                             provenance, what was verified, known blockers
```

## Where each part goes (summary; full steps in the runbook)

| From this package | To the server |
|---|---|
The config files in this package are written for the **test layout**: the app runs as user `ubuntu`
from `/home/ubuntu/retailpos/StoreBilling/`, MySQL is on the same VM, and the DB scripts were run by
hand (Flyway disabled). For the production layout (dedicated service user, `/opt`, `/etc`) see
`../../04-server-setup-ubuntu.md` and `../../06-backend-deployment.md`.

| From this package | To the server (test layout) |
|---|---|
| `backend/*.jar` | `/home/ubuntu/retailpos/StoreBilling/storebilling-service.jar` (exactly one `.jar`) |
| `frontend/*` (all of it) | `/home/ubuntu/retailpos/StoreBilling/frontend/`, then copied to `/var/www/storebilling/` |
| `db/` | Not needed on the server - the scripts were already run by hand |
| `config/storebilling.env.template` | Copied on the server to `/home/ubuntu/retailpos/StoreBilling/config/storebilling.env`; the human types the secrets there (mode 600) |
| `config/storebilling.service` | `/etc/systemd/system/storebilling.service` |
| `config/nginx-storebilling.conf` (HTTP test) or `config/nginx-storebilling-https.conf` | `/etc/nginx/sites-available/storebilling` - use only ONE of the two |

**Never keep a real `storebilling.env` (with secrets) inside this repository folder, and never commit
or upload it.** It is excluded from `checksums.sha256` on purpose. Create the real one on the server.

## Integrity

After copying this folder anywhere, verify it against `checksums.sha256` (for example with
`sha256sum -c checksums.sha256` from inside this folder on Linux). Any mismatch means the file
changed in transit - stop and re-copy.

## Keep binaries out of git

This folder holds a ~66 MB jar and the built UI. **Do not commit them.** The repository owners
should add `deployment/release/` to `.gitignore` (or move release packages to an artifact store
such as OCI Object Storage or your CI's artifact repository). I did not edit `.gitignore`.

Regenerate this package from CI for each release rather than editing files in it.
