# POS Database Documentation

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

## 1. Overview

| Item | Value |
|---|---|
| Database | MySQL 8.4 LTS (docker-compose image `mysql:8.4`; integration tests use Testcontainers MySQL 8.4). 8.0 is untested. |
| Schema name | `storebilling` (JDBC default `jdbc:mysql://localhost:3306/storebilling?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC`) |
| Engine / charset | InnoDB, `utf8mb4` (declared on every table). Create the database itself as utf8mb4. |
| Tables | 34 (plus `flyway_schema_history` created by Flyway) |
| Views / procedures / triggers / events | None |
| Keys | `BIGINT AUTO_INCREMENT` primary keys (except `invoice_sequence`, whose PK is `store_id`); every foreign key uses the default RESTRICT (no ON DELETE / ON UPDATE rules) |
| Audit columns | `created_by`, `created_date`, `updated_by`, `updated_date`, `version` on most tables; append-only tables carry fewer |
| Time | `DATETIME(6)` stored in UTC (`hibernate.jdbc.time_zone=UTC`); `app_user.last_login_date` is `DATETIME(0)` |
| Schema management | Flyway at start-up (`spring.flyway.enabled=true`, `baseline-on-migrate=false`); Hibernate `ddl-auto=validate` |
| Access | Application user via `DB_USERNAME` / `DB_PASSWORD`; needs SELECT, INSERT, UPDATE, **DELETE**, plus CREATE, ALTER, INDEX, REFERENCES (DROP is also granted in the examples) while Flyway runs from the application |

## 2. Creating the database

All SQL in this section is **review-only**: a human runs it in a controlled session; passwords are typed by that person and never stored in files.

### Development

```sql
-- REVIEW ONLY
CREATE DATABASE IF NOT EXISTS storebilling CHARACTER SET utf8mb4;
CREATE USER '<app-db-user>'@'localhost' IDENTIFIED BY '<password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON storebilling.* TO '<app-db-user>'@'localhost';
```

Then start the backend with the default `local` profile: Flyway applies all 27 scripts (including demo data). With Docker, `MYSQL_DATABASE` creates the schema.

### Production (Proposed)

```sql
-- REVIEW ONLY, run by the DBA
CREATE DATABASE storebilling CHARACTER SET utf8mb4;
CREATE USER '<app-db-user>'@'<app-host>' IDENTIFIED BY '<strong-password-typed-by-the-dba>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON storebilling.* TO '<app-db-user>'@'<app-host>';
```

`<app-host>` is `localhost` for a MySQL on the application host. Use a separate migration account (`SPRING_FLYWAY_USER` / `SPRING_FLYWAY_PASSWORD`) if you want the runtime account without schema rights (needs a test first). The `root@localhost` account on Ubuntu normally uses socket authentication and cannot be used from remote tools; create a dedicated user instead.

## 3. Table inventory

