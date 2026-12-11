# Database scripts - run order

These are **verbatim copies** of the Flyway migrations from the repository
(`storebilling-service/src/main/resources/db/migration` and `.../db/seed-dev`). File names and
contents are unchanged and **must stay unchanged**: Flyway identifies a script by its version and
checksum, so an edited copy would be rejected. The repository is the source of truth; these copies
exist so a DBA can review them or run them by hand.

## Default: you do not run these by hand

All 27 scripts are also **inside the jar**. When the jar starts, Flyway applies the missing ones
in version order, with no manual step (see `deployment/00-deployment-runbook-jar-ui-db.md`,
section 5, Mode A). Use this folder only for review, or for Mode B below.

## Mode B (only if a DBA must run DDL by hand)

Run in **strict numeric version order**, one script at a time, stopping at the first error, after
taking a DB backup (MySQL DDL cannot be rolled back). Then set `SPRING_FLYWAY_ENABLED=false` in the
environment file so Flyway does not try to run them again.

| Order | Script | Folder | Run in production? |
|---|---|---|---|
| 1 | V1__create_organization_and_business_type.sql | 1-schema | Yes |
| 2 | V2__create_store_and_terminal.sql | 1-schema | Yes |
| 3 | V3__create_security_tables.sql | 1-schema | Yes |
| 4 | V4__create_configuration_table.sql | 1-schema | Yes |
| 5 | V5__create_audit_log_table.sql | 1-schema | Yes |
| 6 | V6__seed_reference_data.sql | 2-reference-data | **Yes - required** (roles incl. `SUPER_ADMIN`, permissions, business types) |
| 7 | V7__seed_demo_organization_store_terminal.sql | 3-demo-data-NOT-FOR-PRODUCTION | No |
| 8 | V8__seed_sample_configurations.sql | 3-demo-data-NOT-FOR-PRODUCTION | **Decide** - sample config rows (e.g. default currency USD); confirm with developers |
| 9 | V9__create_category_table.sql | 1-schema | Yes |
| 10 | V10__create_tax_tables.sql | 1-schema | Yes |
| 11 | V11__create_product_table.sql | 1-schema | Yes |
| 12 | V12__create_customer_table.sql | 1-schema | Yes |
| 13 | V13__create_pricing_tables.sql | 1-schema | Yes |
| 14 | V14__seed_phase2_permissions_and_roles.sql | 2-reference-data | **Yes - required** |
| 15 | V15__seed_demo_catalog_data.sql | 3-demo-data-NOT-FOR-PRODUCTION | No |
| 16 | V16__create_invoice_sequence_table.sql | 1-schema | Yes |
| 17 | V17__add_default_price_list_to_store.sql | 1-schema | Yes |
| 18 | V18__create_sale_tables.sql | 1-schema | Yes |
| 19 | V19__create_payment_transaction_table.sql | 1-schema | Yes |
| 20 | V20__seed_phase3_sales_permissions_and_roles.sql | 2-reference-data | **Yes - required** |
| 21 | V21__create_inventory_tables.sql | 1-schema | Yes |
| 22 | V22__create_purchase_receipt_tables.sql | 1-schema | Yes |
| 23 | V23__create_stock_transfer_tables.sql | 1-schema | Yes |
| 24 | V24__create_stock_adjustment_table.sql | 1-schema | Yes |
| 25 | V25__create_stock_take_tables.sql | 1-schema | Yes |
| 26 | V26__seed_phase3_inventory_permissions_and_roles.sql | 2-reference-data | **Yes - required** |
| 27 | V27__seed_demo_inventory_data.sql | 3-demo-data-NOT-FOR-PRODUCTION | No |

Notes:

- The application cannot create its first admin unless script 6 has been applied.
- The scripts are not idempotent: do not run one twice.
- The "Run in production?" column reflects the open decision in
  `deployment/01-prerequisites-and-decisions.md` section 1.2; confirm it with the project owners.
- The database must be created as `utf8mb4` first (see `deployment/05-database-setup.md`).
