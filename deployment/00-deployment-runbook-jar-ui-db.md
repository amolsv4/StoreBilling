# 00 - Deployment runbook: jar, UI chunk files and DB scripts

The step-by-step order for deploying the three things that make up a StoreBilling release. Each
step points to the detailed document (02-11) for the full explanation. Performed by a human
operator; the AI assistant that drafted this does not deploy or run SQL.

> Draft prepared with AI assistance; requires human review. Placeholders in `<angle brackets>`
> are replaced by the operator. No secrets belong in this file or in the repository.

## 1. What you are deploying

| Artifact | Source | Goes to | Applied by |
|---|---|---|---|
| **Backend jar** | `storebilling-service/target/storebilling-service.jar` | `/opt/storebilling/releases/<version>/` on the VM | Switch the `current` symlink, restart the systemd service |
| **UI files** (the `main-*.js`, `chunk-*.js`, `polyfills-*.js`, `styles-*.css`, `index.html`, `images/`) | `frontend/dist/frontend/browser/` | `/var/www/storebilling/releases/<timestamp>/` on the VM | Switch the `current` symlink - no restart |
| **DB scripts** (Flyway migrations) | `storebilling-service/src/main/resources/db/migration/` and, per decision 01 section 1.2, the reference-data scripts in `db/seed-dev/` | The MySQL HeatWave database | **Automatically by Flyway when the jar starts** (default), or by a DBA by hand (section 5, Mode B) |

Important points:

- **The DB scripts are packed inside the jar.** In the default mode you do **not** copy them to the
  database server separately - the jar applies the missing ones when it starts.
- **The UI "chunk" files must always be deployed as one complete set from a single build.**
  `index.html` and `main-*.js` refer to the other files by their hashed names. Copying only some
  files, or mixing files from two builds, leaves pages failing to load.
- **The jar built before the `static` folder was removed is stale** - it still contains an old copy
  of the UI. Rebuild it (section 3) before deploying anything.

## 2. Release package

**A ready-made package for the current build is in
[`release/release-14a9c36/`](release/release-14a9c36/README.md)** - the jar, the complete UI, the 27
DB scripts, config templates, release notes and checksums. Read its `RELEASE-NOTES.md` first: it is a
**draft** and lists what is not yet verified (notably the 4 Docker integration tests and the
production-profile blocker in 01).

For later releases, regenerate the package from CI and keep it **outside git** (it holds binaries).
One folder per release, e.g. `release-<git-hash>/`:

| Content | Notes |
|---|---|
| `backend/storebilling-service-<git-hash>.jar` | From the clean-checkout CI build |
| `frontend/` | The whole contents of `frontend/dist/frontend/browser/` (or one archive of it) |
| `db/` | A copy of every SQL script that goes with this release (reference for the DBA; needed for Mode B) |
| `checksums` | SHA-256 of the jar and of the UI archive |
| `release-notes` | Version, date, **new migrations in this release**, config/environment changes, known risks |

## 3. Prepare the build (developer)

1. Confirm the blocking items in 01 are done: credentials rotated and removed, seed-data decision
   implemented, `environment.ts` uses the relative `/api/v1`, `static/` removed (**done**).
2. On the CI agent, from a clean checkout of the release commit, build the jar with `mvn -B package`
   (JDK 25, Docker available so **all 93 tests run**) - details in 02.
3. Check the jar: no `static/` content, no `application-local.yml`.
4. Build the UI with `npm ci` and `npx ng build`; check no `.js` file contains `localhost:8080`.
5. Compute the SHA-256 checksums and fill in the release notes, **especially the list of new
   migrations** (compare the `db/migration` file list with the previous release).

## 4. Pre-deployment (operator)

1. Agree the deployment window; tell users.
2. Take an **on-demand DB backup** (mandatory if the release has new migrations). MySQL DDL is not
   transactional, so a failed migration can leave the schema half-changed and the backup is your
   way back.
3. Confirm the previous jar folder and previous UI folder are still on the server.
4. Open the release checklist (11) and the rollback owner's name.

## 5. Step 1 - DB scripts

### Mode A (default, recommended): Flyway applies them when the jar starts

1. Make sure the database user has schema rights (05) - Flyway runs `CREATE`/`ALTER`.
2. Read the release notes and note which migrations are new. For an upgrade, check what is already
   applied with a read-only query on the history table (named columns only):
   `SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank`.
   Every row must show success; if one does not, stop and involve the DBA.
3. Nothing else to run. The scripts are applied in version order during **Step 2** (backend start).
4. Never edit a migration file that has already been applied anywhere - a changed checksum makes
   Flyway refuse to start. Fixes go into a **new** version number.

### Mode B (only if policy says a DBA must run DDL by hand)

1. The DBA runs the scripts in **strict numeric version order**, one at a time, in a MySQL client
   session, stopping at the first error, from the copies in the release package `db/` folder.
2. Which scripts to run (all are in version order; V = version number):