| Table | Purpose | Primary key | Relationships | Module | Important fields |
|---|---|---|---|---|---|
| `organization` | Tenant root: the company that owns stores, users, catalog and customers. | id | - | Organization / Store set-up | code, name, legal_name, tax_registration_no, address_line1, address_line2, city, state, ... |
| `business_type` | Reference list of retail verticals (GOLD, GROCERY, GENERAL) used as a configuration scope. | id | - | Organization / Store set-up | code, name, description, is_active |
| `store` | A shop location of an organization; carries timezone, business type and default price list. | id | organization_id -> organization.id; business_type_id -> business_type.id; default_price_list_id -> price_list.id | Organization / Store set-up | organization_id, business_type_id, code, name, address_line1, address_line2, city, state, ... |
| `terminal` | A POS / MPOS / KIOSK device or counter inside a store. | id | store_id -> store.id | Organization / Store set-up | store_id, code, name, terminal_type, device_identifier, is_active |
| `app_user` | Login account (BCrypt password hash), optional organization, all-store flag, active and locked flags. | id | organization_id -> organization.id | User management | username, email, password_hash, first_name, last_name, phone, organization_id, is_all_store_access, ... |
| `role` | Named permission bundle (SUPER_ADMIN, ADMIN, STORE_MANAGER, CASHIER, ...). | id | - | Roles and permissions | code, name, description, is_system_role |
| `permission` | Atomic permission code (<MODULE>_<ACTION>) checked by @PreAuthorize. | id | - | Roles and permissions | code, name, module, description |
| `user_role` | Link: user to role (many-to-many). | id | user_id -> app_user.id; role_id -> role.id | Roles and permissions | user_id, role_id |
| `role_permission` | Link: role to permission (many-to-many). | id | role_id -> role.id; permission_id -> permission.id | Roles and permissions | role_id, permission_id |
| `user_store_access` | Link: user to the stores they may access when they do not have all-store access. | id | user_id -> app_user.id; store_id -> store.id | User management | user_id, store_id |
| `app_configuration` | Scope-resolved configuration (TERMINAL > STORE > ORGANIZATION > BUSINESS_TYPE > GLOBAL > DEFAULT). | id | - | Configuration | config_key, config_value, data_type, scope_type, scope_id, description, is_active |
| `audit_log` | Append-only audit trail; currently written for login and logout events only. | id | - | Audit | entity_name, entity_id, action, performed_by_username, details, ip_address |
| `category` | Hierarchical product category (self-referencing parent) per organization. | id | organization_id -> organization.id; parent_category_id -> category.id | Categories | organization_id, parent_category_id, code, name, description, is_active |
| `tax_component` | A single tax rate (CGST, SGST, IGST, CESS, GENERAL) with a percentage. | id | organization_id -> organization.id | Tax | organization_id, code, name, tax_type, percentage, is_active |
| `tax_group` | Bundle of tax components applied to products; flag for tax-inclusive pricing. | id | organization_id -> organization.id | Tax | organization_id, code, name, description, is_active, is_inclusive |
| `tax_group_component` | Link: tax group to its tax components. | id | tax_group_id -> tax_group.id; tax_component_id -> tax_component.id | Tax | tax_group_id, tax_component_id |
| `product` | Sellable item: SKU, barcode, category, tax group, unit of measure, sale/purchase flags. | id | organization_id -> organization.id; category_id -> category.id; tax_group_id -> tax_group.id | Products | organization_id, category_id, tax_group_id, sku, barcode, name, description, brand, ... |
| `customer` | Customer master: contact, address, credit limit and loyalty points (limit and points are not used by any logic yet). | id | organization_id -> organization.id | Customers | organization_id, code, name, mobile, email, address_line1, address_line2, city, ... |
| `price_list` | Named price list with an effective period; a store points at its default list. | id | organization_id -> organization.id | Pricing | organization_id, code, name, description, effective_from, effective_to, is_active |
| `product_price` | Base and selling price of a product within a price list (one row per list and product). | id | price_list_id -> price_list.id; product_id -> product.id | Pricing | price_list_id, product_id, base_price, selling_price, effective_from, effective_to, is_active |
| `invoice_sequence` | One row per store holding the next invoice counter (pessimistic-locked on use). | store_id | store_id -> store.id | POS / Sales | store_id, next_value |
| `sale` | Sale header: status DRAFT / HELD / COMPLETED, totals, invoice number, store, terminal, customer, cashier. | id | organization_id -> organization.id; store_id -> store.id; terminal_id -> terminal.id; customer_id -> customer.id; sold_by_user_id -> app_user.id | POS / Sales | organization_id, store_id, terminal_id, customer_id, sold_by_user_id, sale_date, status, invoice_number, ... |
| `sale_line` | Sale line with snapshotted product name, SKU, unit, price, discount and tax. | id | sale_id -> sale.id; product_id -> product.id; tax_group_id -> tax_group.id | POS / Sales | sale_id, product_id, product_name, sku, uom, quantity, unit_price, price_overridden, ... |
| `payment_transaction` | A tender recorded against a sale (split payments); status COMPLETED only. | id | sale_id -> sale.id | Payments | sale_id, payment_method, amount, reference_number, status |
| `notification_log` | Log of receipt-notification attempts with a masked recipient (provider is a stub). | id | sale_id -> sale.id | Notifications | sale_id, channel, recipient, status |
| `inventory` | Current quantity on hand per product and store. | id | product_id -> product.id; store_id -> store.id | Inventory | product_id, store_id, quantity_on_hand |
| `inventory_transaction` | Append-only stock ledger: every quantity change with the balance after it. | id | product_id -> product.id; store_id -> store.id | Inventory | product_id, store_id, transaction_type, quantity_change, balance_after, reference_type, reference_id, notes |
| `purchase_receipt` | Goods-receipt header (free-text supplier), DRAFT then RECEIVED. | id | organization_id -> organization.id; store_id -> store.id | Purchase | organization_id, store_id, supplier_name, receipt_number, receipt_date, status, total_amount |
| `purchase_receipt_line` | Goods-receipt lines: product, quantity, unit cost. | id | purchase_receipt_id -> purchase_receipt.id; product_id -> product.id | Purchase | purchase_receipt_id, product_id, quantity, unit_cost, line_total |
| `stock_transfer` | Store-to-store transfer header, DRAFT then COMPLETED. | id | organization_id -> organization.id; from_store_id -> store.id; to_store_id -> store.id | Inventory (stock transfer) | organization_id, transfer_number, from_store_id, to_store_id, transfer_date, status |
| `stock_transfer_line` | Transfer lines: product and quantity. | id | stock_transfer_id -> stock_transfer.id; product_id -> product.id | Inventory (stock transfer) | stock_transfer_id, product_id, quantity |
| `stock_adjustment` | Manual stock correction (ADJUSTMENT, DAMAGE, EXPIRY) with a mandatory reason. | id | store_id -> store.id; product_id -> product.id | Inventory | store_id, product_id, adjustment_type, quantity_change, reason |
| `stock_take` | Physical-count header, DRAFT then COMPLETED (posts variances to the ledger). | id | organization_id -> organization.id; store_id -> store.id | Inventory (stock take) | organization_id, store_id, stock_take_number, stock_take_date, status |
| `stock_take_line` | Count lines: system quantity, counted quantity and variance. | id | stock_take_id -> stock_take.id; product_id -> product.id | Inventory (stock take) | stock_take_id, product_id, system_quantity, counted_quantity, variance |

## 4. Relationships

```mermaid
erDiagram
    organization ||--o{ store : "organization_id"
    business_type ||--o{ store : "business_type_id"
    price_list ||--o{ store : "default_price_list_id"
    store ||--o{ terminal : "store_id"
    organization ||--o{ app_user : "organization_id"
    app_user ||--o{ user_role : "user_id"
    role ||--o{ user_role : "role_id"
    role ||--o{ role_permission : "role_id"
    permission ||--o{ role_permission : "permission_id"
    app_user ||--o{ user_store_access : "user_id"
    store ||--o{ user_store_access : "store_id"
    organization ||--o{ category : "organization_id"
    category ||--o{ category : "parent_category_id"
    organization ||--o{ tax_component : "organization_id"
    organization ||--o{ tax_group : "organization_id"
    tax_group ||--o{ tax_group_component : "tax_group_id"
    tax_component ||--o{ tax_group_component : "tax_component_id"
    organization ||--o{ product : "organization_id"
    category ||--o{ product : "category_id"
    tax_group ||--o{ product : "tax_group_id"
    organization ||--o{ customer : "organization_id"
    organization ||--o{ price_list : "organization_id"
    price_list ||--o{ product_price : "price_list_id"
    product ||--o{ product_price : "product_id"
    store ||--o{ invoice_sequence : "store_id"
    organization ||--o{ sale : "organization_id"
    store ||--o{ sale : "store_id"
    terminal ||--o{ sale : "terminal_id"
    customer ||--o{ sale : "customer_id"
    app_user ||--o{ sale : "sold_by_user_id"
    sale ||--o{ sale_line : "sale_id"
    product ||--o{ sale_line : "product_id"
    tax_group ||--o{ sale_line : "tax_group_id"
    sale ||--o{ payment_transaction : "sale_id"
    sale ||--o{ notification_log : "sale_id"
    product ||--o{ inventory : "product_id"
    store ||--o{ inventory : "store_id"
    product ||--o{ inventory_transaction : "product_id"
    store ||--o{ inventory_transaction : "store_id"
    organization ||--o{ purchase_receipt : "organization_id"
    store ||--o{ purchase_receipt : "store_id"
    purchase_receipt ||--o{ purchase_receipt_line : "purchase_receipt_id"
    product ||--o{ purchase_receipt_line : "product_id"
    organization ||--o{ stock_transfer : "organization_id"
    store ||--o{ stock_transfer : "from_store_id"
    store ||--o{ stock_transfer : "to_store_id"
    stock_transfer ||--o{ stock_transfer_line : "stock_transfer_id"
    product ||--o{ stock_transfer_line : "product_id"
    store ||--o{ stock_adjustment : "store_id"
    product ||--o{ stock_adjustment : "product_id"
    organization ||--o{ stock_take : "organization_id"
    store ||--o{ stock_take : "store_id"
    stock_take ||--o{ stock_take_line : "stock_take_id"
    product ||--o{ stock_take_line : "product_id"
```

