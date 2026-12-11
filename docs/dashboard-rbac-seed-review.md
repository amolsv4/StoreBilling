# Dashboard permissions & roles — seed script for DBA review

**Status: NOT APPLIED.** Nothing in this document has been executed. It is a *review script*: a person with
database authority reads it, runs it against a copy first, checks the output, and only then runs it for real.
It is deliberately not a Flyway migration (schema/seed files are owned by the maintainers).

## Why this is needed

The new dashboard endpoints (`/api/v1/dashboard/*`) and the "Sales" screen are guarded by five new permissions.
Permissions are rows in the `permission` table, so until they exist and are granted to roles **every dashboard
endpoint answers 403 for everyone, including SUPER_ADMIN** (new permission rows are not auto-granted — the
original seed's `CROSS JOIN` ran once). The UI is safe in that state: the dashboard shows
*"No dashboard widgets are enabled for your role"*.

| Permission | What it unlocks |
|---|---|
| `DASHBOARD_VIEW` | Opens the dashboard and the Sales screen. On its own, the user sees **only their own sales**. |
| `DASHBOARD_SALES` | Everyone's sales within the user's stores: sales overview, hourly sales, sales by category, top products. |
| `DASHBOARD_INVENTORY` | Low-stock / out-of-stock / restocked alerts and the stock KPI. |
| `DASHBOARD_FINANCIAL` | Payment-method mix and the pending-payments (open bills) KPI. |
| `DASHBOARD_PROFIT` | Cost-based figures (gross profit, margin, revenue-vs-profit). No cost data exists yet, so these show labelled sample data. |

## Role matrix this script sets up

Roles stay editable afterwards in **Administration → Roles**; the matrix is only the starting point.

| Role | VIEW | SALES | INVENTORY | FINANCIAL | PROFIT | Notes |
|---|:-:|:-:|:-:|:-:|:-:|---|
| SUPER_ADMIN | ✔ | ✔ | ✔ | ✔ | ✔ | existing role |
| ADMIN | ✔ | ✔ | ✔ | ✔ | ✔ | existing role |
| **BUSINESS_OWNER** | ✔ | ✔ | ✔ | ✔ | ✔ | new; starts from ADMIN's permissions. Give the user *all-store access* for business-wide numbers. |
| STORE_MANAGER | ✔ | ✔ | ✔ | ✔ |  | existing; sees only the stores assigned to them; **no profit** |
| CASHIER | ✔ |  |  |  |  | existing; own sales only |
| SALES_USER | ✔ |  |  |  |  | existing; own sales only |
| INVENTORY_USER | ✔ |  | ✔ |  |  | existing |
| **INVENTORY_MANAGER** | ✔ |  | ✔ |  |  | new; starts from INVENTORY_USER's permissions |
| **ACCOUNTANT** | ✔ | ✔ | | ✔ | ✔ | new; starts from REPORT_USER's permissions |
| REPORT_USER | ✔ | ✔ |  |  |  | existing |

Store scoping is not part of this script: a user sees only the stores assigned to them (Users screen →
store access) unless they have all-store access. That is enforced by the API, not by these rows.

## The script

Read the comments, run it **as-is** first. It ends with `ROLLBACK` on purpose: the `SELECT`s before it show what
would exist. Change the last line to `COMMIT` only after the numbers match the expected counts.

```sql
-- =====================================================================================
-- 0. PREVIEW (read-only): what exists right now. Expect 0 dashboard permissions and 0 new roles.
-- =====================================================================================
SELECT COUNT(*) AS existing_dashboard_permissions FROM permission WHERE code LIKE 'DASHBOARD\_%';
SELECT code AS already_present_new_roles FROM role WHERE code IN ('BUSINESS_OWNER', 'INVENTORY_MANAGER', 'ACCOUNTANT');
SELECT r.code AS role_code, COUNT(rp.id) AS permission_count
FROM role r LEFT JOIN role_permission rp ON rp.role_id = r.id
GROUP BY r.code ORDER BY r.code;

START TRANSACTION;

-- =====================================================================================
-- 1. The five permissions (skips any that already exist, so re-running is harmless)
-- =====================================================================================
INSERT INTO permission (code, name, module, description, created_by, created_date, version)
SELECT v.code, v.name, 'DASHBOARD', v.description, 'SYSTEM', UTC_TIMESTAMP(6), 0
FROM (
    SELECT 'DASHBOARD_VIEW'      AS code, 'View Dashboard'      AS name, 'Open the dashboard and Sales screen (own sales only unless DASHBOARD_SALES).' AS description
    UNION ALL SELECT 'DASHBOARD_SALES',     'Dashboard Sales',     'See all cashiers'' sales within the user''s stores: charts, top products.'
    UNION ALL SELECT 'DASHBOARD_INVENTORY', 'Dashboard Inventory', 'See low-stock, out-of-stock and restock alerts.'
    UNION ALL SELECT 'DASHBOARD_FINANCIAL', 'Dashboard Financial', 'See payment-method mix and pending payments.'
    UNION ALL SELECT 'DASHBOARD_PROFIT',    'Dashboard Profit',    'See cost-based figures: gross profit and margins.'
) v
WHERE NOT EXISTS (SELECT 1 FROM permission p WHERE p.code = v.code);

-- =====================================================================================
-- 2. The three new roles (skips any that already exist)
-- =====================================================================================
INSERT INTO role (code, name, description, is_system_role, created_by, created_date, version)
SELECT v.code, v.name, v.description, TRUE, 'SYSTEM', UTC_TIMESTAMP(6), 0
FROM (
    SELECT 'BUSINESS_OWNER' AS code, 'Business Owner' AS name, 'Business-wide financial and operational view across all stores.' AS description
    UNION ALL SELECT 'INVENTORY_MANAGER', 'Inventory Manager', 'Stock levels, low-stock alerts and purchasing for assigned stores.'
    UNION ALL SELECT 'ACCOUNTANT',        'Accountant',        'Sales, payment and profit reporting; no stock or user administration.'
) v
WHERE NOT EXISTS (SELECT 1 FROM role r WHERE r.code = v.code);

-- =====================================================================================
-- 3. Start each new role from an existing, comparable role's permissions
--    (BUSINESS_OWNER <- ADMIN, INVENTORY_MANAGER <- INVENTORY_USER, ACCOUNTANT <- REPORT_USER)
-- =====================================================================================
INSERT INTO role_permission (role_id, permission_id, created_by, created_date, version)
SELECT dst_role.id, rp.permission_id, 'SYSTEM', UTC_TIMESTAMP(6), 0
FROM (
    SELECT 'ADMIN' AS from_code, 'BUSINESS_OWNER' AS to_code
    UNION ALL SELECT 'INVENTORY_USER', 'INVENTORY_MANAGER'
    UNION ALL SELECT 'REPORT_USER',    'ACCOUNTANT'
) pairing
JOIN role src_role ON src_role.code = pairing.from_code
JOIN role dst_role ON dst_role.code = pairing.to_code
JOIN role_permission rp ON rp.role_id = src_role.id
WHERE NOT EXISTS (
    SELECT 1 FROM role_permission already
    WHERE already.role_id = dst_role.id AND already.permission_id = rp.permission_id
);

-- =====================================================================================
-- 4. Grant the dashboard permissions per the matrix above (skips grants that already exist)
-- =====================================================================================
INSERT INTO role_permission (role_id, permission_id, created_by, created_date, version)
SELECT r.id, p.id, 'SYSTEM', UTC_TIMESTAMP(6), 0
FROM (
    SELECT 'SUPER_ADMIN' AS role_code, 'DASHBOARD_VIEW' AS permission_code
    UNION ALL SELECT 'SUPER_ADMIN', 'DASHBOARD_SALES'
    UNION ALL SELECT 'SUPER_ADMIN', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'SUPER_ADMIN', 'DASHBOARD_FINANCIAL'
    UNION ALL SELECT 'SUPER_ADMIN', 'DASHBOARD_PROFIT'
    UNION ALL SELECT 'ADMIN', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'ADMIN', 'DASHBOARD_SALES'
    UNION ALL SELECT 'ADMIN', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'ADMIN', 'DASHBOARD_FINANCIAL'
    UNION ALL SELECT 'ADMIN', 'DASHBOARD_PROFIT'
    UNION ALL SELECT 'BUSINESS_OWNER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'BUSINESS_OWNER', 'DASHBOARD_SALES'
    UNION ALL SELECT 'BUSINESS_OWNER', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'BUSINESS_OWNER', 'DASHBOARD_FINANCIAL'
    UNION ALL SELECT 'BUSINESS_OWNER', 'DASHBOARD_PROFIT'
    UNION ALL SELECT 'STORE_MANAGER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'STORE_MANAGER', 'DASHBOARD_SALES'
    UNION ALL SELECT 'STORE_MANAGER', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'STORE_MANAGER', 'DASHBOARD_FINANCIAL'
    UNION ALL SELECT 'CASHIER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'SALES_USER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'INVENTORY_USER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'INVENTORY_USER', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'INVENTORY_MANAGER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'INVENTORY_MANAGER', 'DASHBOARD_INVENTORY'
    UNION ALL SELECT 'ACCOUNTANT', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'ACCOUNTANT', 'DASHBOARD_SALES'
    UNION ALL SELECT 'ACCOUNTANT', 'DASHBOARD_FINANCIAL'
    UNION ALL SELECT 'ACCOUNTANT', 'DASHBOARD_PROFIT'
    UNION ALL SELECT 'REPORT_USER', 'DASHBOARD_VIEW'
    UNION ALL SELECT 'REPORT_USER', 'DASHBOARD_SALES'
) g
JOIN role r ON r.code = g.role_code
JOIN permission p ON p.code = g.permission_code
WHERE NOT EXISTS (
    SELECT 1 FROM role_permission already
    WHERE already.role_id = r.id AND already.permission_id = p.id
);

-- =====================================================================================
-- 5. VERIFY (still inside the transaction). Compare with the expected counts below.
-- =====================================================================================
SELECT COUNT(*) AS dashboard_permissions_now FROM permission WHERE code LIKE 'DASHBOARD\_%';   -- expect 5
SELECT r.code AS role_code, COUNT(rp.id) AS permission_count
FROM role r LEFT JOIN role_permission rp ON rp.role_id = r.id
GROUP BY r.code ORDER BY r.code;
-- Expected permission_count after this script (assuming the seed data is untouched):
--   SUPER_ADMIN 59 | ADMIN 59 | BUSINESS_OWNER 59 | STORE_MANAGER 37 | CASHIER 16 | SALES_USER 16
--   INVENTORY_USER 26 | INVENTORY_MANAGER 26 | ACCOUNTANT 18 | REPORT_USER 16

-- Default ending. Switch to COMMIT only after the output above is what you expect.
ROLLBACK;
-- COMMIT;
```

### Backing out

Before `COMMIT`, `ROLLBACK` undoes everything. After a commit there is no undo script here on purpose: the added
rows are the five `DASHBOARD_%` permissions, the three new roles, and the `role_permission` links for them. A DBA
removes them with the same predicates used above, on a copy first. Alternatively, simply un-assign the permissions
from roles in **Administration → Roles**, which has the same effect for users without touching the tables.

## After it is applied

1. **Sign out and in** (or refresh) — permissions are read from the server on every request, so no restart is needed.
2. `GET /api/v1/me` for an admin should now list the five `DASHBOARD_*` codes.
3. Create or edit a user, give them a role from the table, and assign their stores (or all-store access).
4. **Set the time zone** so "today" and the hourly chart follow the shop's clock: set each store's *Timezone*
   (Administration → Stores, e.g. `Asia/Kolkata`) — or the `DEFAULT_TIMEZONE` configuration for the organization.
   Stores currently default to `UTC`.
5. Optional: tune the low-stock level with the `LOW_STOCK_THRESHOLD` configuration (default 10, can be set per
   store/organization in Administration → Configuration).

## Not covered here

* **Index for dashboard speed (optional, DDL — DBA decision).** The dashboard filters sales by
  `status`, `completed_date` and `store_id`. If dashboards become slow with large volumes, a composite index on
  `sale (status, completed_date, store_id)` is the first thing to evaluate; it is not required for correctness.
* **Gross profit / margins** need a cost price per product, which the system does not record. Until that exists
  the profit widgets are clearly marked "Sample data".
* **Not yet built (no widget, no dead link):** sales returns/refunds, expenses, suppliers, shift summaries and
  a Reports module.
* **Broader tenant isolation.** The dashboard is scoped to the caller's organization and stores; the sales, store and
  terminal lists are scoped to the caller's stores; user and role administration are guarded against privilege
  escalation (a user can only grant what they hold). Isolating *organizations* from each other across the rest of the
  API (products, customers, price lists, tax, and sales/stores/terminals for an organization-bound admin) is separate,
  larger work and is not done here.
