# 01 - Prerequisites and blocking decisions

Resolve every item in section 1 **before** the first production deployment. Items 1.1 and 1.2
will make the deployment either unsafe or fail at startup.

## 1. Blocking items (found in the code on 2026-10-15)

### 1.1 Credential-looking values in a tracked file - rotate and remove

`storebilling-service/src/main/resources/application.yml` contains commented-out values that
look like a real database username/password (lines 24-25) and a JWT signing secret (line 76).
The file is in the initial commit, so they are in git history.

- Treat them as **compromised**: never reuse them in any environment; generate new values.
- Remove those comment lines from the file (a code change for the project owners).
- Decide with the repository owners whether history needs to be cleaned, and who has cloned
  the repository. Record the incident per your security process.
- The values are intentionally **not repeated** in this guide.

### 1.2 Seed data: a non-local deployment cannot start as the code stands

Flyway is configured so that:

- `db/migration` (schema: V1-V5, V9-V13, V16-V19, V21-V25) is always applied.
- `db/seed-dev` is applied **only under the `local` Spring profile**. It contains:
  - **Reference data the application needs**: V6 (business types, roles incl. `SUPER_ADMIN`,
    permissions) and V14, V20, V26 (additional permissions and role mappings).
  - **Demo data**: V7 (demo organization/store/terminal), V8 (sample configuration),
    V15 (demo catalog), V27 (demo inventory).

On startup `SuperAdminBootstrapRunner` creates the first admin user and looks up the
`SUPER_ADMIN` role. If V6 was never applied it throws
`SUPER_ADMIN role not found in the database` and the application **refuses to start**.

Choose one option:

| Option | What it means | Use for |
|---|---|---|
| **A (recommended for production)** | Developers move the reference-data scripts (V6, V14, V20, V26) into `db/migration` and keep only demo scripts (V7, V8, V15, V27) in `db/seed-dev`. Run production with a non-`local` profile. | Production |
| **B (quick staging/demo only)** | Run the service with `SPRING_PROFILES_ACTIVE=local`. All seed data, including the demo organization, is applied. Also activates DEBUG logging for `com.retailpos` (override with `LOGGING_LEVEL_COM_RETAILPOS=INFO`) and loads the packaged `application-local.yml`. | Demo / staging, never production |

Notes for Option A (owners of the schema files must approve and test):

- Flyway identifies migrations by version and checksum, not folder, so a database already seeded
  locally is unaffected by moving the same files.
- A production database created this way will **never** contain V7/V8/V15/V27. Do not later
  enable `db/seed-dev` on it - Flyway would see lower versions than the latest applied and
  reject them (out-of-order).
- Validate the new layout by running the full migration on an empty MySQL 8.4 database,
  including `FlywayMigrationIntegrationTest` (needs Docker, see 1.6).
- Without any demo organization, the first admin must create the organization/store/terminal
  through the application. Confirm this works end to end on staging first.

### 1.3 Frontend must call a relative API URL

`frontend/src/environments/environment.ts` (production) currently sets
`apiBaseUrl: 'http://localhost:8080/api/v1'`. Served from a server, every visitor's browser
would call **their own** localhost. Change it to the relative `/api/v1`, rebuild, and confirm
the bundle no longer contains `localhost:8080` (see 02).

### 1.4 Remove the UI copy from the backend project

`storebilling-service/src/main/resources/static/` is an untracked copy of an Angular build and is
**not** in `.gitignore`. With separate UI deployment it must not be in the backend:

- Delete the folder (a human action) and keep it out of version control.
- Otherwise it gets packed into the jar, can be committed by accident, and goes stale.
- Without the folder the backend serves no UI at all, which is the intended design here.

### 1.5 Never deploy a workstation-built jar

The jar built on a developer machine on 2026-10-12 contains `application-local.yml`, a
gitignored, developer-specific file that is picked up because it sits in `src/main/resources`.
Build release jars from a **clean checkout in CI** (so gitignored local files are absent) and
verify the contents as described in 02. Whatever that file contains must be assumed to be
inside any jar built next to it.

### 1.6 Integration tests need Docker

Four tests (`AuthEndToEndIntegrationTest`, `ConfigurationResolutionIntegrationTest`,
`FlywayMigrationIntegrationTest`, `RepositoryIntegrationTest`) use Testcontainers and fail
without a Docker environment. On 2026-10-12 they could not run on the dev machine, so they were
excluded from that build and are **unverified**. The release pipeline must run them (build
agent with Docker) before a release is approved.

## 2. Prerequisites

| Item | Requirement |
|---|---|
| Oracle Cloud | Tenancy with permission to create compartments, VCNs, Compute, MySQL HeatWave, (optionally) Vault and Load Balancer; budget/cost approval |
| Domain | A DNS name you control, e.g. `<your.domain>`, and access to create an A record |
| Admin workstation | SSH client; your public IP/CIDR for restricting SSH |
| SSH key pair | Generated by the operator. **Only the public key is uploaded to OCI.** The private key never leaves the operator's machine and is never shared |
| Build agent | JDK 25 (Corretto), Maven 3.9.x, Node.js LTS compatible with Angular 19 (check Angular's version compatibility table), Docker |
| Change window | Agreed downtime/communication for the first go-live |
| Secrets store | Password manager or OCI Vault for: DB admin credentials, app DB credentials, `JWT_SECRET`, bootstrap admin password |

## 3. Sizing - decide before creating resources

These depend on expected load and are **not** specified by the project; decide and record them:

- VM shape and CPU architecture (x86 or Arm). Corretto 25 packages exist for both; confirm
  for the chosen architecture.
- MySQL HeatWave shape, storage size, and single-instance vs high availability.
- Backup retention period.
- Expected concurrent users / terminals.

*Draft prepared with AI assistance; requires human review.*
