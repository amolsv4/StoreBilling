import { Type } from '@angular/core';
import { CategorySalesWidgetComponent } from './widgets/category-sales-widget.component';
import { HourlySalesWidgetComponent } from './widgets/hourly-sales-widget.component';
import { InventoryAlertsWidgetComponent } from './widgets/inventory-alerts-widget.component';
import { KpisWidgetComponent } from './widgets/kpis-widget.component';
import { PaymentMethodsWidgetComponent } from './widgets/payment-methods-widget.component';
import { QuickActionsWidgetComponent } from './widgets/quick-actions-widget.component';
import { RecentTransactionsComponent } from './widgets/recent-transactions.component';
import { RevenueProfitWidgetComponent } from './widgets/revenue-profit-widget.component';
import { SalesOverviewWidgetComponent } from './widgets/sales-overview-widget.component';
import { TopProductsWidgetComponent } from './widgets/top-products-widget.component';

/** Width in a 12-column grid. */
export type WidgetSpan = 4 | 6 | 8 | 12;

export interface DashboardWidgetDef {
  id: string;
  component: Type<unknown>;
  /** The widget is shown if the user holds ANY of these permissions. */
  requires: readonly string[];
  span: WidgetSpan;
}

/**
 * The dashboard, as data. Which widgets a user sees is decided only by the permissions listed here, so
 * giving a role a different dashboard is a permission change in the Role screen - never a code change - and
 * adding a widget is one entry. (The backend independently enforces the same permission on each widget's
 * endpoint; hiding a widget here is a usability layer, not the security boundary.)
 */
export const DASHBOARD_WIDGETS: readonly DashboardWidgetDef[] = [
  { id: 'kpis', component: KpisWidgetComponent, requires: ['DASHBOARD_VIEW'], span: 12 },
  { id: 'sales-overview', component: SalesOverviewWidgetComponent, requires: ['DASHBOARD_SALES'], span: 8 },
  { id: 'quick-actions', component: QuickActionsWidgetComponent, requires: ['DASHBOARD_VIEW'], span: 4 },
  { id: 'revenue-profit', component: RevenueProfitWidgetComponent, requires: ['DASHBOARD_PROFIT'], span: 6 },
  { id: 'category-sales', component: CategorySalesWidgetComponent, requires: ['DASHBOARD_SALES'], span: 6 },
  { id: 'payment-methods', component: PaymentMethodsWidgetComponent, requires: ['DASHBOARD_FINANCIAL'], span: 4 },
  { id: 'hourly-sales', component: HourlySalesWidgetComponent, requires: ['DASHBOARD_SALES'], span: 8 },
  { id: 'top-products', component: TopProductsWidgetComponent, requires: ['DASHBOARD_SALES'], span: 4 },
  { id: 'inventory-alerts', component: InventoryAlertsWidgetComponent, requires: ['DASHBOARD_INVENTORY'], span: 8 },
  { id: 'recent-transactions', component: RecentTransactionsComponent, requires: ['DASHBOARD_VIEW'], span: 12 }
];

export interface PlacedWidget extends DashboardWidgetDef {
  /** Span after packing: the last widget of a row grows to absorb any leftover columns. */
  placedSpan: number;
}

/**
 * Packs widgets into rows of 12 columns in order. Roles see different subsets, so a fixed layout would leave
 * holes; instead the last widget of each row widens to close the gap.
 */
export function packWidgets(widgets: readonly DashboardWidgetDef[]): PlacedWidget[] {
  const placed: PlacedWidget[] = [];
  let row: PlacedWidget[] = [];
  let used = 0;
  const closeRow = (): void => {
    if (row.length > 0) {
      row[row.length - 1].placedSpan += 12 - used;
      placed.push(...row);
    }
    row = [];
    used = 0;
  };
  for (const widget of widgets) {
    if (used + widget.span > 12) {
      closeRow();
    }
    row.push({ ...widget, placedSpan: widget.span });
    used += widget.span;
  }
  closeRow();
  return placed;
}
