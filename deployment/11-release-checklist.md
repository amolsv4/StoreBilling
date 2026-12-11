# 11 - Release checklist

Copy this page for each deployment and fill it in outside the repository (ticket or change
record). Initial/date each line. AI-assisted changes are marked as such by the committer, who
remains accountable.

**Release version (git hash):** ______  **Date/window:** ______  **Environment:** ______
**Operator:** ______  **Reviewer:** ______  **Rollback owner:** ______

## A. Before the window

- [ ] Blocking items in 01 are resolved (credentials rotated and removed, seed-data decision
      implemented, relative API URL, `static/` removed, no workstation-built jar)
- [ ] Built from a **clean checkout** in CI; **all 93 tests passed**, including the four
      Docker/Testcontainers integration tests
- [ ] Jar has no `static/` content and no `application-local.yml`; checksum recorded
- [ ] UI bundle has no `localhost:8080`; checksum recorded
- [ ] New migrations in this release listed: ______ (none / list)
- [ ] DB on-demand backup taken **before** deploying (mandatory if there are new migrations)
- [ ] Previous jar folder and previous UI folder still on the server
- [ ] Reviewer sign-off on code and configuration changes (no self-approval)

## B. During the window

- [ ] Jar uploaded; server checksum matches
- [ ] Environment file reviewed (placeholders replaced, mode 600, no secrets in tickets/chat)
- [ ] `current` jar symlink switched; service restarted; log shows migrations OK and "Started"
- [ ] UI release uploaded; `current` UI symlink switched
- [ ] nginx config tested (`nginx -t`) before any reload

## C. After deployment

- [ ] Smoke tests 1-11 in 09 passed
- [ ] Security checks in 09 passed (only 80/443 public; 8080/3306 closed)
- [ ] `BOOTSTRAP_ADMIN_*` removed after first-ever deploy; named admins created
- [ ] Monitoring/alerts green; certificate expiry date noted
- [ ] Release record updated (version, checksums, migrations, who deployed)

## D. If rolling back

- [ ] Decision made with DBA/owners (migrations applied? restore needed?) - see 09 section 3
- [ ] Smoke tests re-run after rollback; incident noted

| Role | Name | Signature / date |
|---|---|---|
| Developer | | |
| Reviewer / security | | |
| Operator | | |

*Draft prepared with AI assistance; requires human review.*
