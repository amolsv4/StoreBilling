# 05 - Database setup

Performed by the DBA/operator against the MySQL HeatWave DB system created in 03. The AI
assistant that drafted this guide does not run SQL; the statements below are **review
scripts** for a human, not Flyway files, and must never be saved into the schema folders.

## 1. Check connectivity first

From the VM, confirm the DB system's private address answers on TCP 3306 using a MySQL client
(for example MySQL Shell) with the **admin** account. If it does not, re-check the OCI rules for
the DB subnet (03) - not the application.

## 2. Create the database and the application user

The Flyway migrations create their tables with `ENGINE = InnoDB` and
`DEFAULT CHARSET = utf8mb4`. Still create the database itself **explicitly as utf8mb4**, so
its default matches the tables and nothing depends on the server's default.

```sql
-- REVIEW ONLY - run by the DBA, from the admin session.
-- Placeholders in <angle brackets>; the password is typed in by a human, never stored in files.
CREATE DATABASE storebilling CHARACTER SET utf8mb4;

CREATE USER '<app-db-user>'@'<vm-private-ip>' IDENTIFIED BY '<strong-generated-password>';

-- Flyway runs on application start and creates/alters tables, so the user needs schema rights.
GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON storebilling.* TO '<app-db-user>'@'<vm-private-ip>';
-- Add DELETE only if the application needs it (policy prefers soft delete) - confirm with the
-- developers. Add CREATE VIEW / TRIGGER only if a migration uses them.
```

Notes:

- `<vm-private-ip>` is the VM's private address in the public subnet, so the user can only log in
  from the application server.
- Preview what you are about to run and run it inside a controlled session; do not run broad or
  unbounded statements.
- Hardening option for later: use two accounts - one with schema rights for migrations only and
  one with data rights for the running app. Spring Boot reads separate Flyway credentials from
  `SPRING_FLYWAY_USER` / `SPRING_FLYWAY_PASSWORD`. This needs a test on staging first.
- The DB **admin** account is used only for tasks like this one.

## 3. Take a backup before the first start

Create an on-demand backup of the (still empty) DB system and, for every later release, another
one **before** deploying a version that contains new migrations. Flyway migrations are not
rolled back automatically (see 09).

## 4. What happens on the first start

When the service first starts (06), Flyway applies the migrations in order:

- schema scripts from `db/migration` (V1-V5, V9-V13, V16-V19, V21-V25 at the time of writing);
- plus the reference-data scripts, depending on the decision in 01 section 1.2.

Expect a `flyway_schema_history` table in the database; do not edit or delete rows in it and
do not edit migration files after they have been applied anywhere - a changed checksum makes
Flyway refuse to start. Never run Flyway `repair` or `clean` on production without explicit
sign-off from the DBA and the project owners.

Then the bootstrap runner creates the first `SUPER_ADMIN` user from the environment variables
(06).

## 5. Ongoing

- Verify automated backups are succeeding (see 10) and perform a **test restore** into a
  separate DB system at least once before go-live.
- Monitor DB storage and connections.
- The application does not use the admin account, so rotating the app password only affects the
  app (see 10).

*Draft prepared with AI assistance; requires human review.*
