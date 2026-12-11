# POS API Documentation

> **Status:** DRAFT - prepared with AI assistance; requires human review before use.
> **Version:** 1.0.0-draft | **Date:** 2026-11-04 | **Basis:** source code at commit `14a9c36` (branch `Develop`) plus the uncommitted working tree.
> **Tags:** **Existing** = defined in the source code; **Observed** = seen on the first test server; **Proposed** = recommendation, not in source; **TO BE CONFIRMED** = unknown. Placeholders such as `<your.domain>` are never real values.

## 1. Conventions

- **Base path:** `/api/v1`. Development base URL `http://localhost:8080`. In production nginx proxies `/api/` to the backend on the same origin.
- **Interactive docs:** Swagger UI `/swagger-ui.html` and OpenAPI JSON `/v3/api-docs` (public in every profile unless disabled with `SPRINGDOC_SWAGGER_UI_ENABLED=false` and `SPRINGDOC_API_DOCS_ENABLED=false`).
- **Authentication:** `Authorization: Bearer <JWT>` obtained from `POST /api/v1/auth/login`. Public: `/api/v1/auth/**`, Swagger UI, `/v3/api-docs/**`, `/actuator/health`, `/actuator/info`.
- **Authorization:** each method needs the listed permission (`hasAuthority`); some also check store / terminal scope or apply the privilege-escalation guard.
- **Pagination:** list endpoints that return a page accept Spring `Pageable` parameters `page` (0-based), `size`, `sort=<field>,<asc|desc>`. The page JSON shape is Spring Data's (TO BE CONFIRMED against a live response; the application logs a `PageImpl` serialization warning).
- **Envelope:**

```json
Success: { "success": true,  "message": "Success", "data": <payload> }
Failure: { "success": false, "message": "...", "errorCode": "...", "errors": [ { "field": "...", "message": "..." } ] }
```

### Error responses

| HTTP | errorCode | When |
|---|---|---|
| 400 | VALIDATION_ERROR | Bean Validation failed (errors[] lists fields) |
| 400 | INVALID_REQUEST | Missing or malformed parameter / body, wrong type |
| 400 | (from the exception) | Business-rule violation (BusinessException) |
| 401 | AUTHENTICATION_FAILED | Missing, invalid or expired token; bad credentials |
| 403 | ACCESS_DENIED | Authenticated but lacks the permission or store scope |
| 404 | (from the exception) | Resource not found (ResourceNotFoundException) |
| 409 | (from the exception) / DATA_INTEGRITY_VIOLATION | Duplicate resource or database constraint conflict |
| 500 | INTERNAL_ERROR | Unexpected error (also lock/deadlock exceptions today) |

## 2. Endpoint index

113 endpoints in 27 controllers. The 'UI caller' column lists the Angular components that reach the endpoint through its service; `(no UI caller)` means the backend endpoint exists but no screen uses it.

### auth

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `POST /api/v1/auth/login` | Public | - | LoginRequest { username: String [NotBlank]; password: String [NotBlank] } | 200 LoginResponse | LoginComponent | Public. No lockout or rate limit. |
| `POST /api/v1/auth/logout` | Public | - | - | 200 Void | PosLayoutComponent, TopbarComponent | Audit row only; the token stays valid until it expires. |
| `GET /api/v1/me` | Any authenticated user (no permission code) | - | - | 200 MeResponse | AuthService | Authenticated only (no permission code); called by AuthService. |

