# POS Development Guide

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

## 1. Who this is for

A developer joining the project. Following sections 3-5 you can run the whole application locally. Related: [Architecture](POS_Application_Architecture.md), [API](POS_API_Documentation.md), [Database](POS_Database_Documentation.md), workbook sheets 03-06, 15, 17, 18.
> Commands that would commit, merge, push or rebase code, delete data, or restore a database are intentionally described in prose or as review-only SQL: those actions are performed by a person under the team's policy.

## 2. The application in one page

StoreBilling is a configuration-driven retail POS: a Spring Boot REST API (Java 25, MySQL 8.4, Flyway, JWT) and an Angular 19 web client. 27 controllers expose 113 endpoints under `/api/v1`; 34 tables; roles and permissions control every call. The admin area (`/dashboard`, `/sales`, `/admin/*`) and the cashier area (`/pos/*`) are separate layouts. Status: phases 1-3 plus a role-based dashboard are built; returns, refunds, shifts, suppliers, expenses and reports do not exist yet (see section 12).

## 3. Prerequisites

| Item | Development requirement | Notes |
|---|---|---|
| OS | Windows 10/11 (current development machine). Linux or macOS expected to work: TO BE CONFIRMED. | ONBOARDING section 8; first test deployment |
| RAM | 8 GB or more recommended (TO BE CONFIRMED): JDK + Angular dev server + MySQL + IDE. | Re-size after load testing. Do not run the app and MySQL on a 1 GB server. |
| CPU | 4 cores recommended (TO BE CONFIRMED). | Observed on the test server |
| Disk space | 10 GB free (repository, node_modules, Maven cache, MySQL data). | target/storebilling-service.jar size; application.yml logging.file.name |
| JDK | Amazon Corretto 25 (pom maven.compiler.release=25). | The build fails on older JDKs (UnsupportedClassVersionError / invalid release). |
| Maven | 3.9.x (wrapper pins 3.9.9; 3.9.15 verified). | If ./mvnw fails to unpack its distribution (permission error), use a system Maven 3.9.x. |
| Node.js | 20.x LTS (v20.19.3 verified). Angular 19 also supports 22.x: TO BE CONFIRMED against the Angular compatibility table. | ng version |
| npm | 10.8.2 (verified). | Use npm ci in CI for reproducible installs (package-lock.json is present). |
| Angular CLI | 19.2.27 (project devDependency; run with npx ng or npm scripts). | A global install is optional. |
| MySQL | 8.4 LTS (docker-compose mysql:8.4, or a local server). | Create the schema as utf8mb4. |
| Docker | Optional: docker-compose MySQL/Adminer. Required to run the 4 Testcontainers integration tests. | Without Docker those 4 tests fail with 'Could not find a valid Docker environment'. |
| Application server | Embedded Tomcat inside the Spring Boot jar - no external application server. | pom.xml spring-boot-starter-web |
| Web server for the UI | Angular dev server (ng serve). | Path routing needs a try_files fallback to index.html. |
| Ports | 8080 backend, 4200 ng serve, 3306 MySQL, 8081 Adminer. | Never publish 3306 or 8080 to the internet. |
| Firewall | Not required for local use. | Both layers must allow 80/443. |
| Outbound access | Maven Central, npm registry, Docker Hub, fonts.googleapis.com (browser). | Consider self-hosting fonts. |
| Browser | Current Chrome, Edge or Firefox. Chrome is required for ng test (Karma). | package.json karma-chrome-launcher |

## 4. Environment setup from scratch

#### Step 1 - Install Git

Needed to check out the source. Commits, merges, pushes and rebases are done by a human developer under the team's branching policy (sheet 09); no such commands are listed in this documentation.

**Command**

```text
git --version
```

**Expected result:** A Git version is printed.

**If it fails:** Command not found: install Git and open a new terminal.

#### Step 2 - Install JDK 25

Install Amazon Corretto 25 and make it the JDK Maven uses. The pom compiles with release 25.

**Command**

```text
java -version
PowerShell: $env:JAVA_HOME
```

**File / location:** Environment variables JAVA_HOME and PATH

**Expected result:** Version 25 is reported and JAVA_HOME points at the Corretto 25 folder.

**If it fails:** `java -version` may still show another JDK (for example 17) if it is earlier on PATH. Maven uses JAVA_HOME, so set JAVA_HOME and put its bin folder first on PATH. Error 'invalid target release: 25' = wrong JDK.

#### Step 3 - Install Maven (optional if you use the wrapper)

Maven 3.9.x. The repository includes a wrapper (mvnw) pinned to 3.9.9.

**Command**

```text
mvn -v
```

**File / location:** <repo-root>/storebilling-service/.mvn/wrapper/maven-wrapper.properties

**Expected result:** Maven 3.9.x is reported and its 'Java version' line is 25.

**If it fails:** On one developer machine ./mvnw failed with a permission error while moving the downloaded distribution into .m2/wrapper/dists; the system Maven worked. Environment-specific, not a project defect.

#### Step 4 - Install Node.js and npm

Node.js 20.x LTS (v20.19.3 verified) with npm 10.x. Angular 19 also lists Node 22: TO BE CONFIRMED.

**Command**

```text
node -v
npm -v
```

