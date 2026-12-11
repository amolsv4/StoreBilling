# POS Production Deployment Checklist

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

Copy this file (or workbook sheet 19) per deployment and tick items in order. Do not tick **Final deployment approval** while any blocker in section 1 of the [Production deployment guide](POS_Production_Deployment_Guide.md) is open.

## Release record

| Field | Value |
|---|---|
| Release version / git commit |  |
| Date / window |  |
| Operator |  |
| Reviewer |  |
| Rollback owner |  |
| Jar SHA-256 |  |
| New migrations |  |
| Backup file |  |


## Production server readiness

- [ ] Server size confirmed (2 vCPU / 4 GB or more for app + MySQL on one host)  
  _Verification:_ free -h and nproc after boot
- [ ] OS updated; Java 25 installed  
  _Verification:_ java -version reports 25
- [ ] Dedicated non-login service user and directories created with correct ownership  
  _Verification:_ id storebilling; ls -ld
- [ ] Time synchronisation enabled; time zone UTC  
  _Verification:_ timedatectl

## Firewall and ports

- [ ] Cloud security rules: 80/443 open, 22 restricted, 3306 and 8080 closed  
  _Verification:_ External port scan
- [ ] Host firewall allows 80/443 and keeps SSH  
  _Verification:_ iptables -L INPUT -n --line-numbers
- [ ] Backend bound to 127.0.0.1:8080; MySQL not public  
  _Verification:_ ss -ltn

## SSL certificate

- [ ] DNS record points at the server  
  _Verification:_ nslookup <your.domain>
- [ ] Certificate issued and renewal tested  
  _Verification:_ certbot renew --dry-run

## Database backup

- [ ] Backup taken before deployment (mandatory when new migrations exist); stored off-host  
  _Verification:_ Dump file present and restorable
- [ ] Last restore drill date recorded  
  _Verification:_ Release record

## Database migration

- [ ] Migration mode chosen (Flyway at start-up, or DBA scripts with Flyway disabled) and reference data present  
  _Verification:_ SELECT code FROM role includes SUPER_ADMIN; 34 tables
- [ ] New migrations listed in the release notes and reviewed  
  _Verification:_ Release notes
- [ ] DASHBOARD_* permission script applied by a DBA (if the dashboard is in scope)  
  _Verification:_ GET /api/v1/me lists the codes
- [ ] Database user has DELETE plus schema rights; password typed by a human, not in any file in the repository  
  _Verification:_ SHOW GRANTS

## Production configuration

- [ ] Environment file created (root, mode 600) with all required variables; profile is not `local`  
  _Verification:_ sudo ls -l; no secret in tickets or chat
- [ ] JWT_SECRET is new, random, at least 32 bytes (64+ recommended)  
  _Verification:_ Not reused from any earlier environment
- [ ] Swagger and API docs disabled; logging level INFO; log path writable  
  _Verification:_ Environment variables; log file created
- [ ] Credential-looking values in application.yml rotated and removed by the owners  
  _Verification:_ Owner sign-off

## Backend deployment

- [ ] Jar built from a clean checkout; all tests passed; checksum recorded  
  _Verification:_ CI record
- [ ] Jar uploaded; checksum matches; `current` link switched  
  _Verification:_ sha256sum; ls -l /opt/storebilling/current

## Frontend deployment

- [ ] UI built with the production configuration; no localhost:8080 in the bundle  
  _Verification:_ Search .js files
- [ ] All UI files uploaded to the web root, world-readable; nginx site installed; `nginx -t` OK; reloaded  
  _Verification:_ curl -I shows the UI index.html

## Service startup

- [ ] systemd unit installed, enabled and started  
  _Verification:_ systemctl status storebilling
- [ ] Log shows 'Started' and no ERROR; first-admin message on first start  
  _Verification:_ journalctl -u storebilling

## API verification

- [ ] Health endpoint UP through nginx  
  _Verification:_ curl -i https://<your.domain>/actuator/health
- [ ] Unauthenticated API call returns 401; Swagger not reachable  
  _Verification:_ curl -i .../api/v1/me; /swagger-ui.html

## Login verification

- [ ] Admin login works; named admins created; bootstrap user deactivated; BOOTSTRAP_ADMIN_* removed  
  _Verification:_ Login test; environment file reviewed

## POS transaction testing

- [ ] Create sale, add items, pay, complete; invoice number format correct  
  _Verification:_ KNOWN DEFECT: payment dialog failure until the payments-list fix is released

## Inventory validation

- [ ] Stock reduced by the sale; ledger row exists; purchase receipt increases stock; transfer and stock take post correctly  
  _Verification:_ Inventory and ledger screens

## Invoice printing validation

- [ ] Receipt prints from the browser  
  _Verification:_ Known limitation: no print stylesheet

## Report verification

- [ ] Dashboard widgets render for the roles in scope; no report module exists  
  _Verification:_ Per role test users

## Log validation

- [ ] No unexpected errors for 30 minutes after go-live; log rotation working  
  _Verification:_ Log review

## Rollback readiness

- [ ] Previous jar and UI kept; database backup verified; rollback owner named  
  _Verification:_ Release record
- [ ] Rollback steps rehearsed (symlink switch; DB restore decision documented)  
  _Verification:_ Sheet 16

## Final deployment approval

- [ ] Release record complete (version, checksums, migrations, test results); sign-off by developer, reviewer / security and operator  
  _Verification:_ Signed checklist

## Sign-off

| Role | Name | Signature / date |
|---|---|---|
| Developer |  |  |
| Reviewer / security |  |  |
| Operator |  |  |
