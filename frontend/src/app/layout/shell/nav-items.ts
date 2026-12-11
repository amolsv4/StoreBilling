export interface NavItem {
  label: string;
  path: string;
  icon: string;
  /** Permission code required to see this item; omitted for items visible to any authenticated user. */
  permission?: string;
  /** Match the route exactly for the active highlight (needed for `/dashboard`-style roots). */
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * Sidebar navigation, grouped. Only screens that really exist are listed - modules that are not built
 * yet (returns, suppliers, expenses, reports, settings) get an entry here when their route lands, so
 * there are never dead links. Visibility is filtered per user by `permission` in ShellComponent.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: 'space_dashboard', exact: true },
      { label: 'Sales', path: '/sales', icon: 'receipt_long', permission: 'DASHBOARD_VIEW' },
      { label: 'POS / New Sale', path: '/pos', icon: 'point_of_sale', permission: 'SALES_CREATE' }
    ]
  },
  {
    label: 'Catalog',
    items: [
      { label: 'Products', path: '/admin/product', icon: 'inventory_2', permission: 'PRODUCT_VIEW' },
      { label: 'Categories', path: '/admin/category', icon: 'category', permission: 'CATEGORY_VIEW' },
      { label: 'Price Lists', path: '/admin/price-list', icon: 'sell', permission: 'PRICING_VIEW' },
      { label: 'Product Prices', path: '/admin/product-price', icon: 'price_check', permission: 'PRICING_VIEW' },
      { label: 'Tax Components', path: '/admin/tax-component', icon: 'percent', permission: 'TAX_VIEW' },
      { label: 'Tax Groups', path: '/admin/tax-group', icon: 'receipt_long', permission: 'TAX_VIEW' }
    ]
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Inventory', path: '/admin/inventory', icon: 'inventory', permission: 'INVENTORY_VIEW' },
      { label: 'Inventory Transactions', path: '/admin/inventory-transaction', icon: 'swap_vert', permission: 'INVENTORY_VIEW' },
      { label: 'Stock Adjustments', path: '/admin/stock-adjustment', icon: 'tune', permission: 'INVENTORY_VIEW' },
      { label: 'Stock Takes', path: '/admin/stock-take', icon: 'fact_check', permission: 'STOCK_TAKE_VIEW' },
      { label: 'Stock Transfers', path: '/admin/stock-transfer', icon: 'sync_alt', permission: 'TRANSFER_VIEW' }
    ]
  },
  {
    label: 'Purchasing',
    items: [{ label: 'Purchase Receipts', path: '/admin/purchase-receipt', icon: 'local_shipping', permission: 'PURCHASE_VIEW' }]
  },
  {
    label: 'People',
    items: [{ label: 'Customers', path: '/admin/customer', icon: 'groups', permission: 'CUSTOMER_VIEW' }]
  },
  {
    label: 'Administration',
    items: [
      { label: 'Organizations', path: '/admin/organization', icon: 'business', permission: 'ORGANIZATION_VIEW' },
      { label: 'Stores', path: '/admin/store', icon: 'storefront', permission: 'STORE_VIEW' },
      { label: 'Terminals', path: '/admin/terminal', icon: 'devices', permission: 'TERMINAL_VIEW' },
      { label: 'Users', path: '/admin/user', icon: 'people', permission: 'USER_VIEW' },
      { label: 'Roles', path: '/admin/role', icon: 'admin_panel_settings', permission: 'ROLE_VIEW' },
      { label: 'Configuration', path: '/admin/configuration', icon: 'settings', permission: 'CONFIGURATION_VIEW' }
    ]
  }
];
