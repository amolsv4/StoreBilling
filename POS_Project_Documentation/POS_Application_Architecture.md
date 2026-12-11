# POS Application Architecture

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

## 1. Purpose and scope

This document describes how the StoreBilling POS application is built and how its parts interact. It is written from the source code (controllers, entities, migrations, Angular routes and services) and is meant for developers, technical leads and deployment engineers. Companion documents: [API](POS_API_Documentation.md), [Database](POS_Database_Documentation.md), [Development guide](POS_Development_Guide.md), [Production deployment guide](POS_Production_Deployment_Guide.md) and the Excel workbook (sheets 01, 02, 20).

## 2. Technology stack

| Layer | Technology (verified from pom.xml / package.json) |
|---|---|
| Backend runtime | Java 25 (Amazon Corretto 25), Spring Boot 4.1.0, Maven 3.9.x (wrapper pins 3.9.9) |
| Backend libraries | Spring Web MVC (embedded Tomcat), Spring Data JPA / Hibernate 7, Spring Security, Bean Validation, Actuator, Spring Cache, Flyway, MySQL Connector/J, JJWT 0.12.6, springdoc-openapi 2.8.5, MapStruct 1.6.3, Lombok |
| Frontend | Angular 19.2 (CLI 19.2.27), Angular Material / CDK 19.2.19, RxJS 7.8, TypeScript 5.7, zone.js 0.15; standalone components; custom SVG charts |
| Database | MySQL 8.4 LTS, InnoDB, utf8mb4, schema `storebilling`, Flyway V1-V27 |
| Tests | JUnit 5, Mockito, Spring Security Test, Testcontainers (Docker) ; Karma + Jasmine |

## 3. System context

```mermaid
flowchart LR
    B[Browser] -->|HTTPS 443 - Proposed| N[nginx]
    N -->|static files| UI[Angular bundle: dist/frontend/browser]
    N -->|/api/ proxy| API[Spring Boot jar :8080]
    API -->|JDBC| DB[(MySQL 8.4 :3306)]
    API -.->|stub only| NS[Notification provider - not wired]
```

In development there is no nginx: `ng serve` (port 4200) serves the UI and the browser calls the backend directly on port 8080 (allowed by CORS). The production layout (nginx, systemd, TLS) is **Proposed**; the source defines only the jar, the static bundle and the schema.

## 4. Repository layout

| Path | Content |
|---|---|
| storebilling-service/ | Spring Boot backend: `src/main/java/com/retailpos`, `src/main/resources` (application.yml, `db/migration`, `db/seed-dev`), `src/test`, `pom.xml`, `.mvn/wrapper` |
| frontend/ | Angular workspace: `src/app`, `src/environments`, `angular.json`, `package.json`; build output `dist/frontend/browser` |
| docker-compose.yml | Development MySQL 8.4 + Adminer |
| README.md, ONBOARDING.md | Quick start and onboarding / status notes (parts are stale; see the gap analysis) |
| docs/ | `dashboard-rbac-seed-review.md`: DBA review script for dashboard permissions |
| deployment/ | Deployment guide documents and a draft release package |
| POS_Project_Documentation/ | This documentation package |

## 5. Backend architecture

### 5.1 Modules

A modular monolith: one deployable jar, one package per business domain under `com.retailpos`.

| Package | Purpose | Controllers | Endpoints | Tables |
|---|---|---|---|---|
| audit | Append-only audit log (login and logout events only today). | - | 0 | audit_log |
| auth | Login, logout, current user (/me); JWT filter, SecurityConfig, AccessValidator, PrivilegeGuard. | AuthController, MeController | 3 | - |
| category | Hierarchical product categories. | CategoryController | 4 | category |
| common | Response envelope, exception handling, base audited entity, CORS / cache / Jackson / JPA auditing configuration. | - | 0 | - |
| configuration | Scope-resolved configuration engine (app_configuration). | ConfigurationController | 4 | app_configuration |
| customer | Customer master data and mobile lookup. | CustomerController | 5 | customer |
| dashboard | Role-based dashboard widget endpoints (in-memory aggregation). | DashboardController | 9 | - |
| inventory | Stock balances, stock ledger, stock adjustments; the single stock-mutation service. | InventoryController, InventoryTransactionController, StockAdjustmentController | 4 | inventory, inventory_transaction, stock_adjustment |
| notification | Receipt notification stub with masked recipient log. | NotificationController | 1 | notification_log |
| organization | Organizations and the business-type reference list. | BusinessTypeController, OrganizationController | 6 | organization, business_type |
| payment | Split-tender payments against a sale. | PaymentController | 2 | payment_transaction |
| pricing | Price lists and product prices; price resolution. | PriceListController, ProductPriceController | 8 | price_list, product_price |
| product | Products, SKU / barcode lookup and search. | ProductController | 5 | product |
| purchase | Purchase (goods) receipts and posting to stock. | PurchaseReceiptController | 9 | purchase_receipt, purchase_receipt_line |
| role | Roles, permission catalogue, role-permission links. | PermissionController, RoleController | 5 | role, permission, user_role, role_permission |
| sale | POS sales: draft, lines, discount, hold / resume, complete, invoice numbering. | SaleController | 10 | invoice_sequence, sale, sale_line |
| stocktake | Physical stock counts and variance posting. | StockTakeController | 9 | stock_take, stock_take_line |
| stocktransfer | Store-to-store transfers. | StockTransferController | 9 | stock_transfer, stock_transfer_line |
| store | Stores (location, time zone, default price list). | StoreController | 4 | store |
| tax | Tax components and groups. | TaxComponentController, TaxGroupController | 8 | tax_component, tax_group, tax_group_component |
| terminal | POS / MPOS / KIOSK terminals. | TerminalController | 4 | terminal |
| user | Users, store access, bootstrap admin runner. | UserController | 4 | app_user, user_store_access |

