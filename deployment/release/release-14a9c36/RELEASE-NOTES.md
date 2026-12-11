# Release notes - release-14a9c36 (DRAFT)

> **Status: DRAFT / not approved for production.** Prepared with AI assistance on 2026-10-15; a
> human must review, test on staging, and sign off (see `deployment/11-release-checklist.md`).
> An accountable human must also commit the source change listed under "Provenance".

## Provenance (how these files were produced)

| Artifact | Built from | Notes |
|---|---|---|
| Backend jar | **Clean `git archive` of commit `14a9c36`** (branch `Develop`, "Initial StoreBilling project setup"), JDK Amazon Corretto 25.0.4, Maven | Built in an empty scratch folder so gitignored local files cannot enter the jar |
| Frontend files | Working tree = commit `14a9c36` **plus one uncommitted change**, built with `ng build` (production) | See below |
| DB scripts | Verbatim copies from `storebilling-service/src/main/resources/db/` at commit `14a9c36` | Verified byte-identical to the sources |
| Config templates | Drafted from deployment docs 06 and 08 | Placeholders only |

**Uncommitted source change included in the frontend build:**
`frontend/src/environments/environment.ts` - production `apiBaseUrl` changed from
`http://localhost:8080/api/v1` to the relative `/api/v1`. It must be committed so the build is
reproducible from source. The development environment file is unchanged (`ng serve` still calls
`localhost:8080`).

## Verification done on 2026-10-15

- Jar: no `BOOT-INF/classes/static/` entries; no `application-local.yml` (only the `.example`
  template); contains all 19 `db/migration` and 8 `db/seed-dev` scripts.
- Frontend: 74 files; **no** `localhost:8080` in any `.js` file; the relative `/api/v1` is present.
- DB scripts and frontend files: byte-for-byte identical to their sources.
- Backend tests: **89 unit tests passed, 0 failures.**

## NOT verified - read before going live

- **4 integration tests did not run** (`AuthEndToEndIntegrationTest`,
  `ConfigurationResolutionIntegrationTest`, `FlywayMigrationIntegrationTest`,
  `RepositoryIntegrationTest`): they need Docker, which was unavailable. The release pipeline must
  run all 93 tests on an agent with Docker before approval.
- Nothing has been run against a real database, server, or browser.
- Flyway has not been exercised against an empty MySQL 8.4 database by this build.

## Known blockers (details in `deployment/01-prerequisites-and-decisions.md`)

1. **Production profile cannot start as the code stands:** the `SUPER_ADMIN` role and permissions
   are in `db/seed-dev`, which only the `local` profile loads. Decide and implement the
   reference-data split (or deploy to staging with the `local` profile).
2. **Credential-looking values** exist in comments in `application.yml` (lines 24-25, 76) and in git
   history: rotate, never reuse, remove the lines.
3. The same jar contains the demo seed scripts (`db/seed-dev`) - they only run under the `local`
   profile.

## Database changes in this release

First deployment: **all 27 scripts are new.** See `db/RUN-ORDER.md`. Flyway applies them automatically
at first start (Mode A).

## Contents

| Path | What |
|---|---|
| `backend/storebilling-service.jar.jar` | Executable Spring Boot jar (about 66 MB). Originally `storebilling-service-14a9c36.jar`; renamed locally with a double extension - content verified unchanged (same SHA-256). Must be named `storebilling-service.jar` on the server. |
| `frontend/` | Complete production UI (74 files) - deploy all of it, never a subset |
| `db/` | The 27 SQL scripts in three folders, plus `RUN-ORDER.md` |
| `config/` | `storebilling.env.template`, `storebilling.service`, `nginx-storebilling.conf` (HTTP test), `nginx-storebilling-https.conf` - placeholders only, written for the test layout (user `ubuntu`, `/home/ubuntu/retailpos/StoreBilling/`, MySQL on the same VM, Flyway off) |
| `checksums.sha256` | SHA-256 of every file in this package (verify after any copy/transfer) |

## Do not

- Do not deploy the older jar under `storebilling-service/target/` - it contains an old UI copy and
  a developer-local config file.
- Do not edit any `.sql` file in `db/`.
- Do not commit this package's binaries to git (see `README.md` in this folder).