| V | Script | Kind | Production |
|---|---|---|---|
| 1 | create_organization_and_business_type | schema | Yes |
| 2 | create_store_and_terminal | schema | Yes |
| 3 | create_security_tables (`app_user`, roles, permissions) | schema | Yes |
| 4 | create_configuration_table | schema | Yes |
| 5 | create_audit_log_table | schema | Yes |
| 6 | seed_reference_data (business types, roles incl. `SUPER_ADMIN`, permissions) | **reference** | **Yes - required**, else the app cannot create its first admin |
| 7 | seed_demo_organization_store_terminal | demo | No |
| 8 | seed_sample_configurations (e.g. a platform default currency of USD) | demo/sample | Decide - confirm with developers whether production needs its own defaults |
| 9 | create_category_table | schema | Yes |
| 10 | create_tax_tables | schema | Yes |
| 11 | create_product_table | schema | Yes |
| 12 | create_customer_table | schema | Yes |
| 13 | create_pricing_tables | schema | Yes |
| 14 | seed_phase2_permissions_and_roles | **reference** | **Yes - required** |
| 15 | seed_demo_catalog_data | demo | No |
| 16 | create_invoice_sequence_table | schema | Yes |
| 17 | add_default_price_list_to_store | schema | Yes |
| 18 | create_sale_tables | schema | Yes |
| 19 | create_payment_transaction_table | schema | Yes |
| 20 | seed_phase3_sales_permissions_and_roles | **reference** | **Yes - required** |
| 21 | create_inventory_tables | schema | Yes |
| 22 | create_purchase_receipt_tables | schema | Yes |
| 23 | create_stock_transfer_tables | schema | Yes |
| 24 | create_stock_adjustment_table | schema | Yes |
| 25 | create_stock_take_tables | schema | Yes |
| 26 | seed_phase3_inventory_permissions_and_roles | **reference** | **Yes - required** |
| 27 | seed_demo_inventory_data | demo | No |

   The schema scripts contain only table/index definitions (no data statements). The three
   permission scripts (14, 20, 26) depend only on the roles created by script 6.
   Which "reference" scripts are packaged where is the open decision in 01 section 1.2.
3. **Mode B has two consequences you must handle:**
   - Flyway will not know the scripts were run (no `flyway_schema_history` rows). Set
     `SPRING_FLYWAY_ENABLED=false` in the environment file (06), otherwise Flyway refuses to start
     on a non-empty schema without a history table.
   - Every future release's scripts must also be run by hand, in order, and tracked by the DBA.
   Because of this, Mode A is strongly preferred. Using the Flyway command-line tool instead
   would add a new tool/dependency and needs approval.
4. After running, check (read-only, named columns): the tables exist (`app_user`, `role`,
   `permission`, ...), and `SELECT code FROM role` shows `SUPER_ADMIN`.

## 6. Step 2 - Backend jar

Detailed in 06. In short:

1. Upload the jar to a new folder `/opt/storebilling/releases/<version>/`; compare its SHA-256 on the
   server with the release package value (**stop if different**).
2. Confirm the environment file `/etc/storebilling/storebilling.env` is complete for this release
   (database URL and credentials, `JWT_SECRET`, profile, `SERVER_ADDRESS=127.0.0.1`, logging, Swagger
   off, and `BOOTSTRAP_ADMIN_*` only for the very first start). Secrets are typed by a human,
   mode 600, never pasted into chat or tickets.
3. Point `/opt/storebilling/current` at the new folder and restart the service.
4. Watch the log: Flyway applying the new migrations (Mode A), the "Started ..." line, then check
   `http://127.0.0.1:8080/actuator/health` on the VM reports `UP`.
5. First-ever start only: confirm the bootstrap admin was created, log in, create named admins,
   then remove the `BOOTSTRAP_ADMIN_*` lines and restart.

## 7. Step 3 - UI chunk files

Detailed in 07. In short:

1. Create a new release folder `/var/www/storebilling/releases/<timestamp>/` and copy in the
   **complete** contents of `frontend/dist/frontend/browser/` so `index.html` sits directly in it.
2. Verify: the files are world-readable; `index.html`, `main-*.js` and `styles-*.css` exist; the
   number of files matches the build (74 at the time of writing).
3. Switch `/var/www/storebilling/current` to the new folder. No nginx restart is needed.
4. If this is the first deployment, set up nginx and TLS first (08).

## 8. Order of the three steps

| Situation | Order |
|---|---|
| First deployment | DB created (05) -> **DB scripts** (via the first jar start) -> **backend** -> **UI** -> nginx/TLS (08) |
| Upgrade, API unchanged | Backup -> backend (applies new migrations) -> UI |
| Upgrade with new/changed API | Backup -> backend first (it must stay backward compatible with the old UI for a short time) -> UI immediately after |
| UI-only change | UI only; no backup or restart needed |

## 9. Verify (details and full table in 09)

1. Service is up and `actuator/health` is `UP`, publicly and locally.
2. Login page loads over HTTPS; no browser request goes to `localhost`.
3. Login works; an API call with no token returns 401.
4. A deep link (e.g. `/pos`) survives a page refresh.
5. One real business action (sale/invoice) succeeds.
6. Only ports 80/443 are open publicly; 8080 and 3306 are closed.

## 10. Roll back (details in 09)

| Artifact | Roll back by |
|---|---|
| UI | Switch the UI `current` symlink to the previous release folder |
| Jar, **no new migrations** | Switch the jar `current` symlink back and restart |
| Jar, **new migrations applied** | Do **not** just start the old jar. Restore the pre-deployment DB backup (data written since is lost) or ship a forward fix - decide with the DBA and project owners |

## 11. Record keeping

Update the release record: version, who deployed, times, checksums, migrations applied, outcome of
the smoke tests, and where the backup is. Sign off the checklist in 11.

## 12. Quick path reference

| Item | Path |
|---|---|
| Jar release folders / active jar | `/opt/storebilling/releases/<version>/` and `/opt/storebilling/current` |
| UI release folders / active UI | `/var/www/storebilling/releases/<timestamp>/` and `/var/www/storebilling/current` |
| Environment file (secrets) | `/etc/storebilling/storebilling.env` (root, mode 600) |
| Application log | `/var/log/storebilling/StoreBillingService.log` |
| nginx site | `/etc/nginx/sites-available/storebilling` |