### organization

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/business-types` | Any authenticated user (no permission code) | - | - | 200 List<BusinessTypeResponse> | ConfigurationFormDialogComponent, ConfigurationResolvePanelComponent, StoreFormDialogComponent | DEFECT: API returns a plain list; the UI expects a page - the business-type select stays empty. |
| `GET /api/v1/business-types/{id}` | Any authenticated user (no permission code) | path: {id} (Long) | - | 200 BusinessTypeResponse | (no UI caller) |  |
| `GET /api/v1/organizations` | Permission ORGANIZATION_VIEW | query: page, size, sort (Spring Pageable) | - | 200 Page<OrganizationResponse> | CategoryFormDialogComponent, ConfigurationFormDialogComponent, ConfigurationResolvePanelComponent, CustomerFormDialogComponent, OrganizationListComponent, PriceListFormDialogComponent, ProductFormDialogComponent, StoreFormDialogComponent, TaxComponentFormDialogComponent, TaxGroupFormDialogComponent, UserFormDialogComponent |  |
| `GET /api/v1/organizations/{id}` | Permission ORGANIZATION_VIEW | path: {id} (Long) | - | 200 OrganizationResponse | (no UI caller) |  |
| `POST /api/v1/organizations` | Permission ORGANIZATION_CREATE | - | CreateOrganizationRequest { code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; legalName: String [Size(max=200)]; taxRegistrationNo: String [Size(max=50)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; ... (full field list in the DTO appendix) } | 201 OrganizationResponse | OrganizationFormDialogComponent |  |
| `PUT /api/v1/organizations/{id}` | Permission ORGANIZATION_UPDATE | path: {id} (Long) | UpdateOrganizationRequest { name: String [NotBlank, Size(max=150)]; legalName: String [Size(max=200)]; taxRegistrationNo: String [Size(max=50)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; contactEmail: String [Email, Size(max=150)]; ... (full field list in the DTO appendix) } | 200 OrganizationResponse | OrganizationFormDialogComponent, OrganizationListComponent |  |

### store

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/stores` | Permission STORE_VIEW; caller store-scope resolution | query: page, size, sort (Spring Pageable) | - | 200 Page<StoreResponse> | ConfigurationFormDialogComponent, ConfigurationResolvePanelComponent, InventoryListComponent, InventoryTransactionListComponent, PurchaseReceiptDetailComponent, PurchaseReceiptListComponent, StockAdjustmentFormDialogComponent, StockTakeDetailComponent, StockTakeListComponent, StockTransferDetailComponent, StockTransferListComponent, StoreListComponent, StoreSelectorComponent, TerminalFormDialogComponent, UserFormDialogComponent |  |
| `GET /api/v1/stores/{id}` | Permission STORE_VIEW; store access check | path: {id} (Long) | - | 200 StoreResponse | (no UI caller) |  |
| `POST /api/v1/stores` | Permission STORE_CREATE | - | CreateStoreRequest { organizationId: Long [NotNull]; businessTypeId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; phone: String [Size(max=30)]; ... (full field list in the DTO appendix) } | 201 StoreResponse | StoreFormDialogComponent |  |
| `PUT /api/v1/stores/{id}` | Permission STORE_UPDATE; store access check | path: {id} (Long) | UpdateStoreRequest { name: String [NotBlank, Size(max=150)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; phone: String [Size(max=30)]; email: String [Email, Size(max=150)]; timezone: String [Size(max=50)]; active: Boolean; defaultPriceListId: Long } | 200 StoreResponse | StoreFormDialogComponent, StoreListComponent |  |

### terminal

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/terminals` | Permission TERMINAL_VIEW; caller store-scope resolution | query: storeId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<TerminalResponse> | ConfigurationFormDialogComponent, ConfigurationResolvePanelComponent, TerminalListComponent |  |
| `GET /api/v1/terminals/{id}` | Permission TERMINAL_VIEW; terminal access check | path: {id} (Long) | - | 200 TerminalResponse | (no UI caller) |  |
| `POST /api/v1/terminals` | Permission TERMINAL_CREATE; store access check | - | CreateTerminalRequest { storeId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; terminalType: TerminalType [NotNull]; deviceIdentifier: String [Size(max=100)] } | 201 TerminalResponse | TerminalFormDialogComponent |  |
| `PUT /api/v1/terminals/{id}` | Permission TERMINAL_UPDATE; terminal access check | path: {id} (Long) | UpdateTerminalRequest { name: String [NotBlank, Size(max=150)]; terminalType: TerminalType [NotNull]; deviceIdentifier: String [Size(max=100)]; active: Boolean } | 200 TerminalResponse | TerminalFormDialogComponent, TerminalListComponent |  |

### role

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/permissions` | Permission ROLE_VIEW | - | - | 200 List<PermissionResponse> | RoleFormDialogComponent |  |
| `GET /api/v1/roles` | Permission ROLE_VIEW | query: page, size, sort (Spring Pageable) | - | 200 Page<RoleResponse> | RoleListComponent, UserFormDialogComponent |  |
| `GET /api/v1/roles/{id}` | Permission ROLE_VIEW | path: {id} (Long) | - | 200 RoleResponse | (no UI caller) |  |
| `POST /api/v1/roles` | Permission ROLE_CREATE; privilege-escalation guard | - | CreateRoleRequest { code: String [NotBlank, Size(max=50)]; name: String [NotBlank, Size(max=100)]; description: String [Size(max=500)]; permissionCodes: List<String> } | 201 RoleResponse | RoleFormDialogComponent |  |
| `PUT /api/v1/roles/{id}` | Permission ROLE_UPDATE; privilege-escalation guard | path: {id} (Long) | UpdateRoleRequest { name: String [NotBlank, Size(max=100)]; description: String [Size(max=500)]; permissionCodes: List<String> } | 200 RoleResponse | RoleFormDialogComponent |  |

### user

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/users` | Permission USER_VIEW | query: page, size, sort (Spring Pageable) | - | 200 Page<UserResponse> | UserListComponent |  |
| `GET /api/v1/users/{id}` | Permission USER_VIEW | path: {id} (Long) | - | 200 UserResponse | (no UI caller) |  |
| `POST /api/v1/users` | Permission USER_CREATE; privilege-escalation guard | - | CreateUserRequest { username: String [NotBlank, Size(min=3,max=50)]; email: String [NotBlank, Email, Size(max=150)]; password: String [NotBlank, Size(min=8,max=100)]; firstName: String [NotBlank, Size(max=100)]; lastName: String [NotBlank, Size(max=100)]; phone: String [Size(max=30)]; organizationId: Long; allStoreAccess: Boolean [NotNull]; storeIds: List<Long>; roleCodes: List<String> } | 201 UserResponse | UserFormDialogComponent |  |
| `PUT /api/v1/users/{id}` | Permission USER_UPDATE; privilege-escalation guard | path: {id} (Long) | UpdateUserRequest { firstName: String [NotBlank, Size(max=100)]; lastName: String [NotBlank, Size(max=100)]; phone: String [Size(max=30)]; organizationId: Long; allStoreAccess: Boolean [NotNull]; active: Boolean [NotNull]; accountLocked: Boolean [NotNull]; storeIds: List<Long>; roleCodes: List<String> } | 200 UserResponse | UserFormDialogComponent, UserListComponent |  |

### configuration

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/config` | Permission CONFIGURATION_VIEW | query: scopeType (ScopeType, optional)<br>query: scopeId (Long, optional)<br>query: key (String, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<ConfigurationResponse> | ConfigurationListComponent |  |
| `GET /api/v1/config/{key}` | Permission CONFIGURATION_VIEW; store access check, terminal access check | path: {key} (String)<br>query: terminalId (Long, optional)<br>query: storeId (Long, optional)<br>query: organizationId (Long, optional)<br>query: businessTypeId (Long, optional) | - | 200 ResolvedConfig | ConfigurationResolvePanelComponent |  |
| `POST /api/v1/config` | Permission CONFIGURATION_CREATE | - | CreateConfigurationRequest { configKey: String [NotBlank, Size(max=100)]; configValue: String [NotBlank, Size(max=1000)]; dataType: DataType [NotNull]; scopeType: ScopeType [NotNull]; scopeId: /* * Required even for GLOBAL scope - callers must pass the sentinel 0 * (see AppConfiguration.GLOBAL_SCOPE_ID) rather than leaving it null. */ @NotNull Long; description: String [Size(max=500)] } | 201 ConfigurationResponse | ConfigurationFormDialogComponent |  |
| `PUT /api/v1/config/{id}` | Permission CONFIGURATION_UPDATE | path: {id} (Long) | UpdateConfigurationRequest { configValue: String [NotBlank, Size(max=1000)]; description: String [Size(max=500)]; active: Boolean [NotNull] } | 200 ConfigurationResponse | ConfigurationFormDialogComponent, ConfigurationListComponent |  |

### category

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/categories` | Permission CATEGORY_VIEW | query: organizationId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<CategoryResponse> | CategoryFormDialogComponent, CategoryListComponent, ProductFormDialogComponent |  |
| `GET /api/v1/categories/{id}` | Permission CATEGORY_VIEW | path: {id} (Long) | - | 200 CategoryResponse | (no UI caller) |  |
| `POST /api/v1/categories` | Permission CATEGORY_CREATE | - | CreateCategoryRequest { organizationId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; parentCategoryId: Long } | 201 CategoryResponse | CategoryFormDialogComponent |  |
| `PUT /api/v1/categories/{id}` | Permission CATEGORY_UPDATE | path: {id} (Long) | UpdateCategoryRequest { name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; parentCategoryId: Long; active: Boolean } | 200 CategoryResponse | CategoryFormDialogComponent, CategoryListComponent |  |

### product

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/products` | Permission PRODUCT_VIEW | query: organizationId (Long, optional)<br>query: categoryId (Long, optional)<br>query: search (String, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<ProductResponse> | ProductListComponent, ProductPriceFormDialogComponent, ProductSearchComponent |  |
| `GET /api/v1/products/{id}` | Permission PRODUCT_VIEW | path: {id} (Long) | - | 200 ProductResponse | (no UI caller) |  |
| `GET /api/v1/products/lookup` | Permission PRODUCT_VIEW | query: organizationId (Long)<br>query: code (String) | - | 200 ProductResponse | ProductSearchComponent | Exact sku/barcode match; no active / sale-enabled filter. |
| `POST /api/v1/products` | Permission PRODUCT_CREATE | - | CreateProductRequest { organizationId: Long [NotNull]; categoryId: Long [NotNull]; taxGroupId: Long; sku: String [NotBlank, Size(max=50)]; barcode: String [Size(max=50)]; name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; brand: String [Size(max=100)]; uom: UnitOfMeasure [NotNull]; saleEnabled: Boolean; purchaseEnabled: Boolean } | 201 ProductResponse | ProductFormDialogComponent |  |
| `PUT /api/v1/products/{id}` | Permission PRODUCT_UPDATE | path: {id} (Long) | UpdateProductRequest { categoryId: Long [NotNull]; taxGroupId: Long; barcode: String [Size(max=50)]; name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; brand: String [Size(max=100)]; uom: UnitOfMeasure [NotNull]; saleEnabled: Boolean; purchaseEnabled: Boolean; active: Boolean } | 200 ProductResponse | ProductFormDialogComponent, ProductListComponent |  |

### tax

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/tax-components` | Permission TAX_VIEW | query: organizationId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<TaxComponentResponse> | TaxComponentListComponent, TaxGroupFormDialogComponent |  |
| `GET /api/v1/tax-components/{id}` | Permission TAX_VIEW | path: {id} (Long) | - | 200 TaxComponentResponse | (no UI caller) |  |
| `POST /api/v1/tax-components` | Permission TAX_CREATE | - | CreateTaxComponentRequest { organizationId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; taxType: TaxType [NotNull]; percentage: BigDecimal [NotNull, PositiveOrZero, DecimalMax("100.00")] } | 201 TaxComponentResponse | TaxComponentFormDialogComponent |  |
| `PUT /api/v1/tax-components/{id}` | Permission TAX_UPDATE | path: {id} (Long) | UpdateTaxComponentRequest { name: String [NotBlank, Size(max=150)]; taxType: TaxType [NotNull]; percentage: BigDecimal [NotNull, PositiveOrZero, DecimalMax("100.00")]; active: Boolean } | 200 TaxComponentResponse | TaxComponentFormDialogComponent, TaxComponentListComponent |  |
| `GET /api/v1/tax-groups` | Permission TAX_VIEW | query: organizationId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<TaxGroupResponse> | ProductFormDialogComponent, TaxGroupListComponent |  |
| `GET /api/v1/tax-groups/{id}` | Permission TAX_VIEW | path: {id} (Long) | - | 200 TaxGroupResponse | (no UI caller) |  |
| `POST /api/v1/tax-groups` | Permission TAX_CREATE | - | CreateTaxGroupRequest { organizationId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; componentIds: List<Long> } | 201 TaxGroupResponse | TaxGroupFormDialogComponent |  |
| `PUT /api/v1/tax-groups/{id}` | Permission TAX_UPDATE | path: {id} (Long) | UpdateTaxGroupRequest { name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; componentIds: List<Long>; active: Boolean; inclusive: Boolean } | 200 TaxGroupResponse | TaxGroupFormDialogComponent, TaxGroupListComponent |  |

### pricing

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/price-lists` | Permission PRICING_VIEW | query: organizationId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<PriceListResponse> | PriceListListComponent, ProductPriceFormDialogComponent, StoreFormDialogComponent |  |
| `GET /api/v1/price-lists/{id}` | Permission PRICING_VIEW | path: {id} (Long) | - | 200 PriceListResponse | (no UI caller) |  |
| `POST /api/v1/price-lists` | Permission PRICING_CREATE | - | CreatePriceListRequest { organizationId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; effectiveFrom: LocalDate; effectiveTo: LocalDate } | 201 PriceListResponse | PriceListFormDialogComponent |  |
| `PUT /api/v1/price-lists/{id}` | Permission PRICING_UPDATE | path: {id} (Long) | UpdatePriceListRequest { name: String [NotBlank, Size(max=150)]; description: String [Size(max=500)]; effectiveFrom: LocalDate; effectiveTo: LocalDate; active: Boolean } | 200 PriceListResponse | PriceListFormDialogComponent, PriceListListComponent |  |
| `GET /api/v1/product-prices` | Permission PRICING_VIEW | query: priceListId (Long, optional)<br>query: productId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<ProductPriceResponse> | ProductPriceListComponent |  |
| `GET /api/v1/product-prices/{id}` | Permission PRICING_VIEW | path: {id} (Long) | - | 200 ProductPriceResponse | (no UI caller) |  |
| `POST /api/v1/product-prices` | Permission PRICING_CREATE | - | CreateProductPriceRequest { priceListId: Long [NotNull]; productId: Long [NotNull]; basePrice: BigDecimal [NotNull, PositiveOrZero]; sellingPrice: BigDecimal [NotNull, PositiveOrZero]; effectiveFrom: LocalDate; effectiveTo: LocalDate } | 201 ProductPriceResponse | ProductPriceFormDialogComponent |  |
| `PUT /api/v1/product-prices/{id}` | Permission PRICING_UPDATE | path: {id} (Long) | UpdateProductPriceRequest { basePrice: BigDecimal [NotNull, PositiveOrZero]; sellingPrice: BigDecimal [NotNull, PositiveOrZero]; effectiveFrom: LocalDate; effectiveTo: LocalDate; active: Boolean } | 200 ProductPriceResponse | ProductPriceFormDialogComponent, ProductPriceListComponent |  |

### customer

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/customers` | Permission CUSTOMER_VIEW | query: organizationId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<CustomerResponse> | CustomerListComponent |  |
| `GET /api/v1/customers/{id}` | Permission CUSTOMER_VIEW | path: {id} (Long) | - | 200 CustomerResponse | PosSaleComponent |  |
| `GET /api/v1/customers/lookup` | Permission CUSTOMER_VIEW | query: organizationId (Long)<br>query: mobile (String) | - | 200 List<CustomerResponse> | CustomerSearchComponent |  |
| `POST /api/v1/customers` | Permission CUSTOMER_CREATE | - | CreateCustomerRequest { organizationId: Long [NotNull]; code: String [NotBlank, Size(max=30)]; name: String [NotBlank, Size(max=150)]; mobile: String [NotBlank, Size(max=20)]; email: String [Email, Size(max=150)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; ... (full field list in the DTO appendix) } | 201 CustomerResponse | CustomerFormDialogComponent |  |
| `PUT /api/v1/customers/{id}` | Permission CUSTOMER_UPDATE | path: {id} (Long) | UpdateCustomerRequest { name: String [NotBlank, Size(max=150)]; mobile: String [NotBlank, Size(max=20)]; email: String [Email, Size(max=150)]; addressLine1: String [Size(max=150)]; addressLine2: String [Size(max=150)]; city: String [Size(max=100)]; state: String [Size(max=100)]; country: String [Size(max=100)]; postalCode: String [Size(max=20)]; taxRegistrationNo: String [Size(max=50)]; ... (full field list in the DTO appendix) } | 200 CustomerResponse | CustomerFormDialogComponent, CustomerListComponent |  |

### sale

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `POST /api/v1/sales` | Permission SALES_CREATE; store access check, terminal access check | - | CreateSaleRequest { storeId: Long [NotNull]; terminalId: Long [NotNull]; customerId: Long; notes: String [Size(max=500)] } | 201 SaleResponse | PosSaleComponent |  |
| `GET /api/v1/sales` | Permission SALES_VIEW; terminal access check, caller store-scope resolution | query: status (SaleStatus, optional)<br>query: storeId (Long, optional)<br>query: terminalId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<SaleResponse> | HeldBillsListComponent | Filters: status, store, terminal only; UI history uses /dashboard/recent-transactions. |
| `GET /api/v1/sales/{id}` | Permission SALES_VIEW; store access check, terminal access check | path: {id} (Long) | - | 200 SaleResponse | PaymentDialogComponent, PosSaleComponent, TransactionDetailDialogComponent |  |
| `POST /api/v1/sales/{id}/lines` | Permission SALES_CREATE; store/terminal access check (helper), inline authority check | path: {id} (Long) | AddSaleLineRequest { productId: Long [NotNull]; quantity: BigDecimal [NotNull, DecimalMin(value="0.001",message="quantitymustbegreaterthanzero")]; unitPrice: BigDecimal; discountAmount: BigDecimal [DecimalMin(value="0",message="discountAmountcannotbenegative")] } | 200 SaleResponse | PosSaleComponent |  |
| `PUT /api/v1/sales/{id}/lines/{lineId}` | Permission SALES_UPDATE; store/terminal access check (helper), inline authority check | path: {id} (Long)<br>path: {lineId} (Long) | UpdateSaleLineRequest { quantity: BigDecimal [DecimalMin(value="0.001",message="quantitymustbegreaterthanzero")]; unitPrice: BigDecimal; discountAmount: BigDecimal [DecimalMin(value="0",message="discountAmountcannotbenegative")] } | 200 SaleResponse | PosSaleComponent |  |
| `DELETE /api/v1/sales/{id}/lines/{lineId}` | Permission SALES_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | - | 200 SaleResponse | PosSaleComponent |  |
| `PUT /api/v1/sales/{id}/discount` | Permission SALES_UPDATE; store/terminal access check (helper) | path: {id} (Long) | UpdateSaleDiscountRequest { discountAmount: BigDecimal [NotNull, DecimalMin(value="0",message="discountAmountcannotbenegative")] } | 200 SaleResponse | PosSaleComponent |  |
| `POST /api/v1/sales/{id}/hold` | Permission SALES_UPDATE; store/terminal access check (helper) | path: {id} (Long) | - | 200 SaleResponse | PaymentDialogComponent, PosSaleComponent |  |
| `POST /api/v1/sales/{id}/resume` | Permission SALES_UPDATE; store/terminal access check (helper) | path: {id} (Long) | - | 200 SaleResponse | HeldBillsListComponent |  |
| `POST /api/v1/sales/{id}/complete` | Permission SALES_COMPLETE; store/terminal access check (helper) | path: {id} (Long) | - | 200 CompleteSaleResponse | PaymentDialogComponent | Idempotent; atomic with invoice number and stock deduction. |

### payment

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `POST /api/v1/sales/{saleId}/payments` | Permission PAYMENT_CREATE; store/terminal access check (helper) | path: {saleId} (Long) | CreatePaymentRequest { paymentMethod: PaymentMethod [NotNull]; amount: BigDecimal [NotNull, DecimalMin(value="0.01",message="amountmustbegreaterthanzero")]; referenceNumber: String [Size(max=100)] } | 201 PaymentResponse | PaymentDialogComponent | No idempotency key; no over-payment check. |
| `GET /api/v1/sales/{saleId}/payments` | Permission PAYMENT_VIEW; store/terminal access check (helper) | path: {saleId} (Long)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<PaymentResponse> | PaymentDialogComponent | DEFECT: UI types the response as an array; API returns a Page - breaks the payment dialog. |

### notification

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `POST /api/v1/sales/{saleId}/notifications` | Permission SALES_VIEW; store access check, terminal access check | path: {saleId} (Long) | SendNotificationRequest { channel: NotificationChannel [NotNull] } | 201 NotificationLogResponse | ReceiptDialogComponent | Stub provider: logs and records SENT, sends nothing. |

### inventory

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/inventory` | Permission INVENTORY_VIEW; caller store-scope resolution | query: storeId (Long, optional)<br>query: productId (Long, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<InventoryResponse> | InventoryListComponent |  |
| `GET /api/v1/inventory-transactions` | Permission INVENTORY_VIEW; caller store-scope resolution | query: storeId (Long, optional)<br>query: productId (Long, optional)<br>query: type (InventoryTransactionType, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<InventoryTransactionResponse> | InventoryTransactionListComponent |  |
| `GET /api/v1/stock-adjustments` | Permission INVENTORY_VIEW; caller store-scope resolution | query: storeId (Long, optional)<br>query: productId (Long, optional)<br>query: adjustmentType (StockAdjustmentType, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<StockAdjustmentResponse> | StockAdjustmentListComponent |  |
| `POST /api/v1/stock-adjustments` | Permission INVENTORY_ADJUST; store access check | - | CreateStockAdjustmentRequest { storeId: Long [NotNull]; productId: Long [NotNull]; adjustmentType: StockAdjustmentType [NotNull]; quantityChange: BigDecimal [NotNull]; reason: String [NotBlank, Size(max=500)] } | 201 StockAdjustmentResponse | StockAdjustmentFormDialogComponent |  |

### purchase

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/purchase-receipts` | Permission PURCHASE_VIEW; caller store-scope resolution | query: organizationId (Long, optional)<br>query: storeId (Long, optional)<br>query: status (PurchaseReceiptStatus, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<PurchaseReceiptResponse> | PurchaseReceiptListComponent |  |
| `GET /api/v1/purchase-receipts/{id}` | Permission PURCHASE_VIEW; store access check | path: {id} (Long) | - | 200 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |
| `POST /api/v1/purchase-receipts` | Permission PURCHASE_CREATE; store access check | - | CreatePurchaseReceiptRequest { organizationId: Long [NotNull]; storeId: Long [NotNull]; supplierName: String [NotBlank, Size(max=150)]; receiptNumber: String [NotBlank, Size(max=30)]; receiptDate: LocalDate [NotNull] } | 201 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |
| `PUT /api/v1/purchase-receipts/{id}` | Permission PURCHASE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | UpdatePurchaseReceiptRequest { supplierName: String [NotBlank, Size(max=150)]; receiptNumber: String [NotBlank, Size(max=30)]; receiptDate: LocalDate [NotNull] } | 200 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |
| `DELETE /api/v1/purchase-receipts/{id}` | Permission PURCHASE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | - | 200 Void | (no UI caller) |  |
| `POST /api/v1/purchase-receipts/{id}/lines` | Permission PURCHASE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | CreatePurchaseReceiptLineRequest { productId: Long [NotNull]; quantity: BigDecimal [NotNull, DecimalMin(value="0.001")]; unitCost: BigDecimal [NotNull, DecimalMin(value="0.00")] } | 201 PurchaseReceiptResponse | PurchaseReceiptDetailComponent | UI shows add-line for PURCHASE_CREATE; API requires PURCHASE_UPDATE. |
| `PUT /api/v1/purchase-receipts/{id}/lines/{lineId}` | Permission PURCHASE_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | UpdatePurchaseReceiptLineRequest { quantity: BigDecimal [NotNull, DecimalMin(value="0.001")]; unitCost: BigDecimal [NotNull, DecimalMin(value="0.00")] } | 200 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |
| `DELETE /api/v1/purchase-receipts/{id}/lines/{lineId}` | Permission PURCHASE_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | - | 200 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |
| `POST /api/v1/purchase-receipts/{id}/receive` | Permission PURCHASE_RECEIVE; store/terminal access check (helper) | path: {id} (Long) | - | 200 PurchaseReceiptResponse | PurchaseReceiptDetailComponent |  |

### stocktransfer

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/stock-transfers` | Permission TRANSFER_VIEW; caller store-scope resolution | query: organizationId (Long, optional)<br>query: storeId (Long, optional)<br>query: status (StockTransferStatus, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<StockTransferResponse> | StockTransferListComponent |  |
| `GET /api/v1/stock-transfers/{id}` | Permission TRANSFER_VIEW | path: {id} (Long) | - | 200 StockTransferResponse | StockTransferDetailComponent |  |
| `POST /api/v1/stock-transfers` | Permission TRANSFER_CREATE; store access check | - | CreateStockTransferRequest { organizationId: Long [NotNull]; transferNumber: String [NotBlank, Size(max=30)]; fromStoreId: Long [NotNull]; toStoreId: Long [NotNull]; transferDate: LocalDate [NotNull] } | 201 StockTransferResponse | StockTransferDetailComponent |  |
| `PUT /api/v1/stock-transfers/{id}` | Permission TRANSFER_UPDATE; store access check | path: {id} (Long) | UpdateStockTransferRequest { transferNumber: String [NotBlank, Size(max=30)]; fromStoreId: Long [NotNull]; toStoreId: Long [NotNull]; transferDate: LocalDate [NotNull] } | 200 StockTransferResponse | StockTransferDetailComponent |  |
| `DELETE /api/v1/stock-transfers/{id}` | Permission TRANSFER_UPDATE; store/terminal access check (helper) | path: {id} (Long) | - | 200 Void | (no UI caller) |  |
| `POST /api/v1/stock-transfers/{id}/lines` | Permission TRANSFER_UPDATE; store/terminal access check (helper) | path: {id} (Long) | CreateStockTransferLineRequest { productId: Long [NotNull]; quantity: BigDecimal [NotNull, DecimalMin(value="0.001")] } | 201 StockTransferResponse | StockTransferDetailComponent | UI shows add-line for TRANSFER_CREATE; API requires TRANSFER_UPDATE. |
| `PUT /api/v1/stock-transfers/{id}/lines/{lineId}` | Permission TRANSFER_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | UpdateStockTransferLineRequest { quantity: BigDecimal [NotNull, DecimalMin(value="0.001")] } | 200 StockTransferResponse | StockTransferDetailComponent |  |
| `DELETE /api/v1/stock-transfers/{id}/lines/{lineId}` | Permission TRANSFER_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | - | 200 StockTransferResponse | StockTransferDetailComponent |  |
| `POST /api/v1/stock-transfers/{id}/complete` | Permission TRANSFER_COMPLETE; store/terminal access check (helper) | path: {id} (Long) | - | 200 StockTransferResponse | StockTransferDetailComponent |  |

### stocktake

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/stock-takes` | Permission STOCK_TAKE_VIEW; caller store-scope resolution | query: organizationId (Long, optional)<br>query: storeId (Long, optional)<br>query: status (StockTakeStatus, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<StockTakeResponse> | StockTakeListComponent |  |
| `GET /api/v1/stock-takes/{id}` | Permission STOCK_TAKE_VIEW; store access check | path: {id} (Long) | - | 200 StockTakeResponse | StockTakeDetailComponent |  |
| `POST /api/v1/stock-takes` | Permission STOCK_TAKE_CREATE; store access check | - | CreateStockTakeRequest { organizationId: Long [NotNull]; storeId: Long [NotNull]; stockTakeNumber: String [NotBlank, Size(max=30)]; stockTakeDate: LocalDate [NotNull] } | 201 StockTakeResponse | StockTakeDetailComponent |  |
| `PUT /api/v1/stock-takes/{id}` | Permission STOCK_TAKE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | UpdateStockTakeRequest { stockTakeNumber: String [NotBlank, Size(max=30)]; stockTakeDate: LocalDate [NotNull] } | 200 StockTakeResponse | StockTakeDetailComponent |  |
| `DELETE /api/v1/stock-takes/{id}` | Permission STOCK_TAKE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | - | 200 Void | (no UI caller) |  |
| `POST /api/v1/stock-takes/{id}/lines` | Permission STOCK_TAKE_UPDATE; store/terminal access check (helper) | path: {id} (Long) | CreateStockTakeLineRequest { productId: Long [NotNull]; countedQuantity: BigDecimal [NotNull, DecimalMin(value="0.000")] } | 201 StockTakeResponse | StockTakeDetailComponent | UI shows add-line for STOCK_TAKE_CREATE; API requires STOCK_TAKE_UPDATE. |
| `PUT /api/v1/stock-takes/{id}/lines/{lineId}` | Permission STOCK_TAKE_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | UpdateStockTakeLineRequest { countedQuantity: BigDecimal [NotNull, DecimalMin(value="0.000")] } | 200 StockTakeResponse | StockTakeDetailComponent |  |
| `DELETE /api/v1/stock-takes/{id}/lines/{lineId}` | Permission STOCK_TAKE_UPDATE; store/terminal access check (helper) | path: {id} (Long)<br>path: {lineId} (Long) | - | 200 StockTakeResponse | StockTakeDetailComponent |  |
| `POST /api/v1/stock-takes/{id}/complete` | Permission STOCK_TAKE_COMPLETE; store/terminal access check (helper) | path: {id} (Long) | - | 200 StockTakeResponse | StockTakeDetailComponent |  |

### dashboard

| Endpoint | Authorization | Parameters | Request body | Success response | UI caller | Notes |
|---|---|---|---|---|---|---|
| `GET /api/v1/dashboard/kpis` | Permission DASHBOARD_VIEW | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional) | - | 200 KpiResponse | KpisWidgetComponent |  |
| `GET /api/v1/dashboard/sales-trend` | Permission DASHBOARD_SALES | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional)<br>query: granularity=DAY (TrendGranularity, optional) | - | 200 SalesTrendResponse | SalesOverviewWidgetComponent |  |
| `GET /api/v1/dashboard/hourly-sales` | Permission DASHBOARD_SALES | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional) | - | 200 HourlySalesResponse | HourlySalesWidgetComponent |  |
| `GET /api/v1/dashboard/sales-by-category` | Permission DASHBOARD_SALES | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional) | - | 200 CategorySalesResponse | CategorySalesWidgetComponent |  |
| `GET /api/v1/dashboard/payment-methods` | Permission DASHBOARD_FINANCIAL | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional) | - | 200 PaymentMethodsResponse | PaymentMethodsWidgetComponent |  |
| `GET /api/v1/dashboard/revenue-profit` | Permission DASHBOARD_PROFIT | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional) | - | 200 RevenueProfitResponse | RevenueProfitWidgetComponent |  |
| `GET /api/v1/dashboard/top-products` | Permission DASHBOARD_SALES | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional)<br>query: limit=5 (int, optional) | - | 200 TopProductsResponse | TopProductsWidgetComponent |  |
| `GET /api/v1/dashboard/recent-transactions` | Permission DASHBOARD_VIEW | query: from (LocalDate)<br>query: to (LocalDate)<br>query: storeId (Long, optional)<br>query: search (String, optional)<br>query: page, size, sort (Spring Pageable) | - | 200 Page<TransactionRow> | RecentTransactionsComponent |  |
| `GET /api/v1/dashboard/inventory-alerts` | Permission DASHBOARD_INVENTORY | query: storeId (Long, optional) | - | 200 InventoryAlertsResponse | InventoryAlertsWidgetComponent |  |

## 3. Permission codes

59 codes. A seed file in `db/seed-dev` means the code is loaded only under the `local` profile.

| Code | Module | Name (seed) | Created by | Endpoints using it |
|---|---|---|---|---|
| CATEGORY_CREATE | CATEGORY | Create Category | seed-dev/V14 | 1 |
| CATEGORY_UPDATE | CATEGORY | Update Category | seed-dev/V14 | 1 |
| CATEGORY_VIEW | CATEGORY | View Category | seed-dev/V14 | 2 |
| CONFIGURATION_CREATE | CONFIGURATION | Create Configuration | seed-dev/V6 | 1 |
| CONFIGURATION_UPDATE | CONFIGURATION | Update Configuration | seed-dev/V6 | 1 |
| CONFIGURATION_VIEW | CONFIGURATION | View Configuration | seed-dev/V6 | 2 |
| CUSTOMER_CREATE | CUSTOMER | Create Customer | seed-dev/V14 | 1 |
| CUSTOMER_UPDATE | CUSTOMER | Update Customer | seed-dev/V14 | 1 |
| CUSTOMER_VIEW | CUSTOMER | View Customer | seed-dev/V14 | 3 |
| DASHBOARD_FINANCIAL | DASHBOARD | (not seeded in any SQL file) | DBA review script docs/dashboard-rbac-seed-review.md | 1 |
| DASHBOARD_INVENTORY | DASHBOARD | (not seeded in any SQL file) | DBA review script docs/dashboard-rbac-seed-review.md | 1 |
| DASHBOARD_PROFIT | DASHBOARD | (not seeded in any SQL file) | DBA review script docs/dashboard-rbac-seed-review.md | 1 |
| DASHBOARD_SALES | DASHBOARD | (not seeded in any SQL file) | DBA review script docs/dashboard-rbac-seed-review.md | 4 |
| DASHBOARD_VIEW | DASHBOARD | (not seeded in any SQL file) | DBA review script docs/dashboard-rbac-seed-review.md | 2 |
| INVENTORY_ADJUST | INVENTORY | Adjust Inventory | seed-dev/V26 | 1 |
| INVENTORY_VIEW | INVENTORY | View Inventory | seed-dev/V26 | 3 |
| ORGANIZATION_CREATE | ORGANIZATION | Create Organization | seed-dev/V6 | 1 |
| ORGANIZATION_UPDATE | ORGANIZATION | Update Organization | seed-dev/V6 | 1 |
| ORGANIZATION_VIEW | ORGANIZATION | View Organization | seed-dev/V6 | 2 |
| PAYMENT_CREATE | PAYMENT | Create Payments | seed-dev/V20 | 1 |
| PAYMENT_VIEW | PAYMENT | View Payments | seed-dev/V20 | 1 |
| PRICING_CREATE | PRICING | Create Pricing | seed-dev/V14 | 2 |
| PRICING_UPDATE | PRICING | Update Pricing | seed-dev/V14 | 2 |
| PRICING_VIEW | PRICING | View Pricing | seed-dev/V14 | 4 |
| PRODUCT_CREATE | PRODUCT | Create Product | seed-dev/V14 | 1 |
| PRODUCT_UPDATE | PRODUCT | Update Product | seed-dev/V14 | 1 |
| PRODUCT_VIEW | PRODUCT | View Product | seed-dev/V14 | 3 |
| PURCHASE_CREATE | PURCHASE | Create Purchase Receipt | seed-dev/V26 | 1 |
| PURCHASE_RECEIVE | PURCHASE | Receive Purchase Receipt | seed-dev/V26 | 1 |
| PURCHASE_UPDATE | PURCHASE | Update Purchase Receipt | seed-dev/V26 | 5 |
| PURCHASE_VIEW | PURCHASE | View Purchase Receipt | seed-dev/V26 | 2 |
| ROLE_CREATE | ROLE | Create Role | seed-dev/V6 | 1 |
| ROLE_UPDATE | ROLE | Update Role | seed-dev/V6 | 1 |
| ROLE_VIEW | ROLE | View Role | seed-dev/V6 | 3 |
| SALES_COMPLETE | SALES | Complete Sales | seed-dev/V20 | 1 |
| SALES_CREATE | SALES | Create Sales | seed-dev/V20 | 2 |
| SALES_PRICE_OVERRIDE | SALES | Override Sale Price | seed-dev/V20 | 0 |
| SALES_UPDATE | SALES | Update Sales | seed-dev/V20 | 5 |
| SALES_VIEW | SALES | View Sales | seed-dev/V20 | 3 |
| STOCK_TAKE_COMPLETE | STOCK_TAKE | Complete Stock Take | seed-dev/V26 | 1 |
| STOCK_TAKE_CREATE | STOCK_TAKE | Create Stock Take | seed-dev/V26 | 1 |
| STOCK_TAKE_UPDATE | STOCK_TAKE | Update Stock Take | seed-dev/V26 | 5 |
| STOCK_TAKE_VIEW | STOCK_TAKE | View Stock Take | seed-dev/V26 | 2 |
| STORE_CREATE | STORE | Create Store | seed-dev/V6 | 1 |
| STORE_UPDATE | STORE | Update Store | seed-dev/V6 | 1 |
| STORE_VIEW | STORE | View Store | seed-dev/V6 | 2 |
| TAX_CREATE | TAX | Create Tax | seed-dev/V14 | 2 |
| TAX_UPDATE | TAX | Update Tax | seed-dev/V14 | 2 |
| TAX_VIEW | TAX | View Tax | seed-dev/V14 | 4 |
| TERMINAL_CREATE | TERMINAL | Create Terminal | seed-dev/V6 | 1 |
| TERMINAL_UPDATE | TERMINAL | Update Terminal | seed-dev/V6 | 1 |
| TERMINAL_VIEW | TERMINAL | View Terminal | seed-dev/V6 | 2 |
| TRANSFER_COMPLETE | TRANSFER | Complete Stock Transfer | seed-dev/V26 | 1 |
| TRANSFER_CREATE | TRANSFER | Create Stock Transfer | seed-dev/V26 | 1 |
| TRANSFER_UPDATE | TRANSFER | Update Stock Transfer | seed-dev/V26 | 5 |
| TRANSFER_VIEW | TRANSFER | View Stock Transfer | seed-dev/V26 | 2 |
| USER_CREATE | USER | Create User | seed-dev/V6 | 1 |
| USER_UPDATE | USER | Update User | seed-dev/V6 | 1 |
| USER_VIEW | USER | View User | seed-dev/V6 | 2 |

## 4. Request bodies (DTOs)

### LoginRequest

| Field | Type | Constraints |
|---|---|---|
| username | String | NotBlank |
| password | String | NotBlank |

### CreateCategoryRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| parentCategoryId | Long | - |

### UpdateCategoryRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| parentCategoryId | Long | - |
| active | Boolean | - |

### CreateConfigurationRequest

| Field | Type | Constraints |
|---|---|---|
| configKey | String | NotBlank, Size(max=100) |
| configValue | String | NotBlank, Size(max=1000) |
| dataType | DataType | NotNull |
| scopeType | ScopeType | NotNull |
| scopeId | /* * Required even for GLOBAL scope - callers must pass the sentinel 0 * (see AppConfiguration.GLOBAL_SCOPE_ID) rather than leaving it null. */ @NotNull Long | - |
| description | String | Size(max=500) |

### UpdateConfigurationRequest

| Field | Type | Constraints |
|---|---|---|
| configValue | String | NotBlank, Size(max=1000) |
| description | String | Size(max=500) |
| active | Boolean | NotNull |

### CreateCustomerRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| mobile | String | NotBlank, Size(max=20) |
| email | String | Email, Size(max=150) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| taxRegistrationNo | String | Size(max=50) |
| creditLimit | BigDecimal | PositiveOrZero |

### UpdateCustomerRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| mobile | String | NotBlank, Size(max=20) |
| email | String | Email, Size(max=150) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| taxRegistrationNo | String | Size(max=50) |
| creditLimit | BigDecimal | PositiveOrZero |
| active | Boolean | - |

### CreateStockAdjustmentRequest

| Field | Type | Constraints |
|---|---|---|
| storeId | Long | NotNull |
| productId | Long | NotNull |
| adjustmentType | StockAdjustmentType | NotNull |
| quantityChange | BigDecimal | NotNull |
| reason | String | NotBlank, Size(max=500) |

### SendNotificationRequest

| Field | Type | Constraints |
|---|---|---|
| channel | NotificationChannel | NotNull |

### CreateOrganizationRequest

| Field | Type | Constraints |
|---|---|---|
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| legalName | String | Size(max=200) |
| taxRegistrationNo | String | Size(max=50) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| contactEmail | String | Email, Size(max=150) |
| contactPhone | String | Size(max=30) |

### UpdateOrganizationRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| legalName | String | Size(max=200) |
| taxRegistrationNo | String | Size(max=50) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| contactEmail | String | Email, Size(max=150) |
| contactPhone | String | Size(max=30) |
| active | Boolean | - |

### CreatePaymentRequest

| Field | Type | Constraints |
|---|---|---|
| paymentMethod | PaymentMethod | NotNull |
| amount | BigDecimal | NotNull, DecimalMin(value="0.01",message="amountmustbegreaterthanzero") |
| referenceNumber | String | Size(max=100) |

### CreatePriceListRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |

### UpdatePriceListRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |
| active | Boolean | - |

### CreateProductPriceRequest

| Field | Type | Constraints |
|---|---|---|
| priceListId | Long | NotNull |
| productId | Long | NotNull |
| basePrice | BigDecimal | NotNull, PositiveOrZero |
| sellingPrice | BigDecimal | NotNull, PositiveOrZero |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |

### UpdateProductPriceRequest

| Field | Type | Constraints |
|---|---|---|
| basePrice | BigDecimal | NotNull, PositiveOrZero |
| sellingPrice | BigDecimal | NotNull, PositiveOrZero |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |
| active | Boolean | - |

### CreateProductRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| categoryId | Long | NotNull |
| taxGroupId | Long | - |
| sku | String | NotBlank, Size(max=50) |
| barcode | String | Size(max=50) |
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| brand | String | Size(max=100) |
| uom | UnitOfMeasure | NotNull |
| saleEnabled | Boolean | - |
| purchaseEnabled | Boolean | - |

### UpdateProductRequest

| Field | Type | Constraints |
|---|---|---|
| categoryId | Long | NotNull |
| taxGroupId | Long | - |
| barcode | String | Size(max=50) |
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| brand | String | Size(max=100) |
| uom | UnitOfMeasure | NotNull |
| saleEnabled | Boolean | - |
| purchaseEnabled | Boolean | - |
| active | Boolean | - |

### CreatePurchaseReceiptRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| storeId | Long | NotNull |
| supplierName | String | NotBlank, Size(max=150) |
| receiptNumber | String | NotBlank, Size(max=30) |
| receiptDate | LocalDate | NotNull |

### UpdatePurchaseReceiptRequest

| Field | Type | Constraints |
|---|---|---|
| supplierName | String | NotBlank, Size(max=150) |
| receiptNumber | String | NotBlank, Size(max=30) |
| receiptDate | LocalDate | NotNull |

### CreatePurchaseReceiptLineRequest

| Field | Type | Constraints |
|---|---|---|
| productId | Long | NotNull |
| quantity | BigDecimal | NotNull, DecimalMin(value="0.001") |
| unitCost | BigDecimal | NotNull, DecimalMin(value="0.00") |

### UpdatePurchaseReceiptLineRequest

| Field | Type | Constraints |
|---|---|---|
| quantity | BigDecimal | NotNull, DecimalMin(value="0.001") |
| unitCost | BigDecimal | NotNull, DecimalMin(value="0.00") |

### CreateRoleRequest

| Field | Type | Constraints |
|---|---|---|
| code | String | NotBlank, Size(max=50) |
| name | String | NotBlank, Size(max=100) |
| description | String | Size(max=500) |
| permissionCodes | List<String> | - |

### UpdateRoleRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=100) |
| description | String | Size(max=500) |
| permissionCodes | List<String> | - |

### CreateSaleRequest

| Field | Type | Constraints |
|---|---|---|
| storeId | Long | NotNull |
| terminalId | Long | NotNull |
| customerId | Long | - |
| notes | String | Size(max=500) |

### AddSaleLineRequest

| Field | Type | Constraints |
|---|---|---|
| productId | Long | NotNull |
| quantity | BigDecimal | NotNull, DecimalMin(value="0.001",message="quantitymustbegreaterthanzero") |
| unitPrice | BigDecimal | - |
| discountAmount | BigDecimal | DecimalMin(value="0",message="discountAmountcannotbenegative") |

### UpdateSaleLineRequest

| Field | Type | Constraints |
|---|---|---|
| quantity | BigDecimal | DecimalMin(value="0.001",message="quantitymustbegreaterthanzero") |
| unitPrice | BigDecimal | - |
| discountAmount | BigDecimal | DecimalMin(value="0",message="discountAmountcannotbenegative") |

### UpdateSaleDiscountRequest

| Field | Type | Constraints |
|---|---|---|
| discountAmount | BigDecimal | NotNull, DecimalMin(value="0",message="discountAmountcannotbenegative") |

### CreateStockTakeRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| storeId | Long | NotNull |
| stockTakeNumber | String | NotBlank, Size(max=30) |
| stockTakeDate | LocalDate | NotNull |

### UpdateStockTakeRequest

| Field | Type | Constraints |
|---|---|---|
| stockTakeNumber | String | NotBlank, Size(max=30) |
| stockTakeDate | LocalDate | NotNull |

### CreateStockTakeLineRequest

| Field | Type | Constraints |
|---|---|---|
| productId | Long | NotNull |
| countedQuantity | BigDecimal | NotNull, DecimalMin(value="0.000") |

### UpdateStockTakeLineRequest

| Field | Type | Constraints |
|---|---|---|
| countedQuantity | BigDecimal | NotNull, DecimalMin(value="0.000") |

### CreateStockTransferRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| transferNumber | String | NotBlank, Size(max=30) |
| fromStoreId | Long | NotNull |
| toStoreId | Long | NotNull |
| transferDate | LocalDate | NotNull |

### UpdateStockTransferRequest

| Field | Type | Constraints |
|---|---|---|
| transferNumber | String | NotBlank, Size(max=30) |
| fromStoreId | Long | NotNull |
| toStoreId | Long | NotNull |
| transferDate | LocalDate | NotNull |

### CreateStockTransferLineRequest

| Field | Type | Constraints |
|---|---|---|
| productId | Long | NotNull |
| quantity | BigDecimal | NotNull, DecimalMin(value="0.001") |

### UpdateStockTransferLineRequest

| Field | Type | Constraints |
|---|---|---|
| quantity | BigDecimal | NotNull, DecimalMin(value="0.001") |

### CreateStoreRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| businessTypeId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| phone | String | Size(max=30) |
| email | String | Email, Size(max=150) |
| timezone | String | Size(max=50) |

### UpdateStoreRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| addressLine1 | String | Size(max=150) |
| addressLine2 | String | Size(max=150) |
| city | String | Size(max=100) |
| state | String | Size(max=100) |
| country | String | Size(max=100) |
| postalCode | String | Size(max=20) |
| phone | String | Size(max=30) |
| email | String | Email, Size(max=150) |
| timezone | String | Size(max=50) |
| active | Boolean | - |
| defaultPriceListId | Long | - |

### CreateTaxComponentRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| taxType | TaxType | NotNull |
| percentage | BigDecimal | NotNull, PositiveOrZero, DecimalMax("100.00") |

### UpdateTaxComponentRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| taxType | TaxType | NotNull |
| percentage | BigDecimal | NotNull, PositiveOrZero, DecimalMax("100.00") |
| active | Boolean | - |

### CreateTaxGroupRequest

| Field | Type | Constraints |
|---|---|---|
| organizationId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| componentIds | List<Long> | - |

### UpdateTaxGroupRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| description | String | Size(max=500) |
| componentIds | List<Long> | - |
| active | Boolean | - |
| inclusive | Boolean | - |

### CreateTerminalRequest

| Field | Type | Constraints |
|---|---|---|
| storeId | Long | NotNull |
| code | String | NotBlank, Size(max=30) |
| name | String | NotBlank, Size(max=150) |
| terminalType | TerminalType | NotNull |
| deviceIdentifier | String | Size(max=100) |

### UpdateTerminalRequest

| Field | Type | Constraints |
|---|---|---|
| name | String | NotBlank, Size(max=150) |
| terminalType | TerminalType | NotNull |
| deviceIdentifier | String | Size(max=100) |
| active | Boolean | - |

### CreateUserRequest

| Field | Type | Constraints |
|---|---|---|
| username | String | NotBlank, Size(min=3,max=50) |
| email | String | NotBlank, Email, Size(max=150) |
| password | String | NotBlank, Size(min=8,max=100) |
| firstName | String | NotBlank, Size(max=100) |
| lastName | String | NotBlank, Size(max=100) |
| phone | String | Size(max=30) |
| organizationId | Long | - |
| allStoreAccess | Boolean | NotNull |
| storeIds | List<Long> | - |
| roleCodes | List<String> | - |

### UpdateUserRequest

| Field | Type | Constraints |
|---|---|---|
| firstName | String | NotBlank, Size(max=100) |
| lastName | String | NotBlank, Size(max=100) |
| phone | String | Size(max=30) |
| organizationId | Long | - |
| allStoreAccess | Boolean | NotNull |
| active | Boolean | NotNull |
| accountLocked | Boolean | NotNull |
| storeIds | List<Long> | - |
| roleCodes | List<String> | - |

## 5. Response DTOs

### LoginResponse

| Field | Type | Constraints |
|---|---|---|
| accessToken | String | - |
| tokenType | String | - |
| expiresInMs | long | - |
| userId | Long | - |
| username | String | - |
| roles | List<String> | - |
| organizationId | Long | - |
| allStoreAccess | boolean | - |
| storeAccess | List<Long> | - |

### MeResponse

| Field | Type | Constraints |
|---|---|---|
| userId | Long | - |
| username | String | - |
| roles | List<String> | - |
| permissions | List<String> | - |
| organizationId | Long | - |
| allStoreAccess | boolean | - |
| storeAccess | List<Long> | - |

### CategoryResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| code | String | - |
| name | String | - |
| description | String | - |
| parentCategoryId | Long | - |
| parentCategoryCode | String | - |
| parentCategoryName | String | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### ConfigurationResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| configKey | String | - |
| configValue | String | - |
| dataType | DataType | - |
| scopeType | ScopeType | - |
| scopeId | Long | - |
| description | String | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### ResolvedConfig

| Field | Type | Constraints |
|---|---|---|
| configKey | String | - |
| value | String | - |
| dataType | DataType | - |
| resolvedScopeType | String | - |
| resolvedScopeId | Long | - |
| found | boolean | - |

### CustomerResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| code | String | - |
| name | String | - |
| mobile | String | - |
| email | String | - |
| addressLine1 | String | - |
| addressLine2 | String | - |
| city | String | - |
| state | String | - |
| country | String | - |
| postalCode | String | - |
| taxRegistrationNo | String | - |
| creditLimit | BigDecimal | - |
| loyaltyPoints | int | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### KpiResponse

| Field | Type | Constraints |
|---|---|---|
| timezone | String | - |
| currency | String | - |
| from | LocalDate | - |
| to | LocalDate | - |
| previousFrom | LocalDate | - |
| previousTo | LocalDate | - |
| ownDataOnly | boolean | - |
| todaySales | Metric | - |
| orders | Metric | - |
| revenue | Metric | - |
| averageOrderValue | Metric | - |
| productsSold | Metric | - |
| openBills | OpenBills | - |
| lowStockCount | Long | - |
| outOfStockCount | Long | - |
| profitAvailable | Boolean | - |

### SalesTrendResponse

| Field | Type | Constraints |
|---|---|---|
| timezone | String | - |
| currency | String | - |
| granularity | String | - |
| current | List<SalesTrendPoint> | - |
| previous | List<SalesTrendPoint> | - |

### HourlySalesResponse

| Field | Type | Constraints |
|---|---|---|
| timezone | String | - |
| currency | String | - |
| points | List<HourlyPoint> | - |
| peakHour | Integer | - |

### CategorySalesResponse

| Field | Type | Constraints |
|---|---|---|
| currency | String | - |
| total | BigDecimal | - |
| categories | List<CategorySales> | - |

### PaymentMethodsResponse

| Field | Type | Constraints |
|---|---|---|
| currency | String | - |
| total | BigDecimal | - |
| methods | List<PaymentMethodStat> | - |

### RevenueProfitResponse

| Field | Type | Constraints |
|---|---|---|
| timezone | String | - |
| currency | String | - |
| profitAvailable | boolean | - |
| points | List<RevenueProfitPoint> | - |

### TopProductsResponse

| Field | Type | Constraints |
|---|---|---|
| currency | String | - |
| products | List<TopProduct> | - |

### TransactionRow

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| invoiceNumber | String | - |
| date | OffsetDateTime | - |
| customerName | String | - |
| cashierName | String | - |
| paymentMethods | List<String> | - |
| total | BigDecimal | - |
| status | String | - |
| currency | String | - |

### InventoryAlertsResponse

| Field | Type | Constraints |
|---|---|---|
| lowStockCount | long | - |
| outOfStockCount | long | - |
| lowStock | List<StockAlert> | - |
| outOfStock | List<StockAlert> | - |
| recentlyRestocked | List<RestockedItem> | - |

### InventoryResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| productId | Long | - |
| productSku | String | - |
| productName | String | - |
| storeId | Long | - |
| storeCode | String | - |
| storeName | String | - |
| quantityOnHand | BigDecimal | - |
| updatedBy | String | - |
| updatedDate | LocalDateTime | - |

### InventoryTransactionResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| productId | Long | - |
| productSku | String | - |
| productName | String | - |
| storeId | Long | - |
| storeCode | String | - |
| storeName | String | - |
| transactionType | InventoryTransactionType | - |
| quantityChange | BigDecimal | - |
| balanceAfter | BigDecimal | - |
| referenceType | String | - |
| referenceId | Long | - |
| notes | String | - |
| createdBy | String | - |
| createdDate | LocalDateTime | - |

### StockAdjustmentResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| storeId | Long | - |
| storeCode | String | - |
| storeName | String | - |
| productId | Long | - |
| productSku | String | - |
| productName | String | - |
| adjustmentType | StockAdjustmentType | - |
| quantityChange | BigDecimal | - |
| balanceAfter | BigDecimal | - |
| reason | String | - |
| createdBy | String | - |
| createdDate | LocalDateTime | - |

### NotificationLogResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| saleId | Long | - |
| channel | NotificationChannel | - |
| recipient | String | - |
| status | NotificationStatus | - |
| createdDate | LocalDateTime | - |

### BusinessTypeResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| code | String | - |
| name | String | - |
| description | String | - |
| active | boolean | - |

### OrganizationResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| code | String | - |
| name | String | - |
| legalName | String | - |
| taxRegistrationNo | String | - |
| addressLine1 | String | - |
| addressLine2 | String | - |
| city | String | - |
| state | String | - |
| country | String | - |
| postalCode | String | - |
| contactEmail | String | - |
| contactPhone | String | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### PaymentResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| saleId | Long | - |
| paymentMethod | PaymentMethod | - |
| amount | BigDecimal | - |
| referenceNumber | String | - |
| status | PaymentStatus | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### PriceListResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| code | String | - |
| name | String | - |
| description | String | - |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### ProductPriceResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| priceListId | Long | - |
| priceListCode | String | - |
| priceListName | String | - |
| productId | Long | - |
| productSku | String | - |
| productName | String | - |
| basePrice | BigDecimal | - |
| sellingPrice | BigDecimal | - |
| effectiveFrom | LocalDate | - |
| effectiveTo | LocalDate | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### ProductResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| categoryId | Long | - |
| categoryCode | String | - |
| categoryName | String | - |
| taxGroupId | Long | - |
| taxGroupCode | String | - |
| taxGroupName | String | - |
| sku | String | - |
| barcode | String | - |
| name | String | - |
| description | String | - |
| brand | String | - |
| uom | UnitOfMeasure | - |
| saleEnabled | boolean | - |
| purchaseEnabled | boolean | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### PurchaseReceiptResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| storeId | Long | - |
| storeCode | String | - |
| storeName | String | - |
| supplierName | String | - |
| receiptNumber | String | - |
| receiptDate | LocalDate | - |
| status | PurchaseReceiptStatus | - |
| totalAmount | BigDecimal | - |
| lines | List<PurchaseReceiptLineResponse> | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### PermissionResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| code | String | - |
| name | String | - |
| module | String | - |
| description | String | - |

### RoleResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| code | String | - |
| name | String | - |
| description | String | - |
| systemRole | boolean | - |
| permissions | List<PermissionResponse> | - |

### SaleResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| storeId | Long | - |
| storeCode | String | - |
| terminalId | Long | - |
| terminalCode | String | - |
| customerId | Long | - |
| customerName | String | - |
| soldByUserId | Long | - |
| soldByUsername | String | - |
| saleDate | LocalDateTime | - |
| status | SaleStatus | - |
| invoiceNumber | String | - |
| currency | String | - |
| subtotal | BigDecimal | - |
| discountAmount | BigDecimal | - |
| taxAmount | BigDecimal | - |
| totalAmount | BigDecimal | - |
| notes | String | - |
| completedDate | LocalDateTime | - |
| lines | List<SaleLineResponse> | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### CompleteSaleResponse

| Field | Type | Constraints |
|---|---|---|
| sale | SaleResponse | - |
| amountPaid | BigDecimal | - |
| changeDue | BigDecimal | - |

### StockTakeResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| storeId | Long | - |
| storeCode | String | - |
| storeName | String | - |
| stockTakeNumber | String | - |
| stockTakeDate | LocalDate | - |
| status | StockTakeStatus | - |
| lines | List<StockTakeLineResponse> | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### StockTransferResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| transferNumber | String | - |
| fromStoreId | Long | - |
| fromStoreCode | String | - |
| fromStoreName | String | - |
| toStoreId | Long | - |
| toStoreCode | String | - |
| toStoreName | String | - |
| transferDate | LocalDate | - |
| status | StockTransferStatus | - |
| lines | List<StockTransferLineResponse> | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### StoreResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| businessTypeId | Long | - |
| businessTypeCode | String | - |
| code | String | - |
| name | String | - |
| addressLine1 | String | - |
| addressLine2 | String | - |
| city | String | - |
| state | String | - |
| country | String | - |
| postalCode | String | - |
| phone | String | - |
| email | String | - |
| timezone | String | - |
| active | boolean | - |
| defaultPriceListId | Long | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### TaxComponentResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| code | String | - |
| name | String | - |
| taxType | TaxType | - |
| percentage | BigDecimal | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### TaxGroupResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| organizationId | Long | - |
| organizationCode | String | - |
| organizationName | String | - |
| code | String | - |
| name | String | - |
| description | String | - |
| components | List<TaxComponentResponse> | - |
| totalPercentage | BigDecimal | - |
| active | boolean | - |
| inclusive | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### TerminalResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| storeId | Long | - |
| storeCode | String | - |
| code | String | - |
| name | String | - |
| terminalType | TerminalType | - |
| deviceIdentifier | String | - |
| active | boolean | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

### UserResponse

| Field | Type | Constraints |
|---|---|---|
| id | Long | - |
| username | String | - |
| email | String | - |
| firstName | String | - |
| lastName | String | - |
| phone | String | - |
| organizationId | Long | - |
| allStoreAccess | boolean | - |
| active | boolean | - |
| accountLocked | boolean | - |
| lastLoginDate | LocalDateTime | - |
| roleCodes | List<String> | - |
| storeIds | List<Long> | - |
| createdDate | LocalDateTime | - |
| updatedDate | LocalDateTime | - |

## 6. Frontend / API contract notes

| Endpoint | Finding | Impact |
|---|---|---|
| GET /api/v1/sales/{saleId}/payments | API returns Page<PaymentResponse>; Angular `SaleService.listPayments` types it as an array | Defect: the payment dialog throws; checkout cannot finish |
| GET /api/v1/business-types | API returns a plain list; Angular `BusinessTypeService` expects a page and reads `.content` | Defect: the store form's business-type select is empty |
| POST /purchase-receipts\|stock-transfers\|stock-takes/{id}/lines | UI gates the add-line control on `*_CREATE`; API requires `*_UPDATE` | Mismatch: a user with only CREATE sees the button and gets 403 |
| GET /api/v1/dashboard/* | DASHBOARD_* permissions are not seeded by any migration | All dashboard calls return 403 until a DBA runs docs/dashboard-rbac-seed-review.md |

Endpoints with no UI caller: `GET /api/v1/categories/{id}`, `GET /api/v1/organizations/{id}`, `GET /api/v1/price-lists/{id}`, `GET /api/v1/product-prices/{id}`, `GET /api/v1/products/{id}`, `DELETE /api/v1/purchase-receipts/{id}`, `GET /api/v1/roles/{id}`, `DELETE /api/v1/stock-takes/{id}`, `DELETE /api/v1/stock-transfers/{id}`, `GET /api/v1/stores/{id}`, `GET /api/v1/tax-components/{id}`, `GET /api/v1/tax-groups/{id}`, `GET /api/v1/terminals/{id}`, `GET /api/v1/users/{id}`, `GET /api/v1/business-types/{id}`.

## 7. Error handling per endpoint

Every endpoint can return the generic errors in section 1. The workbook (sheet 08, column 'Error Handling') lists the applicable subset per endpoint, derived from the endpoint's security rule, parameters and verb.