### 5.2 Layering and conventions (Existing)

- Each domain uses `entity/`, `repository/`, `dto/` (Java records), `service/` (interface + `*Impl`), `mapper/` (MapStruct), `controller/`.
- Entities extend `BaseAuditableEntity` (id, `created_by/date`, `updated_by/date`, `@Version`) except append-only or balance tables (`audit_log`, `inventory_transaction`, `inventory`, `invoice_sequence`, `notification_log`, `stock_adjustment`).
- Master data is **soft-deleted** through an `active` flag; there is no DELETE endpoint for master data. Draft documents and their lines are hard-deleted before finalisation.
- URLs are plural kebab-case under `/api/v1`; permission codes are `<MODULE>_<ACTION>`.
- Every response uses the `ApiResponse` envelope: `{success, message, data}` or `{success:false, message, errorCode, errors[]}`; `GlobalExceptionHandler` maps domain, validation, security and unexpected exceptions.
- `spring.jpa.open-in-view=false`; `ddl-auto=validate` (Flyway owns the schema).

### 5.3 Security model (Existing)

```text
Request -> JwtAuthenticationFilter (parse Bearer token, reload user + roles + permissions + stores from the DB)
        -> SecurityConfig matchers (public: /api/v1/auth/**, Swagger, /v3/api-docs/**, /actuator/health, /actuator/info)
        -> @PreAuthorize("hasAuthority('<PERMISSION>')") on the controller method
        -> AccessValidator / StoreScopeResolver (store and terminal scope, checked against the loaded entity)
        -> PrivilegeGuard on user and role writes (no privilege escalation)
```

- Stateless sessions, CSRF disabled (Bearer header, no cookies), BCrypt strength 12 for passwords, JWT lifetime 30 minutes by default.
- `GET /api/v1/me` returns the caller's roles, permissions and store scope; the Angular shell builds menus and dashboard widgets from it.
- Known gaps: organization-level isolation is missing for most master data, no brute-force protection, audit covers login/logout only (workbook sheets 14 and 17).

### 5.4 Transactions, concurrency and data integrity (Existing)

- `InventoryService.applyStockChange` is the only place that changes stock; it takes a pessimistic row lock on `inventory` and appends to `inventory_transaction`.
- `invoice_sequence` is locked per store (PESSIMISTIC_WRITE) while an invoice number is assigned; the number is assigned only at completion: `{storeCode}-{yyyyMMdd}-{sequence:06d}`.
- `POST /sales/{id}/complete` is atomic (invoice number, status change, stock deduction) and idempotent.
- Sales snapshot product name, SKU, unit and tax on each line so later master-data changes never alter issued invoices.
- Negative stock is allowed by design (logged); stock takes reconcile.
- Optimistic locking (`@Version`) exists on entities but request DTOs carry no version, so concurrent updates are last-write-wins.

### 5.5 Configuration engine (Existing)

`app_configuration` stores keys per scope; `GET /api/v1/config/{key}` resolves TERMINAL > STORE > ORGANIZATION > BUSINESS_TYPE > GLOBAL > built-in default (`ConfigKeyDefaults`: `DEFAULT_CURRENCY=USD`, `DEFAULT_TIMEZONE=UTC`, `LOW_STOCK_THRESHOLD=10`, `SHOW_GOLD_RATE=false`, `SHOW_BATCH=false`). Results are cached in memory.

### 5.6 Time handling

Timestamps are `DATETIME(6)` stored in UTC (`hibernate.jdbc.time_zone=UTC`). The dashboard buckets days and hours in the store's time zone (`store.timezone`, default `UTC`). Entities carry `LocalDateTime` in the JVM zone; date-only logic (invoice date segment, price effective dates) uses the system date (a documented inconsistency).