## 5. Table details

### `organization`

Tenant root: the company that owns stores, users, catalog and customers.  
Module: Organization / Store set-up. Created in `V1__create_organization_and_business_type.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| legal_name | VARCHAR(200) | YES | - | - |
| tax_registration_no | VARCHAR(50) | YES | - | - |
| address_line1 | VARCHAR(150) | YES | - | - |
| address_line2 | VARCHAR(150) | YES | - | - |
| city | VARCHAR(100) | YES | - | - |
| state | VARCHAR(100) | YES | - | - |
| country | VARCHAR(100) | YES | - | - |
| postal_code | VARCHAR(20) | YES | - | - |
| contact_email | VARCHAR(150) | YES | - | - |
| contact_phone | VARCHAR(30) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Unique: `uk_organization_code` (code)

### `business_type`

Reference list of retail verticals (GOLD, GROCERY, GENERAL) used as a configuration scope.  
Module: Organization / Store set-up. Created in `V1__create_organization_and_business_type.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(100) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Unique: `uk_business_type_code` (code)

### `store`

A shop location of an organization; carries timezone, business type and default price list.  
Module: Organization / Store set-up. Created in `V2__create_store_and_terminal.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| business_type_id | BIGINT | NO | - | FK -> business_type.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| address_line1 | VARCHAR(150) | YES | - | - |
| address_line2 | VARCHAR(150) | YES | - | - |
| city | VARCHAR(100) | YES | - | - |
| state | VARCHAR(100) | YES | - | - |
| country | VARCHAR(100) | YES | - | - |
| postal_code | VARCHAR(20) | YES | - | - |
| phone | VARCHAR(30) | YES | - | - |
| email | VARCHAR(150) | YES | - | - |
| timezone | VARCHAR(50) | NO | 'UTC' | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |
| default_price_list_id | BIGINT | YES | - | FK -> price_list.id, added in V17 |

- Foreign keys: `fk_store_organization` (organization_id -> organization(id)); `fk_store_business_type` (business_type_id -> business_type(id)); `fk_store_default_price_list` (default_price_list_id -> price_list(id)) (all RESTRICT)
- Unique: `uk_store_code` (code)
- Indexes: `idx_store_organization_id` (organization_id); `idx_store_business_type_id` (business_type_id); `idx_store_default_price_list_id` (default_price_list_id)

### `terminal`

A POS / MPOS / KIOSK device or counter inside a store.  
Module: Organization / Store set-up. Created in `V2__create_store_and_terminal.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| store_id | BIGINT | NO | - | FK -> store.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| terminal_type | VARCHAR(20) | NO | - | - |
| device_identifier | VARCHAR(100) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_terminal_store` (store_id -> store(id)) (all RESTRICT)
- Unique: `uk_terminal_store_code` (store_id, code)
- Checks: `chk_terminal_type`
- Indexes: `idx_terminal_store_id` (store_id)

### `app_user`

Login account (BCrypt password hash), optional organization, all-store flag, active and locked flags.  
Module: User management. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| username | VARCHAR(50) | NO | - | - |
| email | VARCHAR(150) | NO | - | - |
| password_hash | VARCHAR(255) | NO | - | - |
| first_name | VARCHAR(100) | NO | - | - |
| last_name | VARCHAR(100) | NO | - | - |
| phone | VARCHAR(30) | YES | - | - |
| organization_id | BIGINT | YES | - | FK -> organization.id |
| is_all_store_access | BOOLEAN | NO | FALSE | - |
| is_active | BOOLEAN | NO | TRUE | - |
| is_account_locked | BOOLEAN | NO | FALSE | - |
| last_login_date | DATETIME | YES | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_app_user_organization` (organization_id -> organization(id)) (all RESTRICT)
- Unique: `uk_app_user_username` (username); `uk_app_user_email` (email)
- Indexes: `idx_app_user_organization_id` (organization_id)

### `role`

Named permission bundle (SUPER_ADMIN, ADMIN, STORE_MANAGER, CASHIER, ...).  
Module: Roles and permissions. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| code | VARCHAR(50) | NO | - | - |
| name | VARCHAR(100) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| is_system_role | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Unique: `uk_role_code` (code)

### `permission`

Atomic permission code (<MODULE>_<ACTION>) checked by @PreAuthorize.  
Module: Roles and permissions. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| code | VARCHAR(80) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| module | VARCHAR(50) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Unique: `uk_permission_code` (code)

### `user_role`

Link: user to role (many-to-many).  
Module: Roles and permissions. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| user_id | BIGINT | NO | - | FK -> app_user.id |
| role_id | BIGINT | NO | - | FK -> role.id |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_user_role_user` (user_id -> app_user(id)); `fk_user_role_role` (role_id -> role(id)) (all RESTRICT)
- Unique: `uk_user_role` (user_id, role_id)

### `role_permission`

Link: role to permission (many-to-many).  
Module: Roles and permissions. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| role_id | BIGINT | NO | - | FK -> role.id |
| permission_id | BIGINT | NO | - | FK -> permission.id |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_role_permission_role` (role_id -> role(id)); `fk_role_permission_permission` (permission_id -> permission(id)) (all RESTRICT)
- Unique: `uk_role_permission` (role_id, permission_id)

### `user_store_access`

Link: user to the stores they may access when they do not have all-store access.  
Module: User management. Created in `V3__create_security_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| user_id | BIGINT | NO | - | FK -> app_user.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_user_store_access_user` (user_id -> app_user(id)); `fk_user_store_access_store` (store_id -> store(id)) (all RESTRICT)
- Unique: `uk_user_store_access` (user_id, store_id)

### `app_configuration`

