# 02 - Build the artifacts

Build from a **clean checkout of the release commit** on a CI/build agent (not a developer
workstation). The agent needs JDK 25, Maven 3.9.x, a Node.js LTS compatible with Angular 19, and
Docker (for the integration tests).

## 1. Backend jar

1. Check out the release commit. Record the commit hash - it becomes the release version.
2. Make sure JDK 25 is the active Java (`java -version` must report 25; the build uses
   `release=25`).
3. In `storebilling-service/`, run the full build: `mvn -B package`. Do **not** exclude any
   tests. With Docker available all 93 tests should run; every one must pass.
4. The output is `storebilling-service/target/storebilling-service.jar`, an executable Spring
   Boot jar (about 67 MB at the time of writing).
5. Verify the jar contents with the `jar tf` command and check that:
   - there is **no** `BOOT-INF/classes/static/` content (the UI is deployed separately);
   - there is **no** `BOOT-INF/classes/application-local.yml` (only the `.example` template may
     appear). If it is present, the build was not done from a clean checkout - discard the jar;
   - `BOOT-INF/classes/db/migration/` contains the expected schema scripts (and, depending on
     the decision in 01 section 1.2, the reference-data scripts).
6. Compute and record the jar's SHA-256 checksum (`sha256sum` on Linux). The operator compares it
   after upload.
7. Name the stored artifact with the version, e.g. `storebilling-service-<git-sha>.jar`.

## 2. Frontend bundle

1. Confirm the production environment file uses the relative API URL (01 section 1.3).
2. In `frontend/`, install dependencies exactly as locked with `npm ci`.
3. Build with `npx ng build` (the default configuration is the production build).
4. The deployable output is **`frontend/dist/frontend/browser/`** (74 files at the time of
   writing: `index.html`, `main-*.js`, `polyfills-*.js`, `styles-*.css`, many `chunk-*.js`,
   `favicon.ico`, `images/`). The `dist/frontend` folder also holds `3rdpartylicenses.txt` and
   `prerendered-routes.json`; only the contents of `browser/` are uploaded.
5. Verify: search every `.js` file in `browser/` for `localhost` - there should be **no** match
   for `localhost:8080`. If there is, the environment file change was not applied.
6. Record the checksum of the archive you transfer, and name it with the same release version.

## 3. Hand-off

Store the jar and the UI bundle together with:

- release version (git commit hash) and build date;
- the checksums;
- the test report (surefire reports) showing all tests passed;
- a note of which database migrations are new in this release (compare `db/migration`
  and, if applicable, the reference-data scripts with the previous release).

The operator uses these in 06, 07 and 11.

*Draft prepared with AI assistance; requires human review.*
