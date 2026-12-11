# POS Project Documentation

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

This folder is the technical handover package for the StoreBilling POS application (Spring Boot + Angular 19 + MySQL). It was generated from the actual source code, not from generic templates.

## Contents

| Document | What it contains | Primary audience |
|---|---|---|
| POS_Application_Technical_Documentation.xlsx | 21 sheets (contents + 20): overview, modules, requirements, development and production procedures, database, API, build/release, security, troubleshooting, gaps, checklists, file locations. | Everyone; filter and search here first. |
| POS_Development_Guide.md | Developer handover: set up, run, configure, debug, workflow, troubleshooting. | New and existing developers. |
| POS_Production_Deployment_Guide.md | Production manual: server, database, backend, frontend, TLS, service management, backups, rollback, validation. | Deployment engineers and operators. |
| POS_Application_Architecture.md | Modules, layers, security model, concurrency design, routes, flows, deployment architecture. | Developers, technical leads. |
| POS_API_Documentation.md | All 113 endpoints with permissions, parameters, bodies, UI callers, DTOs, contract mismatches. | Developers, integrators, testers. |
| POS_Database_Documentation.md | 34 tables with columns and keys, migrations, initial data, backup / restore, upgrade process. | Developers, DBAs. |
| POS_Deployment_Checklist.md | Tick-box production checklist with verification and sign-off. | Operators, release managers. |

## How to use it

- **New developer:** read the Architecture overview, then follow the Development Guide from section 3; keep the API and Database documents open while coding.
- **Deployment engineer:** read section 1 of the Production Deployment Guide (blockers) first, then follow sections 4-7 in order, validate with section 13, and use the Deployment Checklist.
- **Tech lead / owner:** workbook sheets 17 (gaps) and 14 (security) hold the prioritised work list; sheet 02 shows module status.

## Conventions

- **Existing** = defined in the source code. **Observed** = seen on the first test deployment. **Proposed** = recommendation not in source. **TO BE CONFIRMED** = unknown.
- Placeholders in angle brackets (`<repo-root>`, `<your.domain>`, `<app-db-user>`) are never real values. No passwords, tokens, keys, server addresses or host names are included; secret-looking values in the repository are cited by file and line only.
- Commands that commit, merge, push, rebase, delete data or restore databases are described in prose or as **review-only** SQL for a human; no scripts are provided.

## How the package was produced and what was verified

- Endpoints (113), request DTOs (119 records), tables (34), indexes (50), migrations (27) and Angular routes / service calls were extracted from the source files by a throw-away script and cross-checked: every Angular service call matches a backend endpoint; one backend endpoint has no client method.
- A clean build of commit `14a9c36` and a first test deployment informed the Observed items.
- **Not verified:** the four Docker-based integration tests, behaviour under load, the Excel workbook's appearance in Excel (it was validated structurally with two readers), and everything marked TO BE CONFIRMED. Backend and frontend findings in sheet 17 come from a code review and were not re-verified one by one.
- Application source code was not modified by this work.

## Known blockers at the time of writing

- Security / multi-tenancy: Organization isolation missing for most master data; ADMIN bypasses store scoping across organizations
- Security / secrets: Credential-looking values committed in application.yml (lines 24-25, 76)
- Deployment / data: Production start-up blocked: reference data (roles, permissions, business types) only loads under the `local` profile; bootstrap admin needs the SUPER_ADMIN role
- POS / Payments (frontend): Checkout cannot complete: payments list is a Page in the API but typed as an array in the UI

## Keeping it current

The documents describe the code at one point in time (uncommitted working tree included). Regenerate or review them after significant changes, and update the stale statements in `ONBOARDING.md` and `README.md` (listed in workbook sheet 17), which this package does not edit.
