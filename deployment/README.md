# StoreBilling - Deployment Guide (Oracle Cloud, Ubuntu)

> **Status: DRAFT for human review.** Prepared with AI assistance (Claude). Nothing in this
> folder has been executed against any server. Deployment and infrastructure changes are
> **human-only** under the organization's AI policy - the steps below are written for a human
> operator and are deliberately explained in prose, with configuration files shown for review.
> Whoever commits or applies this guide is accountable for it and should mark it AI-assisted.

## Target architecture

UI and backend are deployed **separately**. nginx serves the Angular files and proxies `/api/`
to the Spring Boot jar, so the browser sees a single origin (no CORS needed).

```
 Browser
    |  HTTPS 443
    v
 nginx  (OCI Compute VM, Ubuntu, public subnet)
    |-- /            -> static Angular files  (/var/www/storebilling/current)
    |-- /api/        -> 127.0.0.1:8080  Spring Boot jar (systemd service, user "storebilling")
                              |  TLS 3306
                              v
                       OCI MySQL HeatWave 8.4  (private subnet)
```

## Documents (read in this order)

| # | Document | Purpose |
|---|---|---|
| 00 | [**Deployment runbook: jar, UI chunk files and DB scripts**](00-deployment-runbook-jar-ui-db.md) | **Start here.** The step-by-step order for deploying a release; links to the detailed documents below |
| 01 | [Prerequisites and blocking decisions](01-prerequisites-and-decisions.md) | **Read first.** Things that must be resolved before a production deploy |
| 02 | [Build the artifacts](02-build-artifacts.md) | Produce the backend jar and the frontend bundle from a clean checkout |
| 03 | [OCI infrastructure](03-oci-infrastructure.md) | Compartment, network, security rules, MySQL HeatWave, VM, DNS |
| 04 | [Server setup (Ubuntu)](04-server-setup-ubuntu.md) | OS hardening, firewall, Java 25, nginx, users and folders |
| 05 | [Database setup](05-database-setup.md) | Schema, application user, backups, first Flyway run |
| 06 | [Backend deployment](06-backend-deployment.md) | Jar, environment file, systemd service, first start, updates |
| 07 | [Frontend deployment](07-frontend-deployment.md) | Release folders, symlink switch, caching |
| 08 | [nginx and TLS](08-nginx-and-tls.md) | Reverse proxy, HTTPS certificate, security headers |
| 09 | [Verification and rollback](09-verification-and-rollback.md) | Smoke tests and how to go back |
| 10 | [Operations and troubleshooting](10-operations-and-troubleshooting.md) | Logs, backups, patching, secret rotation, common errors |
| 11 | [Release checklist](11-release-checklist.md) | One-page sign-off checklist for each deployment |

## Ready-made release package

[`release/release-14a9c36/`](release/release-14a9c36/README.md) holds the deployable files for the
current build: the backend jar, the complete UI, the 27 DB scripts (with run order), config
templates (environment file, systemd unit, nginx site), release notes and a checksum list. It is a
**draft** - read its `RELEASE-NOTES.md` for what is not yet verified. Do not commit its binaries
to git.

## Conventions

- Placeholders are written in angle brackets, e.g. `<your.domain>`, `<server-ip>`,
  `<app-db-user>`. **No real hostnames, IP addresses, usernames, passwords or keys appear in
  this folder, and none should ever be added.**
- Secrets (DB password, `JWT_SECRET`, bootstrap admin password) are typed in by a human on the
  server. They are never committed, pasted into chat, or sent to any AI tool.
- Facts about the project (env var names, Flyway layout, ports) were read from the code on
  2026-10-15. If the code changes, re-check the affected document.

## Roles

| Role | Responsibility |
|---|---|
| Developer | Fixes the blocking items in 01, produces the build in 02 |
| Operator | Performs 03-08 and 10 on OCI and the server |
| DBA (may be the operator) | Performs 05 |
| Reviewer / security | Signs off 01 and 11 before go-live |