Scope-resolved configuration (TERMINAL > STORE > ORGANIZATION > BUSINESS_TYPE > GLOBAL > DEFAULT).  
Module: Configuration. Created in `V4__create_configuration_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| config_key | VARCHAR(100) | NO | - | - |
| config_value | VARCHAR(1000) | NO | - | - |
| data_type | VARCHAR(20) | NO | - | - |
| scope_type | VARCHAR(20) | NO | - | - |
| scope_id | BIGINT | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Unique: `uk_app_configuration_key_scope` (config_key, scope_type, scope_id)
- Checks: `chk_app_configuration_data_type`; `chk_app_configuration_scope_type`
- Indexes: `idx_app_configuration_key` (config_key); `idx_app_configuration_scope` (scope_type, scope_id)

### `audit_log`

Append-only audit trail; currently written for login and logout events only.  
Module: Audit. Created in `V5__create_audit_log_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| entity_name | VARCHAR(100) | NO | - | - |
| entity_id | BIGINT | YES | - | - |
| action | VARCHAR(30) | NO | - | - |
| performed_by_username | VARCHAR(50) | YES | - | - |
| details | TEXT | YES | - | - |
| ip_address | VARCHAR(45) | YES | - | - |
| created_date | DATETIME(6) | NO | - | - |

- Checks: `chk_audit_log_action`
- Indexes: `idx_audit_log_entity` (entity_name, entity_id); `idx_audit_log_performed_by` (performed_by_username); `idx_audit_log_created_date` (created_date)

### `category`

Hierarchical product category (self-referencing parent) per organization.  
Module: Categories. Created in `V9__create_category_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| parent_category_id | BIGINT | YES | - | FK -> category.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_category_organization` (organization_id -> organization(id)); `fk_category_parent` (parent_category_id -> category(id)) (all RESTRICT)
- Unique: `uk_category_organization_code` (organization_id, code)
- Indexes: `idx_category_organization_id` (organization_id); `idx_category_parent_category_id` (parent_category_id)

### `tax_component`

A single tax rate (CGST, SGST, IGST, CESS, GENERAL) with a percentage.  
Module: Tax. Created in `V10__create_tax_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| tax_type | VARCHAR(20) | NO | - | - |
| percentage | DECIMAL(5,2) | NO | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_tax_component_organization` (organization_id -> organization(id)) (all RESTRICT)
- Unique: `uk_tax_component_organization_code` (organization_id, code)
- Checks: `chk_tax_component_tax_type`
- Indexes: `idx_tax_component_organization_id` (organization_id)

### `tax_group`

Bundle of tax components applied to products; flag for tax-inclusive pricing.  
Module: Tax. Created in `V10__create_tax_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |
| is_inclusive | BOOLEAN | NO | FALSE | added in V16 |

- Foreign keys: `fk_tax_group_organization` (organization_id -> organization(id)) (all RESTRICT)
- Unique: `uk_tax_group_organization_code` (organization_id, code)
- Indexes: `idx_tax_group_organization_id` (organization_id)

### `tax_group_component`

Link: tax group to its tax components.  
Module: Tax. Created in `V10__create_tax_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| tax_group_id | BIGINT | NO | - | FK -> tax_group.id |
| tax_component_id | BIGINT | NO | - | FK -> tax_component.id |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_tax_group_component_tax_group` (tax_group_id -> tax_group(id)); `fk_tax_group_component_tax_component` (tax_component_id -> tax_component(id)) (all RESTRICT)
- Unique: `uk_tax_group_component` (tax_group_id, tax_component_id)

### `product`

Sellable item: SKU, barcode, category, tax group, unit of measure, sale/purchase flags.  
Module: Products. Created in `V11__create_product_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| category_id | BIGINT | NO | - | FK -> category.id |
| tax_group_id | BIGINT | YES | - | FK -> tax_group.id |
| sku | VARCHAR(50) | NO | - | - |
| barcode | VARCHAR(50) | YES | - | - |
| name | VARCHAR(150) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| brand | VARCHAR(100) | YES | - | - |
| uom | VARCHAR(10) | NO | - | - |
| sale_enabled | BOOLEAN | NO | TRUE | - |
| purchase_enabled | BOOLEAN | NO | TRUE | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_product_organization` (organization_id -> organization(id)); `fk_product_category` (category_id -> category(id)); `fk_product_tax_group` (tax_group_id -> tax_group(id)) (all RESTRICT)
- Unique: `uk_product_organization_sku` (organization_id, sku); `uk_product_organization_barcode` (organization_id, barcode)
- Checks: `chk_product_uom`
- Indexes: `idx_product_organization_id` (organization_id); `idx_product_category_id` (category_id); `idx_product_tax_group_id` (tax_group_id)

### `customer`

Customer master: contact, address, credit limit and loyalty points (limit and points are not used by any logic yet).  
Module: Customers. Created in `V12__create_customer_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| mobile | VARCHAR(20) | NO | - | - |
| email | VARCHAR(150) | YES | - | - |
| address_line1 | VARCHAR(150) | YES | - | - |
| address_line2 | VARCHAR(150) | YES | - | - |
| city | VARCHAR(100) | YES | - | - |
| state | VARCHAR(100) | YES | - | - |
| country | VARCHAR(100) | YES | - | - |
| postal_code | VARCHAR(20) | YES | - | - |
| tax_registration_no | VARCHAR(50) | YES | - | - |
| credit_limit | DECIMAL(12,2) | NO | 0 | - |
| loyalty_points | INT | NO | 0 | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_customer_organization` (organization_id -> organization(id)) (all RESTRICT)
- Unique: `uk_customer_organization_code` (organization_id, code)
- Indexes: `idx_customer_organization_id` (organization_id)

### `price_list`

Named price list with an effective period; a store points at its default list.  
Module: Pricing. Created in `V13__create_pricing_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| code | VARCHAR(30) | NO | - | - |
| name | VARCHAR(150) | NO | - | - |
| description | VARCHAR(500) | YES | - | - |
| effective_from | DATE | YES | - | - |
| effective_to | DATE | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_price_list_organization` (organization_id -> organization(id)) (all RESTRICT)
- Unique: `uk_price_list_organization_code` (organization_id, code)
- Indexes: `idx_price_list_organization_id` (organization_id)

### `product_price`

Base and selling price of a product within a price list (one row per list and product).  
Module: Pricing. Created in `V13__create_pricing_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| price_list_id | BIGINT | NO | - | FK -> price_list.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| base_price | DECIMAL(12,2) | NO | - | - |
| selling_price | DECIMAL(12,2) | NO | - | - |
| effective_from | DATE | YES | - | - |
| effective_to | DATE | YES | - | - |
| is_active | BOOLEAN | NO | TRUE | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_product_price_price_list` (price_list_id -> price_list(id)); `fk_product_price_product` (product_id -> product(id)) (all RESTRICT)
- Unique: `uk_product_price` (price_list_id, product_id)
- Indexes: `idx_product_price_price_list_id` (price_list_id); `idx_product_price_product_id` (product_id)

### `invoice_sequence`

One row per store holding the next invoice counter (pessimistic-locked on use).  
Module: POS / Sales. Created in `V16__create_invoice_sequence_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| store_id | BIGINT | NO | - | PK, FK -> store.id |
| next_value | BIGINT | NO | 1 | - |