## 6. Frontend architecture

### 6.1 Structure

`frontend/src/app`: `core/` (guards, interceptors, models, 29 service files), `layout/` (`ShellComponent` with sidebar and topbar for the admin area; `PosLayoutComponent` for `/pos`), `features/` (login, dashboard, sales, pos, admin/*), `shared/` (data table, line-items editor, product search, charts, directives).

### 6.2 Routes (from `app.routes.ts`)

| Route | Component | Permission (permissionGuard) | Title | Guards |
|---|---|---|---|---|
| /login | LoginComponent | - | - | - |
| /pos | PosLayoutComponent | - | - | authGuard |
| /pos | redirect to session | - | - | - |
| /pos/session | PosSessionPickerComponent | SALES_CREATE | - | permissionGuard |
| /pos/sale | PosSaleComponent | SALES_CREATE | - | permissionGuard, posSessionGuard |
| /pos/held-bills | HeldBillsListComponent | SALES_VIEW | - | permissionGuard, posSessionGuard |
| / | redirect to dashboard | - | - | - |
| /dashboard | DashboardComponent | - | Dashboard | - |
| /sales | SalesPageComponent | DASHBOARD_VIEW | Sales | permissionGuard |
| /admin/organization | OrganizationListComponent | ORGANIZATION_VIEW | Organizations | permissionGuard |
| /admin/store | StoreListComponent | STORE_VIEW | Stores | permissionGuard |
| /admin/terminal | TerminalListComponent | TERMINAL_VIEW | Terminals | permissionGuard |
| /admin/user | UserListComponent | USER_VIEW | Users | permissionGuard |
| /admin/role | RoleListComponent | ROLE_VIEW | Roles | permissionGuard |
| /admin/configuration | ConfigurationPageComponent | CONFIGURATION_VIEW | Configuration | permissionGuard |
| /admin/category | CategoryListComponent | CATEGORY_VIEW | Categories | permissionGuard |
| /admin/tax-component | TaxComponentListComponent | TAX_VIEW | Tax Components | permissionGuard |
| /admin/tax-group | TaxGroupListComponent | TAX_VIEW | Tax Groups | permissionGuard |
| /admin/product | ProductListComponent | PRODUCT_VIEW | Products | permissionGuard |
| /admin/customer | CustomerListComponent | CUSTOMER_VIEW | Customers | permissionGuard |
| /admin/price-list | PriceListListComponent | PRICING_VIEW | Price Lists | permissionGuard |
| /admin/product-price | ProductPriceListComponent | PRICING_VIEW | Product Prices | permissionGuard |
| /admin/inventory | InventoryListComponent | INVENTORY_VIEW | Inventory | permissionGuard |
| /admin/inventory-transaction | InventoryTransactionListComponent | INVENTORY_VIEW | Inventory Transactions | permissionGuard |
| /admin/stock-adjustment | StockAdjustmentListComponent | INVENTORY_VIEW | Stock Adjustments | permissionGuard |
| /admin/purchase-receipt | PurchaseReceiptListComponent | PURCHASE_VIEW | Purchase Receipts | permissionGuard |
| /admin/purchase-receipt/:id | PurchaseReceiptDetailComponent | PURCHASE_VIEW | Purchase Receipt | permissionGuard |
| /admin/stock-transfer | StockTransferListComponent | TRANSFER_VIEW | Stock Transfers | permissionGuard |
| /admin/stock-transfer/:id | StockTransferDetailComponent | TRANSFER_VIEW | Stock Transfer | permissionGuard |
| /admin/stock-take | StockTakeListComponent | STOCK_TAKE_VIEW | Stock Takes | permissionGuard |
| /admin/stock-take/:id | StockTakeDetailComponent | STOCK_TAKE_VIEW | Stock Take | permissionGuard |
| /** | redirect to dashboard | - | - | - |

Unknown routes redirect to `/dashboard`. All page components are lazy-loaded with `loadComponent`.

### 6.3 Guards, interceptors and state

- `authGuard`: token present and unexpired. `permissionGuard`: waits for `GET /me` and checks `route.data.permission`, otherwise redirects silently to `/dashboard`. `posSessionGuard`: store and terminal chosen.
- `jwtInterceptor` adds `Authorization: Bearer <token>` to every request; `errorInterceptor` shows a snackbar for errors and clears the session on 401 (not for `/auth/login`).
- State is held in services with signals; the JWT is in `localStorage`, the POS session (store and terminal) in `sessionStorage`.
- Dashboard widgets are declared in `features/dashboard/dashboard-widgets.config.ts`; each needs a permission and calls its own `/dashboard/*` endpoint.

### 6.4 API services

| Service class | File |
|---|---|
| AuthService | core/services/auth.service.ts |
| BusinessTypeService | core/services/business-type.service.ts |
| CategoryService | core/services/category.service.ts |
| ConfigService | core/services/config.service.ts |
| CustomerService | core/services/customer.service.ts |
| DashboardFilterService | core/services/dashboard-filter.service.ts |
| DashboardService | core/services/dashboard.service.ts |
| InventoryService | core/services/inventory.service.ts |
| LayoutService | core/services/layout.service.ts |
| NotificationCenterService | core/services/notification-center.service.ts |
| OrganizationService | core/services/organization.service.ts |
| PermissionService | core/services/permission.service.ts |
| PosSessionService | core/services/pos-session.service.ts |
| PriceListService | core/services/price-list.service.ts |
| ProductPriceService | core/services/product-price.service.ts |
| ProductService | core/services/product.service.ts |
| PurchaseReceiptService | core/services/purchase-receipt.service.ts |
| RoleService | core/services/role.service.ts |
| SaleService | core/services/sale.service.ts |
| StockAdjustmentService | core/services/stock-adjustment.service.ts |
| StockTakeService | core/services/stock-take.service.ts |
| StockTransferService | core/services/stock-transfer.service.ts |
| StoreService | core/services/store.service.ts |
| TaxComponentService | core/services/tax-component.service.ts |
| TaxGroupService | core/services/tax-group.service.ts |
| TerminalService | core/services/terminal.service.ts |
| TokenService | core/services/token.service.ts |
| UserDisplayService | core/services/user-display.service.ts |
| UserService | core/services/user.service.ts |

All 113 backend endpoints are called by name from these services except `GET /api/v1/business-types/{id}` (no client method). Service methods that no component calls: 11 `getById` methods, 3 delete-draft methods and `GET /me` (called by `AuthService` itself). See [API documentation](POS_API_Documentation.md) section 6.

## 7. Data architecture

34 tables (see [Database documentation](POS_Database_Documentation.md)). Foreign-key graph (cardinality drawn as one-to-many from the referenced table):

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

## 8. Key flows

### 8.1 Start-up
1. Spring Boot starts with profile `local` unless overridden.  2. Flyway applies pending scripts (`db/migration`; also `db/seed-dev` under `local`).  3. Hibernate validates the schema against 34 entities.  4. `SuperAdminBootstrapRunner` creates the first SUPER_ADMIN from `BOOTSTRAP_ADMIN_*` if none exists (needs the SUPER_ADMIN role row).  5. Tomcat listens on 8080.

### 8.2 Login
`POST /auth/login` -> JWT; `GET /me` -> roles, permissions, store scope; the shell builds the menu and widgets; every call carries the token; a 401 clears the session.

### 8.3 POS sale

```text
session picker (store + terminal)            -> GET /stores, GET /terminals
create draft                                  -> POST /sales
add / change / remove lines (search, barcode) -> POST/PUT/DELETE /sales/{id}/lines
discount, hold, resume                        -> PUT /sales/{id}/discount, POST .../hold, POST .../resume
add payments (split tender)                   -> POST /sales/{saleId}/payments
complete                                      -> POST /sales/{id}/complete
   atomic: assign invoice number -> deduct stock via InventoryService -> status COMPLETED
receipt dialog                                -> window.print(); POST /sales/{saleId}/notifications (stub)
```

### 8.4 Inventory
Purchase receipt `receive`, stock transfer `complete`, stock adjustment, stock take `complete` and sale `complete` all call `InventoryService.applyStockChange`, which locks the `inventory` row and appends a ledger row with `balance_after`.

### 8.5 Dashboard
Each widget calls its endpoint; the backend checks the widget permission, narrows data to the caller's organization and stores (own sales only without `DASHBOARD_SALES`), loads sale rows for the range and buckets them in Java in the store time zone.

## 9. Deployment architecture

| Aspect | Description | Basis |
|---|---|---|
| Deployment architecture | Browser -> nginx (80/443; TLS; static UI; /api/ proxy) -> Spring Boot jar on 127.0.0.1:8080 (systemd service) -> MySQL 8.4 (same host or private network). | Proposed (not defined in source) |
| What the source defines | An executable Spring Boot jar listening on 8080, a static Angular bundle, a MySQL schema managed by Flyway, and docker-compose for local MySQL. No production profile, Dockerfile, CI or server configuration exists in the source. | Existing |
| First test deployment | One Ubuntu VM with nginx, the jar under systemd as a normal user, MySQL on the same VM, plain HTTP. The 1 GB RAM size proved too small. | Observed |

File locations: workbook sheet 20 and [Production deployment guide](POS_Production_Deployment_Guide.md).

## 10. Known limitations

The most important items (full list in workbook sheet 17):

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