**Expected result:** Node 20.x and npm 10.x.

**If it fails:** Use a version manager (nvm, fnm) if several Node versions are installed.

#### Step 5 - Angular CLI

The CLI is a project devDependency (19.2.27); a global install is optional. Run it with npx ng.

**Command**

```text
cd <repo-root>/frontend
npm install
npx ng version
```

**File / location:** <repo-root>/frontend/package.json

**Expected result:** Angular CLI 19.2.x and Angular 19.2.x are printed.

**If it fails:** npm peer-dependency errors: check the Node version first; do not mix global and local CLI major versions.

#### Step 6 - Install MySQL 8.4

Option A: a local MySQL 8.4 server (Windows service or package). Option B: Docker with the repository's compose file (MySQL 8.4 + Adminer). Compose reads MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD from your own local .env (never committed).

**Command**

```text
mysql --version
Option B: docker-compose up -d mysql
```

**File / location:** <repo-root>/docker-compose.yml

**Expected result:** MySQL listens on 3306.

**If it fails:** Port 3306 busy: another MySQL service is already running; stop it or change the host port mapping. Adminer (if started) is on 8081.

#### Step 7 - Check out the source

Clone the repository. Repository URL: TO BE CONFIRMED.

**Command**

```text
git clone <repo-url> <repo-root>
```

**File / location:** <repo-root>

**Expected result:** Folders storebilling-service, frontend, docs, deployment and files docker-compose.yml, README.md, ONBOARDING.md exist.

**If it fails:** Authentication failure: use the credentials your team issues; never paste tokens into chat.

#### Step 8 - Review the folder structure

See sheet 01 (Source code structure) and POS_Application_Architecture.md.

**File / location:** <repo-root>