- Foreign keys: `fk_invoice_sequence_store` (store_id -> store(id)) (all RESTRICT)

### `sale`

Sale header: status DRAFT / HELD / COMPLETED, totals, invoice number, store, terminal, customer, cashier.  
Module: POS / Sales. Created in `V18__create_sale_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| terminal_id | BIGINT | NO | - | FK -> terminal.id |
| customer_id | BIGINT | YES | - | FK -> customer.id |
| sold_by_user_id | BIGINT | NO | - | FK -> app_user.id |
| sale_date | DATETIME(6) | NO | - | - |
| status | VARCHAR(20) | NO | - | - |
| invoice_number | VARCHAR(50) | YES | - | - |
| currency | VARCHAR(10) | NO | - | - |
| subtotal | DECIMAL(14,2) | NO | 0 | - |
| discount_amount | DECIMAL(14,2) | NO | 0 | - |
| tax_amount | DECIMAL(14,2) | NO | 0 | - |
| total_amount | DECIMAL(14,2) | NO | 0 | - |
| notes | VARCHAR(500) | YES | - | - |
| completed_date | DATETIME(6) | YES | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_sale_organization` (organization_id -> organization(id)); `fk_sale_store` (store_id -> store(id)); `fk_sale_terminal` (terminal_id -> terminal(id)); `fk_sale_customer` (customer_id -> customer(id)); `fk_sale_sold_by_user` (sold_by_user_id -> app_user(id)) (all RESTRICT)
- Unique: `uk_sale_store_invoice_number` (store_id, invoice_number)
- Checks: `chk_sale_status`
- Indexes: `idx_sale_organization_id` (organization_id); `idx_sale_store_id` (store_id); `idx_sale_terminal_id` (terminal_id); `idx_sale_customer_id` (customer_id); `idx_sale_status` (status)

### `sale_line`

Sale line with snapshotted product name, SKU, unit, price, discount and tax.  
Module: POS / Sales. Created in `V18__create_sale_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| sale_id | BIGINT | NO | - | FK -> sale.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| product_name | VARCHAR(150) | NO | - | - |
| sku | VARCHAR(50) | NO | - | - |
| uom | VARCHAR(10) | NO | - | - |
| quantity | DECIMAL(12,3) | NO | - | - |
| unit_price | DECIMAL(12,2) | NO | - | - |
| price_overridden | BOOLEAN | NO | FALSE | - |
| discount_amount | DECIMAL(12,2) | NO | 0 | - |
| tax_group_id | BIGINT | YES | - | FK -> tax_group.id |
| tax_percentage | DECIMAL(5,2) | NO | 0 | - |
| tax_amount | DECIMAL(12,2) | NO | 0 | - |
| line_total | DECIMAL(12,2) | NO | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_sale_line_sale` (sale_id -> sale(id)); `fk_sale_line_product` (product_id -> product(id)); `fk_sale_line_tax_group` (tax_group_id -> tax_group(id)) (all RESTRICT)
- Indexes: `idx_sale_line_sale_id` (sale_id); `idx_sale_line_product_id` (product_id)

### `payment_transaction`

A tender recorded against a sale (split payments); status COMPLETED only.  
Module: Payments. Created in `V19__create_payment_transaction_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| sale_id | BIGINT | NO | - | FK -> sale.id |
| payment_method | VARCHAR(20) | NO | - | - |
| amount | DECIMAL(14,2) | NO | - | - |
| reference_number | VARCHAR(100) | YES | - | - |
| status | VARCHAR(20) | NO | 'COMPLETED' | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_payment_transaction_sale` (sale_id -> sale(id)) (all RESTRICT)
- Checks: `chk_payment_transaction_method`; `chk_payment_transaction_status`
- Indexes: `idx_payment_transaction_sale_id` (sale_id)

### `notification_log`

Log of receipt-notification attempts with a masked recipient (provider is a stub).  
Module: Notifications. Created in `V19__create_payment_transaction_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| sale_id | BIGINT | NO | - | FK -> sale.id |
| channel | VARCHAR(20) | NO | - | - |
| recipient | VARCHAR(100) | YES | - | - |
| status | VARCHAR(20) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |

- Foreign keys: `fk_notification_log_sale` (sale_id -> sale(id)) (all RESTRICT)
- Checks: `chk_notification_log_channel`; `chk_notification_log_status`
- Indexes: `idx_notification_log_sale_id` (sale_id)

### `inventory`

Current quantity on hand per product and store.  
Module: Inventory. Created in `V21__create_inventory_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| product_id | BIGINT | NO | - | FK -> product.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| quantity_on_hand | DECIMAL(14,3) | NO | 0 | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_inventory_product` (product_id -> product(id)); `fk_inventory_store` (store_id -> store(id)) (all RESTRICT)
- Unique: `uk_inventory_product_store` (product_id, store_id)
- Indexes: `idx_inventory_store_id` (store_id)

### `inventory_transaction`

Append-only stock ledger: every quantity change with the balance after it.  
Module: Inventory. Created in `V21__create_inventory_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| product_id | BIGINT | NO | - | FK -> product.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| transaction_type | VARCHAR(20) | NO | - | - |
| quantity_change | DECIMAL(14,3) | NO | - | - |
| balance_after | DECIMAL(14,3) | NO | - | - |
| reference_type | VARCHAR(30) | YES | - | - |
| reference_id | BIGINT | YES | - | - |
| notes | VARCHAR(500) | YES | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |

- Foreign keys: `fk_inventory_transaction_product` (product_id -> product(id)); `fk_inventory_transaction_store` (store_id -> store(id)) (all RESTRICT)
- Checks: `chk_inventory_transaction_type`
- Indexes: `idx_inventory_transaction_product_store` (product_id, store_id); `idx_inventory_transaction_reference` (reference_type, reference_id); `idx_inventory_transaction_created_date` (created_date)

### `purchase_receipt`

