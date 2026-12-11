/** Mirrors the backend `com.retailpos.dashboard.dto` records. Money/quantities arrive as JSON numbers. */

export interface Metric {
  value: number;
  previous: number;
  /** Percent change vs `previous`; null when there is nothing to compare against. */
  changePercent: number | null;
  /** One value per day of the period, oldest first. */
  trend: number[];
}

export interface OpenBills {
  amount: number;
  count: number;
}

/** Fields the caller may not see are absent (null), not zero. */
export interface KpiResponse {
  timezone: string;
  currency: string | null;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  ownDataOnly: boolean;
  todaySales: Metric;
  orders: Metric;
  revenue: Metric;
  averageOrderValue: Metric;
  productsSold: Metric;
  openBills: OpenBills | null;
  lowStockCount: number | null;
  outOfStockCount: number | null;
  /** Present only for DASHBOARD_PROFIT holders; false until cost data is captured. */
  profitAvailable: boolean | null;
}

export type TrendGranularity = 'DAY' | 'WEEK' | 'MONTH';

export interface SalesTrendPoint {
  date: string;
  revenue: number;
  orders: number;
}

export interface SalesTrendResponse {
  timezone: string;
  currency: string | null;
  granularity: TrendGranularity;
  current: SalesTrendPoint[];
  previous: SalesTrendPoint[];
}

export interface HourlyPoint {
  hour: number;
  revenue: number;
  orders: number;
}

export interface HourlySalesResponse {
  timezone: string;
  currency: string | null;
  points: HourlyPoint[];
  peakHour: number | null;
}

export interface CategorySales {
  categoryId: number | null;
  name: string;
  amount: number;
  quantity: number;
  percent: number;
}

export interface CategorySalesResponse {
  currency: string | null;
  total: number;
  categories: CategorySales[];
}

export interface PaymentMethodStat {
  method: string;
  count: number;
  amount: number;
  percent: number;
}

export interface PaymentMethodsResponse {
  currency: string | null;
  total: number;
  methods: PaymentMethodStat[];
}

export interface RevenueProfitPoint {
  date: string;
  revenue: number;
  profit: number | null;
}

export interface RevenueProfitResponse {
  timezone: string;
  currency: string | null;
  profitAvailable: boolean;
  points: RevenueProfitPoint[];
}

export interface TopProduct {
  productId: number;
  name: string;
  sku: string;
  quantity: number;
  revenue: number;
  /** Revenue as a percentage of the best seller's (the first product is 100). */
  sharePercent: number;
}

export interface TopProductsResponse {
  currency: string | null;
  products: TopProduct[];
}

export type TransactionStatus = 'COMPLETED' | 'PENDING' | 'REFUNDED' | 'CANCELLED';

export interface TransactionRow {
  id: number;
  invoiceNumber: string | null;
  /** ISO date-time with the dashboard time zone's offset. */
  date: string;
  customerName: string;
  cashierName: string;
  paymentMethods: string[];
  total: number;
  status: TransactionStatus;
  currency: string;
}

export interface StockAlert {
  productId: number;
  sku: string;
  name: string;
  storeId: number;
  storeName: string;
  quantityOnHand: number;
  threshold: number;
}

export interface RestockedItem {
  productId: number;
  sku: string;
  name: string;
  storeName: string;
  quantityAdded: number;
  date: string;
  source: string;
}

export interface InventoryAlertsResponse {
  lowStockCount: number;
  outOfStockCount: number;
  lowStock: StockAlert[];
  outOfStock: StockAlert[];
  recentlyRestocked: RestockedItem[];
}

export interface TransactionQuery {
  from: string;
  to: string;
  storeId: number | null;
  search: string;
  page: number;
  size: number;
  sort: string;
  direction: 'asc' | 'desc';
}