**Expected result:** You can locate controllers (com.retailpos/*/controller), migrations (db/migration, db/seed-dev) and Angular features (frontend/src/app/features).

#### Step 9 - Create the database (REVIEW-ONLY SQL)

Run once by the developer in MySQL Shell or Workbench. With Docker, MYSQL_DATABASE creates it for you. Tables are never created by hand: Flyway creates them.

**Command**

```text
-- REVIEW ONLY
CREATE DATABASE IF NOT EXISTS storebilling CHARACTER SET utf8mb4;
```

**File / location:** ONBOARDING.md section 8.1

**Expected result:** `SHOW DATABASES;` lists storebilling.

**If it fails:** Access denied: use an account with CREATE privilege.

#### Step 10 - Create the application database user (REVIEW-ONLY SQL)

A least-privilege account. DELETE is required: the application hard-deletes link rows and draft documents. Flyway needs CREATE, ALTER, INDEX and REFERENCES.

**Command**

```text
-- REVIEW ONLY; type the password yourself
CREATE USER '<app-db-user>'@'localhost' IDENTIFIED BY '<password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON storebilling.* TO '<app-db-user>'@'localhost';
```

**File / location:** MySQL server

**Expected result:** The account can log in and see the storebilling schema.

**If it fails:** Never reuse real production credentials locally and never commit them.

#### Step 11 - Set environment variables

The backend reads credentials only from the environment. Set them in your shell or in the IDE run configuration. Required: DB_USERNAME, DB_PASSWORD, JWT_SECRET (at least 32 bytes), BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_PASSWORD. Optional: BOOTSTRAP_ADMIN_EMAIL, JWT_EXPIRATION_MS.

**Command**

```text
PowerShell:
$env:DB_USERNAME = "<app-db-user>"
$env:DB_PASSWORD = "<your-local-password>"
$env:JWT_SECRET = "<random-32+-bytes>"
$env:BOOTSTRAP_ADMIN_USERNAME = "<first-admin>"
$env:BOOTSTRAP_ADMIN_PASSWORD = "<admin-password>"
```

**File / location:** application.yml (spring.datasource.*, jwt.secret); SuperAdminBootstrapRunner

**Expected result:** The application starts and creates the first SUPER_ADMIN.

**If it fails:** A missing variable leaves the literal text ${DB_USERNAME} and MySQL answers 'Access denied'. JWT_SECRET under 32 bytes makes start-up fail on purpose. Do not commit .env.

#### Step 12 - Optional local override file

Instead of exporting variables you may copy the template to the gitignored application-local.yml. The placeholders inside still read the same environment variables.

**Command**

```text
Copy-Item <repo-root>/storebilling-service/src/main/resources/application-local.yml.example <repo-root>/storebilling-service/src/main/resources/application-local.yml
```

**File / location:** <repo-root>/storebilling-service/src/main/resources/application-local.yml(.example)

**Expected result:** File exists and is ignored by git.

**If it fails:** Anything under src/main/resources is packed into a jar built in this working tree: build release jars from a clean checkout so this file never ships.

#### Step 13 - Database scripts / migrations

Flyway runs at start-up. Under the default `local` profile it applies db/migration (V1-V5, V9-V13, V16-V19, V21-V25) and db/seed-dev (V6-V8, V14-V15, V20, V26-V27: roles, permissions, demo organization and data).

**File / location:** application.yml spring.flyway.locations; db/migration; db/seed-dev

**Expected result:** Log shows 27 migrations validated or applied; table flyway_schema_history has 27 rows.

**If it fails:** If you ran the SQL scripts by hand, set SPRING_FLYWAY_ENABLED=false, or Flyway refuses a non-empty schema without a history table. Never edit an applied migration (checksum error).

#### Step 14 - Run the DBA seed for the dashboard (REVIEW-ONLY)

Dashboard permissions are not in any migration. A person with DB authority runs docs/dashboard-rbac-seed-review.md against a copy first.

**Command**

```text
(see docs/dashboard-rbac-seed-review.md)
```

**File / location:** docs/dashboard-rbac-seed-review.md

**Expected result:** GET /api/v1/me for an admin lists the five DASHBOARD_* codes; widgets appear.

**If it fails:** Until then every /dashboard/* call returns 403 and the UI says 'No dashboard widgets are enabled'.

#### Step 15 - Start the backend

From the storebilling-service folder.

**Command**

```text
cd <repo-root>/storebilling-service
mvn spring-boot:run
```

**File / location:** <repo-root>/storebilling-service/pom.xml

**Expected result:** Log: Flyway validated, Hibernate initialised, 'Started StoreBillingServiceApplication', Tomcat on port 8080, 'Bootstrapped initial SUPER_ADMIN user' on first run.

**If it fails:** See sheet 15 for Access denied, SUPER_ADMIN role not found, port in use, Communications link failure.

#### Step 16 - Verify the backend

Health endpoint is public; Swagger UI is public in every profile.

**Command**

```text
curl http://localhost:8080/actuator/health
```

**File / location:** SecurityConfig permitAll list

**Expected result:** {"status":"UP"}. Swagger UI at http://localhost:8080/swagger-ui.html.

**If it fails:** Connection refused: the app is still starting or failed - read the log.

#### Step 17 - Install frontend dependencies

**Command**

```text
cd <repo-root>/frontend
npm install
```

**File / location:** <repo-root>/frontend/package.json

**Expected result:** node_modules created, no errors.

**If it fails:** EACCES / network errors: check proxy and registry access.

#### Step 18 - Check the API URL

The development build calls the backend directly.

**File / location:** <repo-root>/frontend/src/environments/environment.development.ts

**Expected result:** apiBaseUrl is http://localhost:8080/api/v1.

**If it fails:** If the backend uses another port change this value and add the UI origin to app.cors.allowed-origins.

#### Step 19 - Start the frontend

`npm start` runs `ng serve` with the development configuration (default).

**Command**

```text
cd <repo-root>/frontend
npm start
```

**File / location:** angular.json serve.defaultConfiguration=development

**Expected result:** Compiles and serves http://localhost:4200 with live reload.

**If it fails:** Port 4200 busy: `npx ng serve --port 4300`, then set APP_CORS_ALLOWED_ORIGINS=http://localhost:4300 for the backend.

#### Step 20 - Open the application

Sign in with the BOOTSTRAP_ADMIN credentials.

**Command**

```text
(browser) http://localhost:4200
```

**Expected result:** Login succeeds and the shell opens. The dashboard shows no widgets until the DASHBOARD_* seed is applied.

**If it fails:** Login fails with 401: check credentials and that the bootstrap admin was created (log line).

#### Step 21 - Debug the backend

Run the main class in the IDE (JDK 25, working dir storebilling-service) or attach a debugger to a Maven run.

**Command**

```text
mvn spring-boot:run -Dspring-boot.run.jvmArguments="-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005"
```

**File / location:** IDE run configuration

**Expected result:** IDE attaches on port 5005.

**If it fails:** Breakpoints ignored: confirm the IDE project uses JDK 25 and Lombok / MapStruct annotation processing is enabled.

#### Step 22 - Debug the frontend

The development configuration builds source maps; use the browser DevTools Sources tab.

**File / location:** angular.json build.configurations.development

**Expected result:** TypeScript sources are visible and breakable.

#### Step 23 - Log file locations

Backend writes the console and logs/StoreBillingService.log relative to the working directory (so storebilling-service/logs/ when started from that folder), rolling at 10 MB. Level DEBUG for com.retailpos under `local`.

**Command**

```text
Get-Content <repo-root>/storebilling-service/logs/StoreBillingService.log -Tail 100
```

**File / location:** application.yml logging.file.name

**Expected result:** Recent log lines are printed.

**If it fails:** Missing file: the app was started from another working directory.

#### Step 24 - Run the tests

Backend unit tests run anywhere; 4 Testcontainers integration tests need Docker. Frontend: Karma with Chrome.

**Command**

```text
cd <repo-root>/storebilling-service
mvn test
cd <repo-root>/frontend
npx ng test --watch=false --browsers=ChromeHeadless
```

**File / location:** src/test; *.spec.ts

**Expected result:** Backend unit tests pass (not re-run for this document: the clean build of commit 14a9c36 ran 89 unit tests green with the 4 Docker tests excluded; the working tree now holds about 165 @Test methods). Frontend: 39 cases in 7 spec files (counted, not run).

**If it fails:** 'Could not find a valid Docker environment' = Docker not running (affects only AuthEndToEnd, ConfigurationResolution, FlywayMigration and Repository integration tests).

## 5. Running the application

### 5.1 Backend

#### Build the backend

Compile, run tests and package the executable jar.

```text
cd <repo-root>/storebilling-service
mvn -B package
```

**Expected result:** target/storebilling-service.jar (about 66 MB) and BUILD SUCCESS.

**Notes:** Without Docker add: -Dtest='!AuthEndToEndIntegrationTest,!ConfigurationResolutionIntegrationTest,!FlywayMigrationIntegrationTest,!RepositoryIntegrationTest' -Dsurefire.failIfNoSpecifiedTests=false (those 4 tests then stay unverified). A clean rebuild means removing the target folder or running the Maven clean goal - a human choice; if you do, run clean and spring-boot:run in ONE Maven invocation to avoid a known timing issue seen on one Windows machine.

#### Run with Maven

Start Spring Boot from sources.

```text
cd <repo-root>/storebilling-service
mvn spring-boot:run
```

**URL / port:** http://localhost:8080

**Expected result:** Application started, Flyway done.

**Notes:** Equivalent: ./mvnw spring-boot:run where the wrapper works.

#### Run from the IDE

Run configuration: main class com.retailpos.StoreBillingServiceApplication, working directory storebilling-service, JDK 25, environment variables DB_USERNAME, DB_PASSWORD, JWT_SECRET, BOOTSTRAP_ADMIN_*.

```text
(IDE)
```

**URL / port:** http://localhost:8080

**Expected result:** Same as the Maven run.

**Notes:** Enable annotation processing for Lombok and MapStruct.

#### Run the packaged jar

Run the jar produced by the build with the same environment variables.

```text
java -jar target/storebilling-service.jar
```

**URL / port:** http://localhost:8080

**Expected result:** Same as the Maven run.

**Notes:** Default profile is `local` (demo data, DEBUG). Override with SPRING_PROFILES_ACTIVE.

#### Required application properties

DB_USERNAME, DB_PASSWORD, JWT_SECRET (>= 32 bytes) are mandatory. BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD are mandatory while no SUPER_ADMIN exists.

**Expected result:** Start-up fails fast with an explicit message if a mandatory value is missing.

**Notes:** See sheet 06 for every property.

#### Database connection

Default URL jdbc:mysql://localhost:3306/storebilling?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC. Override with SPRING_DATASOURCE_URL.

**URL / port:** localhost:3306

**Expected result:** Hibernate connects and validates the schema.

**Notes:** 'Communications link failure' = MySQL not reachable or too slow to answer.

#### Port configuration

server.port=8080. Override with SERVER_PORT.

**URL / port:** 8080

**Expected result:** Tomcat started on port 8080.

**Notes:** If you change it, update environment.development.ts and the CORS origin list.

#### Verify API availability

Health, Swagger and an unauthenticated call.

```text
curl http://localhost:8080/actuator/health
curl -i http://localhost:8080/api/v1/me
```

**URL / port:** 8080

**Expected result:** Health UP; /api/v1/me answers 401 without a token.

**Notes:** Swagger UI: http://localhost:8080/swagger-ui.html; OpenAPI JSON: /v3/api-docs.

### 5.2 Frontend

#### Install dependencies

```text
cd <repo-root>/frontend
npm install
```

**Expected result:** node_modules present.

#### Angular development server

Development configuration is the default for serve. Uses environment.development.ts.

```text
npm start   (same as: npx ng serve)
```

**URL / port:** http://localhost:4200

**Expected result:** Compiled successfully; browser opens the login page.

**Notes:** `npx ng serve --configuration production` uses the relative /api/v1 URL, which has no backend on port 4200 - every API call fails.

#### Angular build

Production is the default build configuration (hashed file names, budgets). Output: dist/frontend/browser.

```text
npm run build
npx ng build --configuration development
```

**Expected result:** Build completes; 74 files in dist/frontend/browser (at documentation time).

**Notes:** Budgets: initial bundle warn 750 kB / error 1.5 MB; component styles warn 4 kB / error 8 kB (recent-transactions and login styles exceed the warning).

#### Environment configuration

environment.ts (production) is replaced by environment.development.ts in the development configuration (fileReplacements).

**Expected result:** Dev build calls localhost:8080; production build calls /api/v1.

**Notes:** Never put secrets in environment files; they are shipped to browsers.

#### API endpoint configuration

apiBaseUrl in the two environment files. Production relies on a reverse proxy mapping /api/ to the backend.

**Expected result:** Requests in the browser Network tab target the expected base URL.

**Notes:** A production bundle that still contains localhost:8080 means the build used the old environment.ts.

#### Browser access

Open the dev server URL, sign in, use the sidebar (admin screens) or /pos for cashier screens.

```text
(browser)
```

**URL / port:** http://localhost:4200

**Expected result:** Login page, then shell/dashboard.

**Notes:** Routes: /login, /dashboard, /sales, /pos/session, /pos/sale, /pos/held-bills, /admin/* (sheet 02).

#### Debugging and troubleshooting

DevTools network and console; check the 401 handling (token expiry 30 minutes); CORS errors mean the UI origin is not in app.cors.allowed-origins.

**Notes:** NG0200 circular-dependency errors that appear only on hard refresh are runtime DI problems the compiler cannot catch - test with a hard refresh.

## 6. Development configuration

No real secrets appear below. Environment variables override YAML values through Spring Boot's relaxed binding (for example `SPRING_DATASOURCE_URL`).

| Area | File | Key | Purpose | Development value / example | Required |
|---|---|---|---|---|---|
| Spring profile | storebilling-service/src/main/resources/application.yml | spring.profiles.active | Active profile. Default `local` activates the second YAML document: Flyway also scans db/seed-dev and com.retailpos logs at DEBUG. | local (default). Override: SPRING_PROFILES_ACTIVE | Yes (default present) |
| Application | application.yml | spring.application.name | Application name. | storebilling-service | No |
| Database | application.yml | spring.datasource.url | JDBC URL. | jdbc:mysql://localhost:3306/storebilling?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC (override: SPRING_DATASOURCE_URL) | Yes |
| Database | application.yml | spring.datasource.username | DB login. | ${DB_USERNAME} - set <app-db-user> in the environment | Yes |
| Database | application.yml | spring.datasource.password | DB password. | ${DB_PASSWORD} - set in the environment, never in a file | Yes |
| Database | application.yml | spring.datasource.driver-class-name | MySQL Connector/J driver. | com.mysql.cj.jdbc.Driver | No |
| JPA | application.yml | spring.jpa.hibernate.ddl-auto | Hibernate only validates the schema; Flyway owns DDL. | validate | Yes |
| JPA | application.yml | spring.jpa.open-in-view | Disable open-session-in-view. | false | No |
| JPA | application.yml | spring.jpa.properties.hibernate.jdbc.time_zone | Store timestamps as UTC. | UTC | Yes |
| Flyway | application.yml | spring.flyway.enabled / locations / baseline-on-migrate | Run migrations at start-up. Base location classpath:db/migration; the `local` profile adds classpath:db/seed-dev. baseline-on-migrate=false. | enabled=true; override SPRING_FLYWAY_ENABLED=false when scripts were run by hand | Yes |
| Cache | application.yml | spring.cache.type | In-memory cache for configuration resolution (ConcurrentMapCacheManager in CacheConfig). | simple | No |
| JSON | application.yml | spring.jackson.datatype.datetime.write-dates-as-timestamps | Write dates as ISO strings (also set in JacksonConfig). | false | No |
| Server | application.yml | server.port | HTTP port. | 8080 (override SERVER_PORT) | No |
| Server | environment variable | SERVER_ADDRESS | Bind address (standard Spring Boot property server.address). Used in the first server deployment to bind to 127.0.0.1 behind nginx. | unset in development | No |
| Server | environment variable | SERVER_FORWARD_HEADERS_STRATEGY | Trust X-Forwarded-* from the reverse proxy. | unset in development; `framework` behind nginx | No |
| Actuator | application.yml | management.endpoints.web.exposure.include / management.endpoint.health.show-details | Expose health and info only; details when authorized. | health,info / when-authorized | No |
| API docs | application.yml | springdoc.swagger-ui.path, springdoc.swagger-ui.enabled, springdoc.api-docs.path, springdoc.api-docs.enabled | Swagger UI and OpenAPI JSON. SecurityConfig makes them public. | /swagger-ui.html, true, /v3/api-docs, true (disable in production) | No |
| Security / JWT | application.yml (JwtProperties, prefix jwt) | jwt.secret | HMAC signing secret. Application refuses to start if blank or under 32 bytes. | ${JWT_SECRET} - random value of at least 32 bytes | Yes |
| Security / JWT | application.yml | jwt.expiration-ms | Token lifetime. | ${JWT_EXPIRATION_MS:1800000} (30 minutes) | No |
| Security / JWT | application.yml | jwt.issuer | Issuer claim. | storebilling | No |
| Security | auth/SecurityConfig.java | authorizeHttpRequests | Public: /api/v1/auth/**, Swagger UI, /v3/api-docs/**, /actuator/health, /actuator/info. Everything else needs a JWT. CSRF disabled; stateless sessions. | (code) | n/a |
| Security | auth/PasswordEncoderConfig.java | BCrypt strength | Password hashing. | BCrypt, strength 12 | n/a |
| CORS | common/config/CorsConfig.java | app.cors.allowed-origins | Allowed browser origins for /api/**, credentials allowed. | http://localhost:4200 (default). Override APP_CORS_ALLOWED_ORIGINS | No |
| Bootstrap admin | user/runner/SuperAdminBootstrapRunner.java | BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_EMAIL | Create the first SUPER_ADMIN when none exists. E-mail defaults to <username>@storebilling.local. | <first-admin>, <admin-password>, <admin-email> | Yes, until a SUPER_ADMIN exists |
| Logging | application.yml | logging.level.root / logging.level.com.retailpos | Log levels. | INFO / INFO (DEBUG for com.retailpos under `local`; override LOGGING_LEVEL_COM_RETAILPOS) | No |
| Logging | application.yml | logging.file.name | Log file, relative to the working directory; Spring Boot default rolling at 10 MB. | logs/StoreBillingService.log (override LOGGING_FILE_NAME) | No |
| File upload | - | (none) | No upload feature, no multipart configuration. | Not applicable | n/a |
| E-mail / SMS | notification/service/NoOpNotificationServiceImpl.java | (none) | No provider configured; the notification service only logs and records a masked recipient. | Not applicable (stub) | n/a |
| External APIs | - | (none) | No external API client or key is configured. | Not applicable | n/a |
| Optional override file | src/main/resources/application-local.yml (gitignored; template application-local.yml.example) | spring.datasource.*, jwt.* | Developer-specific overrides loaded by the `local` profile; placeholders still read the same environment variables. | Copy of the .example template | No |
| Runtime configuration (DB) | table app_configuration; ConfigKeyDefaults.java | DEFAULT_CURRENCY, DEFAULT_TIMEZONE, LOW_STOCK_THRESHOLD, SHOW_GOLD_RATE, SHOW_BATCH | Business settings resolved TERMINAL > STORE > ORGANIZATION > BUSINESS_TYPE > GLOBAL > default. | Defaults: USD, UTC, 10, false, false | No |
| Build | storebilling-service/pom.xml | java.version, maven.compiler.release, build.finalName | Compile target and jar name. | 25, 25, storebilling-service | Yes |
| Docker (dev DB) | docker-compose.yml | MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD | Credentials for the dev MySQL container, read from your local .env. | <db-name>, <db-user>, <password>, <root-password> | Only when using Docker |
| Frontend | frontend/src/environments/environment.development.ts | apiBaseUrl, production | API base URL for `ng serve` / development builds. | http://localhost:8080/api/v1, false | Yes |
| Frontend | frontend/src/environments/environment.ts | apiBaseUrl, production | API base URL for production builds. Relative so nginx can proxy /api/ (uncommitted change at documentation time). | /api/v1, true | Yes |
| Frontend | frontend/angular.json | build.outputPath, budgets, outputHashing, defaultConfiguration | Output dist/frontend; production default configuration; serve defaults to development. | dist/frontend, budgets 750kB/1.5MB, hashing all | Yes |
| Frontend | frontend/package.json | scripts | start=ng serve, build=ng build, watch=ng build --watch --configuration development, test=ng test. | npm start / npm run build / npm test | Yes |

## 7. Database setup

Create the schema and a least-privilege user (review-only SQL in step 9 and 10), set the environment variables, and start the backend: Flyway creates the 34 tables and, under the default `local` profile, loads reference and demo data. Details, the table inventory and the migration list are in [POS_Database_Documentation.md](POS_Database_Documentation.md). Never create tables by hand and never edit an applied migration.

## 8. API documentation

[POS_API_Documentation.md](POS_API_Documentation.md) lists every endpoint with permission, parameters, body and UI caller. Live documentation: `http://localhost:8080/swagger-ui.html` while the backend runs. Tip: sign in with `POST /api/v1/auth/login`, copy the `data.token`-style value from the login response and use it as a Bearer token (see the response DTO `LoginResponse` in the API document).

## 9. Debugging

- **Backend:** run the main class `com.retailpos.StoreBillingServiceApplication` in the IDE (JDK 25, working directory `storebilling-service`, environment variables in the run configuration) or attach to a Maven run (step 21). Enable annotation processing for Lombok and MapStruct.
- **Frontend:** the development configuration emits source maps; use the browser DevTools. A hard refresh (Ctrl+Shift+R) catches dependency-injection cycles the compiler cannot see.
- **Logs:** `storebilling-service/logs/StoreBillingService.log` and the console; `com.retailpos` logs at DEBUG under the `local` profile. Logs must not contain personal data: mask it.

## 10. Developer workflow

### 10.1 Conventions to keep (Existing)

- Backend: package per domain; `entity/ repository/ dto/ service/(interface + Impl) mapper/ controller/`; DTOs are Java records; MapStruct mappers; soft delete (`active`) for master data; `ApiResponse` envelope; permission codes `<MODULE>_<ACTION>`; re-check store/terminal access on mutating endpoints with `AccessValidator` using the loaded entity.
- Frontend: per entity `core/models/<x>.model.ts`, `core/services/<x>.service.ts`, `features/admin/<x>/<x>-list.component` and a form dialog; inject `MAT_DIALOG_DATA` as a field declared before fields that read it; add routes under `ShellComponent` with `permissionGuard` and `data.permission`; add nav entries in `layout/shell/nav-items.ts`.
- Flyway: check the highest version in **both** `db/migration` and `db/seed-dev`; new permission rows go in a new script; never edit an applied script.

### 10.2 Adding a feature (recipe)

1. Model the tables in a new migration (a human authors and reviews schema scripts).  2. Entity + repository + DTO records + service interface/Impl + mapper + controller with `@PreAuthorize`.  3. Unit tests (Mockito) and, for concurrency, a Testcontainers test.  4. Angular model, service, list and dialog, route and nav item, permission checks.  5. Add the permission codes to the DBA seed / migration and to `nav-items.ts`.  6. Update documentation.

### 10.3 Testing

Backend `mvn test` (unit; 4 Docker tests); frontend `npx ng test --watch=false --browsers=ChromeHeadless` (39 cases in 7 spec files). Coverage is thin: POS, payment, interceptors, 27 of 29 services and the admin screens have no frontend tests, and several backend services have none (workbook sheet 17).

### 10.4 Git, review and release (prose only)

A developer works on a branch from `Develop`, commits with clear messages, and merges through a reviewed pull request; no self-approval; AI-assisted changes are marked and reviewed like any other. The team's exact branching and merge policy is **TO BE CONFIRMED** (see workbook sheet 09). The repository operations themselves are not scripted here.

## 11. Troubleshooting (development)

| Issue | Possible cause | Diagnostic | Solution | Verification |
|---|---|---|---|---|
| Backend does not start: SUPER_ADMIN role not found in the database | The reference-data script V6 was not applied (db/seed-dev loads only under the `local` profile). | journalctl / console: look for 'SUPER_ADMIN role not found' | Run with the default `local` profile, or have the DBA apply the reference-data scripts (V6, V14, V20, V26) before starting without it. | Log shows 'Bootstrapped initial SUPER_ADMIN user'. |
| Backend does not start: BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD must both be set | No SUPER_ADMIN exists and the variables are missing. | echo the variables (without printing the password) | Set both variables, restart; remove them afterwards. | Application starts. |
| JWT_SECRET must be at least 32 bytes | Secret missing or too short. | Check the JWT_SECRET length | Generate a random value of 32+ bytes. | Start-up passes the check. |
| Database connection failure: Access denied for user | Wrong credentials, wrong host part of the grant, or the literal text ${DB_USERNAME} (variable not exported / environment file not loaded). | mysql -h 127.0.0.1 -u <app-db-user> -p storebilling -e "SELECT 1" | Fix the variables; create the user for the host the app connects from (localhost for a local MySQL). | The mysql command works and the app starts. |
| Communications link failure / Connection attempt exceeded defined timeout; 'Unable to determine Dialect without JDBC metadata' | MySQL not reachable or too slow to answer, typically a host without enough RAM/CPU (Observed on a 1 GB host: no swap, load average 9). | free -h<br>ss -ltn \| grep 3306<br>sudo journalctl -k -b \| grep -Ei "out of memory\|oom\|killed process" | Use a host with at least 2-4 GB; add swap as a stopgap; lower JVM heap (for example -Xmx320m) and trim MySQL memory. | Service becomes healthy within minutes; no OOM kills. |
| Flyway: Found non-empty schema without schema history table | The SQL scripts were applied by hand, so Flyway has no history. | SELECT version FROM flyway_schema_history (fails if absent) | Set SPRING_FLYWAY_ENABLED=false for manual-script mode, or restore the database and let Flyway run. | Application starts. |
| Flyway: checksum mismatch / migration failed | An applied script was edited, or a script failed midway (MySQL DDL cannot roll back). | Read the first Flyway error in the log; compare script versions | Never edit applied scripts. Restore the pre-release backup or add a forward-fix script; no `repair` without DBA and owner approval. | Application starts; flyway_schema_history shows success. |
| Hibernate schema-validation error (missing table or wrong column type) | A script did not run, or the database is from another version. | Log: 'Schema-validation'; table count query (expect 34) | Apply the missing scripts in version order; match jar and database versions. | Start-up passes validation. |
| Port 8080 or 4200 already in use | Another process (older run, other project) holds the port. | netstat -ano \| findstr :8080   (Windows)<br>ss -ltnp \| grep 8080   (Linux) | Stop the other process, or use SERVER_PORT / `ng serve --port`. | Server starts on the chosen port. |
| Frontend compile or install error | Wrong Node version, corrupted node_modules, registry or proxy problem. | node -v<br>npm -v<br>npx ng version | Use Node 20 LTS; reinstall dependencies (a human removes node_modules, then npm install). | npm start compiles. |
| Maven build fails: invalid release 25 / UnsupportedClassVersionError | JAVA_HOME or PATH points at an older JDK. | mvn -v (check its Java version line)<br>java -version | Set JAVA_HOME to Corretto 25 and put it first on PATH. | mvn -v reports Java 25. |
| ./mvnw fails: permission denied moving the downloaded distribution | Environment-specific write restriction on .m2/wrapper/dists (seen on one machine). | Read the wrapper error | Use a system Maven 3.9.x. | mvn -B package works. |
| mvn package fails with 'Could not find a valid Docker environment' | The 4 Testcontainers integration tests need Docker. | docker version | Start Docker, or exclude those 4 test classes with -Dtest='!...' (they then remain unverified). | BUILD SUCCESS. |
| Incorrect API URL: the browser calls localhost:8080 from a deployed site | The bundle was built with the old production environment.ts. | Search the built .js files for localhost:8080 | Set apiBaseUrl to /api/v1 and rebuild. | Network tab shows same-origin /api/v1 calls. |
| CORS error in the browser console | UI origin is not in app.cors.allowed-origins, or UI and API are on different origins. | Browser console message; check the Origin header | Serve both through nginx on one origin, or set APP_CORS_ALLOWED_ORIGINS. | Calls succeed. |
| Authentication failure: 401 on every call after some time | JWT expired (30 minutes) or JWT_SECRET changed. | Decode expiry; check recent restarts / secret rotation | Sign in again; adjust JWT_EXPIRATION_MS if needed. | Calls return 200. |
| 403 ACCESS_DENIED on dashboard endpoints for everyone, including SUPER_ADMIN | DASHBOARD_* permissions are not in the database. | GET /api/v1/me and look for DASHBOARD_* codes | A DBA applies docs/dashboard-rbac-seed-review.md (review script). | Widgets appear. |
| 403 / save error when editing users, roles, tax groups or draft documents | The database user lacks DELETE (the application hard-deletes link rows and draft documents). | SHOW GRANTS FOR '<app-db-user>'@'localhost' | Add DELETE to the grants (DBA). | The edit succeeds. |
| Dashboard says 'No dashboard widgets are enabled for your role' | User's role lacks DASHBOARD_* permissions (or they are not seeded). | GET /api/v1/me | Seed the permissions, then assign roles. | Widgets appear. |
| Checkout payment dialog fails (spinner or error) | Known defect: GET /sales/{id}/payments returns a Page but the UI expects an array. | Browser console TypeError in payment-dialog.component.ts | Fix the Angular SaleService (unwrap content) or return a list from the API. | Payment dialog lists tenders. |
| Store form business-type dropdown is empty | Known defect: GET /business-types returns a plain list; the UI expects a page. | Network tab response shape | Fix BusinessTypeService to accept a list. | Dropdown shows GOLD, GROCERY, GENERAL. |
| Duplicate or orphan draft sales at the POS | Two quick scans before the first create completes (no busy guard). | Query sale rows with status DRAFT for the terminal | Add a busy guard in the POS screen; a human decides how to remove orphan drafts. | One draft per cart. |
| Invoice printing issue: printout contains the whole page or little information | Receipt uses window.print() with no print stylesheet and minimal content. | Browser print preview | Add an @media print layout and the missing receipt fields. | Print preview shows only the receipt. |
| Incorrect stock update (negative or unexpected quantities) | Negative stock is allowed by design; a duplicate payment or repeated action; stock take posted over live movement. | GET /api/v1/inventory-transactions?productId=<id> | Read the ledger (balance_after) to find the movement; correct with a stock adjustment or stock take. | inventory.quantity_on_hand equals the last balance_after. |
| HTTP 500 on concurrent actions (double complete, receive, deadlock) | Optimistic or pessimistic lock exceptions are not mapped to a friendly error. | Log: ObjectOptimisticLockingFailureException / deadlock | Retry the action; add lock-exception handlers in a later release. | Single success. |
| NG0200 circular dependency only on a hard refresh | A DI cycle between services is not caught by the compiler. | Browser console on hard refresh | Break the cycle (inject lazily or use Injector). | Hard refresh loads the app. |

## 12. Known issues you will meet

- **Critical** - Security / multi-tenancy: Organization isolation missing for most master data; ADMIN bypasses store scoping across organizations
- **Critical** - Security / secrets: Credential-looking values committed in application.yml (lines 24-25, 76)
- **Critical** - Deployment / data: Production start-up blocked: reference data (roles, permissions, business types) only loads under the `local` profile; bootstrap admin needs the SUPER_ADMIN role
- **Critical** - POS / Payments (frontend): Checkout cannot complete: payments list is a Page in the API but typed as an array in the UI
- **High** - Sales: Money integrity: discount larger than line amount accepted, negative unit price possible, bill discount applied after tax
- **High** - Sales: No discount authorization or limits
- **High** - Sales: Sales accept inactive or non-sale-enabled products and inactive stores/terminals/customers; a HELD sale can be completed without resuming
- **High** - Sales return: No cancel, void, return, partial return or refund; payments cannot be reversed
- **High** - Payments: No idempotency key and no over/under-payment checks; CREDIT/GIFT_CARD/WALLET create no ledger
- **High** - Auth: No brute-force protection, no revocation, no password change, spoofable audit IP
- **High** - Audit: Audit log covers login/logout only; CREATE/UPDATE/DELETE never written; no viewer
- **High** - Dashboard: DASHBOARD_* permissions exist in no migration; every dashboard endpoint is 403 until a DBA runs the review script
- **High** - Database / deployment: Runtime DB user needs DELETE (hard deletes) but earlier guidance said to add it only if needed
- **High** - Delivery: No CI pipeline and no Dockerfile; the 4 Testcontainers tests have not been shown to pass; they run only under the `local` profile
- **High** - Store management (frontend): Business-type dropdown empty: API returns a list, UI expects a page; stores cannot be created from the UI
- **High** - POS (frontend): Race: quick successive scans create duplicate or orphan draft sales
- **High** - POS (frontend): No cancel/discard cart; abandoned drafts have no screen
- **High** - POS (frontend): Receipt printing not production-ready: window.print(), no print stylesheet, thin content
- **High** - Dashboard: Aggregation loads every sale in the window into memory; filters on coalesce(completed_date, sale_date); no composite index
- **High** - Customers: Credit tender and credit limit unused: no receivable ledger, loyalty never accrued
- **High** - Testing: Frontend: 7 spec files / 39 cases; POS, payment, interceptors, 27 services and admin screens untested; no e2e or contract tests
- **High** - Testing: Backend: no tests for payment, purchase receipt, customer, price list, tax component, permission services; no cross-organization or concurrency tests; no MockMvc permission wiring tests

## 13. References

`README.md`, `ONBOARDING.md` (partly stale), `docs/dashboard-rbac-seed-review.md`, `deployment/`, and the workbook `POS_Application_Technical_Documentation.xlsx`.