Goods-receipt header (free-text supplier), DRAFT then RECEIVED.  
Module: Purchase. Created in `V22__create_purchase_receipt_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| supplier_name | VARCHAR(150) | NO | - | - |
| receipt_number | VARCHAR(30) | NO | - | - |
| receipt_date | DATE | NO | - | - |
| status | VARCHAR(20) | NO | 'DRAFT' | - |
| total_amount | DECIMAL(14,2) | NO | 0 | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_purchase_receipt_organization` (organization_id -> organization(id)); `fk_purchase_receipt_store` (store_id -> store(id)) (all RESTRICT)
- Unique: `uk_purchase_receipt_organization_number` (organization_id, receipt_number)
- Checks: `chk_purchase_receipt_status`
- Indexes: `idx_purchase_receipt_organization_id` (organization_id); `idx_purchase_receipt_store_id` (store_id)

### `purchase_receipt_line`

Goods-receipt lines: product, quantity, unit cost.  
Module: Purchase. Created in `V22__create_purchase_receipt_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| purchase_receipt_id | BIGINT | NO | - | FK -> purchase_receipt.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| quantity | DECIMAL(12,3) | NO | - | - |
| unit_cost | DECIMAL(12,2) | NO | - | - |
| line_total | DECIMAL(14,2) | NO | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_purchase_receipt_line_receipt` (purchase_receipt_id -> purchase_receipt(id)); `fk_purchase_receipt_line_product` (product_id -> product(id)) (all RESTRICT)
- Indexes: `idx_purchase_receipt_line_receipt_id` (purchase_receipt_id); `idx_purchase_receipt_line_product_id` (product_id)

### `stock_transfer`

Store-to-store transfer header, DRAFT then COMPLETED.  
Module: Inventory (stock transfer). Created in `V23__create_stock_transfer_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| transfer_number | VARCHAR(30) | NO | - | - |
| from_store_id | BIGINT | NO | - | FK -> store.id |
| to_store_id | BIGINT | NO | - | FK -> store.id |
| transfer_date | DATE | NO | - | - |
| status | VARCHAR(20) | NO | 'DRAFT' | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_stock_transfer_organization` (organization_id -> organization(id)); `fk_stock_transfer_from_store` (from_store_id -> store(id)); `fk_stock_transfer_to_store` (to_store_id -> store(id)) (all RESTRICT)
- Unique: `uk_stock_transfer_organization_number` (organization_id, transfer_number)
- Checks: `chk_stock_transfer_status`; `chk_stock_transfer_different_stores`
- Indexes: `idx_stock_transfer_organization_id` (organization_id); `idx_stock_transfer_from_store_id` (from_store_id); `idx_stock_transfer_to_store_id` (to_store_id)

### `stock_transfer_line`

Transfer lines: product and quantity.  
Module: Inventory (stock transfer). Created in `V23__create_stock_transfer_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| stock_transfer_id | BIGINT | NO | - | FK -> stock_transfer.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| quantity | DECIMAL(12,3) | NO | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_stock_transfer_line_transfer` (stock_transfer_id -> stock_transfer(id)); `fk_stock_transfer_line_product` (product_id -> product(id)) (all RESTRICT)
- Indexes: `idx_stock_transfer_line_transfer_id` (stock_transfer_id); `idx_stock_transfer_line_product_id` (product_id)

### `stock_adjustment`

Manual stock correction (ADJUSTMENT, DAMAGE, EXPIRY) with a mandatory reason.  
Module: Inventory. Created in `V24__create_stock_adjustment_table.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| store_id | BIGINT | NO | - | FK -> store.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| adjustment_type | VARCHAR(20) | NO | - | - |
| quantity_change | DECIMAL(12,3) | NO | - | - |
| reason | VARCHAR(500) | NO | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |

- Foreign keys: `fk_stock_adjustment_store` (store_id -> store(id)); `fk_stock_adjustment_product` (product_id -> product(id)) (all RESTRICT)
- Checks: `chk_stock_adjustment_type`
- Indexes: `idx_stock_adjustment_store_id` (store_id); `idx_stock_adjustment_product_id` (product_id); `idx_stock_adjustment_created_date` (created_date)

### `stock_take`

Physical-count header, DRAFT then COMPLETED (posts variances to the ledger).  
Module: Inventory (stock take). Created in `V25__create_stock_take_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| organization_id | BIGINT | NO | - | FK -> organization.id |
| store_id | BIGINT | NO | - | FK -> store.id |
| stock_take_number | VARCHAR(30) | NO | - | - |
| stock_take_date | DATE | NO | - | - |
| status | VARCHAR(20) | NO | 'DRAFT' | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_stock_take_organization` (organization_id -> organization(id)); `fk_stock_take_store` (store_id -> store(id)) (all RESTRICT)
- Unique: `uk_stock_take_organization_number` (organization_id, stock_take_number)
- Checks: `chk_stock_take_status`
- Indexes: `idx_stock_take_organization_id` (organization_id); `idx_stock_take_store_id` (store_id)

### `stock_take_line`

Count lines: system quantity, counted quantity and variance.  
Module: Inventory (stock take). Created in `V25__create_stock_take_tables.sql` (migration).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | BIGINT | NO | - | PK, auto increment |
| stock_take_id | BIGINT | NO | - | FK -> stock_take.id |
| product_id | BIGINT | NO | - | FK -> product.id |
| system_quantity | DECIMAL(12,3) | NO | - | - |
| counted_quantity | DECIMAL(12,3) | NO | - | - |
| variance | DECIMAL(12,3) | NO | - | - |
| created_by | VARCHAR(50) | NO | - | - |
| created_date | DATETIME(6) | NO | - | - |
| updated_by | VARCHAR(50) | YES | - | - |
| updated_date | DATETIME(6) | YES | - | - |
| version | BIGINT | NO | 0 | - |

- Foreign keys: `fk_stock_take_line_stock_take` (stock_take_id -> stock_take(id)); `fk_stock_take_line_product` (product_id -> product(id)) (all RESTRICT)
- Indexes: `idx_stock_take_line_stock_take_id` (stock_take_id); `idx_stock_take_line_product_id` (product_id)

## 6. Migrations

Flyway scripts share **one version sequence** across two folders: `db/migration` (always applied) and `db/seed-dev` (applied only when the `local` profile adds it to `spring.flyway.locations`). Files are named `V<n>__<description>.sql` and must never be edited after they have been applied anywhere (checksum error).

| Version | File | Folder | Kind | Description | DDL | Data inserted into |
|---|---|---|---|---|---|---|
| V1 | V1__create_organization_and_business_type.sql | migration | schema | create organization and business type | CREATE TABLE organization; CREATE TABLE business_type | - |
| V2 | V2__create_store_and_terminal.sql | migration | schema | create store and terminal | CREATE TABLE store; CREATE TABLE terminal; CREATE INDEX idx_store_organization_id; CREATE INDEX idx_store_business_type_id; CREATE INDEX idx_terminal_store_id | - |
| V3 | V3__create_security_tables.sql | migration | schema | create security tables | CREATE TABLE app_user; CREATE TABLE role; CREATE TABLE permission; CREATE TABLE user_role; CREATE TABLE role_permission; CREATE TABLE user_store_access; CREATE INDEX idx_app_user_organization_id | - |
| V4 | V4__create_configuration_table.sql | migration | schema | create configuration table | CREATE TABLE app_configuration; CREATE INDEX idx_app_configuration_key; CREATE INDEX idx_app_configuration_scope | - |
| V5 | V5__create_audit_log_table.sql | migration | schema | create audit log table | CREATE TABLE audit_log; CREATE INDEX idx_audit_log_entity; CREATE INDEX idx_audit_log_performed_by; CREATE INDEX idx_audit_log_created_date | - |
| V6 | V6__seed_reference_data.sql | seed-dev | reference data | seed reference data | - | business_type, permission, role, role_permission |
| V7 | V7__seed_demo_organization_store_terminal.sql | seed-dev | demo data | seed demo organization store terminal | - | organization, store, terminal |
| V8 | V8__seed_sample_configurations.sql | seed-dev | demo data | seed sample configurations | - | app_configuration |
| V9 | V9__create_category_table.sql | migration | schema | create category table | CREATE TABLE category; CREATE INDEX idx_category_organization_id; CREATE INDEX idx_category_parent_category_id | - |
| V10 | V10__create_tax_tables.sql | migration | schema | create tax tables | CREATE TABLE tax_component; CREATE TABLE tax_group; CREATE TABLE tax_group_component; CREATE INDEX idx_tax_component_organization_id; CREATE INDEX idx_tax_group_organization_id | - |
| V11 | V11__create_product_table.sql | migration | schema | create product table | CREATE TABLE product; CREATE INDEX idx_product_organization_id; CREATE INDEX idx_product_category_id; CREATE INDEX idx_product_tax_group_id | - |
| V12 | V12__create_customer_table.sql | migration | schema | create customer table | CREATE TABLE customer; CREATE INDEX idx_customer_organization_id | - |
| V13 | V13__create_pricing_tables.sql | migration | schema | create pricing tables | CREATE TABLE price_list; CREATE TABLE product_price; CREATE INDEX idx_price_list_organization_id; CREATE INDEX idx_product_price_price_list_id; CREATE INDEX idx_product_price_product_id | - |
| V14 | V14__seed_phase2_permissions_and_roles.sql | seed-dev | reference data | seed phase2 permissions and roles | - | permission, role_permission |
| V15 | V15__seed_demo_catalog_data.sql | seed-dev | demo data | seed demo catalog data | - | category, customer, price_list, product, product_price, tax_component, tax_group, tax_group_component |
| V16 | V16__create_invoice_sequence_table.sql | migration | schema | create invoice sequence table | CREATE TABLE invoice_sequence; ALTER TABLE tax_group | - |
| V17 | V17__add_default_price_list_to_store.sql | migration | schema | add default price list to store | CREATE INDEX idx_store_default_price_list_id; ALTER TABLE store | - |
| V18 | V18__create_sale_tables.sql | migration | schema | create sale tables | CREATE TABLE sale; CREATE TABLE sale_line; CREATE INDEX idx_sale_organization_id; CREATE INDEX idx_sale_store_id; CREATE INDEX idx_sale_terminal_id; CREATE INDEX idx_sale_customer_id; CREATE INDEX idx_sale_status; CREATE INDEX idx_sale_line_sale_id; CREATE INDEX idx_sale_line_product_id | - |
| V19 | V19__create_payment_transaction_table.sql | migration | schema | create payment transaction table | CREATE TABLE payment_transaction; CREATE TABLE notification_log; CREATE INDEX idx_payment_transaction_sale_id; CREATE INDEX idx_notification_log_sale_id | - |
| V20 | V20__seed_phase3_sales_permissions_and_roles.sql | seed-dev | reference data | seed phase3 sales permissions and roles | - | permission, role_permission |
| V21 | V21__create_inventory_tables.sql | migration | schema | create inventory tables | CREATE TABLE inventory; CREATE TABLE inventory_transaction; CREATE INDEX idx_inventory_store_id; CREATE INDEX idx_inventory_transaction_product_store; CREATE INDEX idx_inventory_transaction_reference; CREATE INDEX idx_inventory_transaction_created_date | - |
| V22 | V22__create_purchase_receipt_tables.sql | migration | schema | create purchase receipt tables | CREATE TABLE purchase_receipt; CREATE TABLE purchase_receipt_line; CREATE INDEX idx_purchase_receipt_organization_id; CREATE INDEX idx_purchase_receipt_store_id; CREATE INDEX idx_purchase_receipt_line_receipt_id; CREATE INDEX idx_purchase_receipt_line_product_id | - |
| V23 | V23__create_stock_transfer_tables.sql | migration | schema | create stock transfer tables | CREATE TABLE stock_transfer; CREATE TABLE stock_transfer_line; CREATE INDEX idx_stock_transfer_organization_id; CREATE INDEX idx_stock_transfer_from_store_id; CREATE INDEX idx_stock_transfer_to_store_id; CREATE INDEX idx_stock_transfer_line_transfer_id; CREATE INDEX idx_stock_transfer_line_product_id | - |
| V24 | V24__create_stock_adjustment_table.sql | migration | schema | create stock adjustment table | CREATE TABLE stock_adjustment; CREATE INDEX idx_stock_adjustment_store_id; CREATE INDEX idx_stock_adjustment_product_id; CREATE INDEX idx_stock_adjustment_created_date | - |
| V25 | V25__create_stock_take_tables.sql | migration | schema | create stock take tables | CREATE TABLE stock_take; CREATE TABLE stock_take_line; CREATE INDEX idx_stock_take_organization_id; CREATE INDEX idx_stock_take_store_id; CREATE INDEX idx_stock_take_line_stock_take_id; CREATE INDEX idx_stock_take_line_product_id | - |
| V26 | V26__seed_phase3_inventory_permissions_and_roles.sql | seed-dev | reference data | seed phase3 inventory permissions and roles | - | permission, role_permission |
| V27 | V27__seed_demo_inventory_data.sql | seed-dev | demo data | seed demo inventory data | - | inventory, inventory_transaction |

### 6.1 Production blocker (Existing)

Roles (including `SUPER_ADMIN`), permissions and business types are created by V6, V14, V20 and V26, which live in `db/seed-dev`. Outside the `local` profile they are never applied, but `SuperAdminBootstrapRunner` needs the `SUPER_ADMIN` role and stops the application without it. Decide one of:

1. **Mode A (preferred, owners):** move the four reference-data scripts into `db/migration` and run Flyway normally. Do this *before* the first production database exists: moving them later makes Flyway report them as not applied on a database that already ran without them.
2. **Mode B (DBA):** run the schema scripts and the four reference-data scripts by hand in version order, skip the demo scripts, and start the application with `SPRING_FLYWAY_ENABLED=false` (Flyway refuses a non-empty schema without a history table).
3. **Staging only:** run the `local` profile (also loads demo data).

### 6.2 Manual run order (Mode B)

```text
V1  V1__create_organization_and_business_type.sql  [schema]
V2  V2__create_store_and_terminal.sql  [schema]
V3  V3__create_security_tables.sql  [schema]
V4  V4__create_configuration_table.sql  [schema]
V5  V5__create_audit_log_table.sql  [schema]
V6  V6__seed_reference_data.sql  [reference]
V7  V7__seed_demo_organization_store_terminal.sql  [demo - skip in production]
V8  V8__seed_sample_configurations.sql  [demo - skip in production]
V9  V9__create_category_table.sql  [schema]
V10  V10__create_tax_tables.sql  [schema]
V11  V11__create_product_table.sql  [schema]
V12  V12__create_customer_table.sql  [schema]
V13  V13__create_pricing_tables.sql  [schema]
V14  V14__seed_phase2_permissions_and_roles.sql  [reference]
V15  V15__seed_demo_catalog_data.sql  [demo - skip in production]
V16  V16__create_invoice_sequence_table.sql  [schema]
V17  V17__add_default_price_list_to_store.sql  [schema]
V18  V18__create_sale_tables.sql  [schema]
V19  V19__create_payment_transaction_table.sql  [schema]
V20  V20__seed_phase3_sales_permissions_and_roles.sql  [reference]
V21  V21__create_inventory_tables.sql  [schema]
V22  V22__create_purchase_receipt_tables.sql  [schema]
V23  V23__create_stock_transfer_tables.sql  [schema]
V24  V24__create_stock_adjustment_table.sql  [schema]
V25  V25__create_stock_take_tables.sql  [schema]
V26  V26__seed_phase3_inventory_permissions_and_roles.sql  [reference]
V27  V27__seed_demo_inventory_data.sql  [demo - skip in production]
```

Each script is one logical unit; run them one at a time, stop at the first error and never run one twice. MySQL DDL cannot be rolled back, so take a backup first.

## 7. Initial data requirements

| Data | Source | Required in production? | Notes |
|---|---|---|---|
| Roles, permissions, business types | V6, V14, V20, V26 | Yes | Counts after V26: 54 permissions, 7 roles, 3 business types (derived from the scripts). |
| DASHBOARD_* permissions and 3 roles | docs/dashboard-rbac-seed-review.md (DBA review script) | If the dashboard is used | After it: SUPER_ADMIN and ADMIN hold 59 permissions. It ends with ROLLBACK by default. |
| First SUPER_ADMIN | BOOTSTRAP_ADMIN_* variables | Yes | Remove the variables afterwards. |
| Demo organization, catalog, inventory, sample configuration | V7, V8, V15, V27 | No | Staging / demos only. |
| Store time zone, currency, low-stock threshold | Administration > Stores / Configuration | Yes | Defaults: UTC, USD, 10. |

## 8. Backup and restore

Backup (read-only on the database):

```text
mysqldump --single-transaction --no-tablespaces -u <backup-user> -p storebilling > <backup-dir>/storebilling-<yyyymmdd-HHMM>.sql
```

The password is typed at the prompt. Verify the dump ends with `-- Dump completed`. **Restoring** overwrites data, so it is a human, change-controlled DBA action: restore into a scratch database first, check the table count (34), the `SUPER_ADMIN` role and a sale list, then switch over. No restore command is listed on purpose. Keep the jar version and the dump version matched (Hibernate validates the schema at start-up). Schedule dumps daily and before every release with migrations; copy them off the host. See workbook sheet 13.

## 9. Upgrading the schema

1. Back up. 2. A human authors a new script with the next free version (check **both** folders for the highest number); permission rows also go in a new script. 3. Test on a copy of production data. 4. Deploy the jar that contains it (Flyway applies it at start-up) or have the DBA run it in manual mode. 5. Verify; keep the backup until the release is accepted. Rolling back after a migration means restoring the backup or shipping a forward fix.

## 10. Known database gaps

- **High** - Runtime DB user needs DELETE (hard deletes) but earlier guidance said to add it only if needed (`storebilling-service/src/main/java/com/retailpos/role/service/RoleServiceImpl.java:86; user/service/UserServiceImpl.java:129,147; tax/service/TaxGroupServiceImpl.java:121; sale/service/SaleServiceImpl.java:275; purchase/service/PurchaseReceiptServiceImpl.java:127-172; stocktake/service/StockTakeServiceImpl.java:124-171; stocktransfer/service/StockTransferServiceImpl.java:133-173`)
- **Medium** - Missing constraints: no CHECKs for quantities/amounts/percentages, no uniqueness of product per document line, no double-posting guard on the ledger, cross-organization consistency not enforced (`storebilling-service/src/main/resources/db/migration/V18-V25`)
- **Medium** - Missing indexes: customer (organization_id, mobile), inventory by quantity, composite sale indexes; 13 redundant indexes (`storebilling-service/src/main/resources/db/migration/V12, V18, V21`)
- **Medium** - Flyway ordering trap: moving reference scripts out of seed-dev after a database already ran without them makes Flyway report them as not applied (`storebilling-service/src/main/resources/db/seed-dev/V6, V14, V20, V26`)
- **Medium** - Silent defaults USD and UTC when no configuration rows exist; store.timezone defaults to UTC (`storebilling-service/src/main/java/com/retailpos/configuration/service/ConfigKeyDefaults.java; storebilling-service/src/main/resources/db/migration/V2__create_store_and_terminal.sql:17`)
- No tables for suppliers, purchase orders / invoices / returns, sales returns and refunds, expenses, cash register / shifts, customer credit and loyalty ledgers, product units / images, cost layers or per-component tax on sale lines.
