import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Observable } from 'rxjs';
import { KpiResponse } from '../../../core/models/dashboard.model';
import { AuthService } from '../../../core/services/auth.service';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { AppNotification, NotificationCenterService } from '../../../core/services/notification-center.service';
import { KpiCardComponent } from '../components/kpi-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';
import { sampleGrossProfit } from '../dashboard-sample.data';

/**
 * The KPI tiles. One request feeds all eight; tiles the caller may not see are simply absent from the
 * response (the server omits them), so what shows here is exactly what they are authorized to read.
 * Primary tiles lead, the rest sit in a quieter second row.
 */
@Component({
  selector: 'app-kpis-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KpiCardComponent, MatButtonModule, MatIconModule],
  template: `
    @if (loading()) {
      <div class="grid primary" aria-busy="true" aria-label="Loading key figures">
        @for (n of placeholders; track n) {
          <div class="placeholder" aria-hidden="true"></div>
        }
      </div>
    } @else if (error()) {
      <div class="error" role="alert">
        <mat-icon aria-hidden="true">error_outline</mat-icon>
        <span>{{ error() }}</span>
        <button mat-stroked-button type="button" (click)="reload()">Try again</button>
      </div>
    } @else {
      @if (data(); as k) {
        <div class="grid primary" [class.is-refreshing]="refreshing()">
          <app-kpi-card
            [primary]="true"
            label="Today's Sales"
            icon="payments"
            [value]="k.todaySales.value"
            [format]="money(k.currency)"
            [change]="k.todaySales.changePercent"
            comparison="vs yesterday"
            [trend]="k.todaySales.trend"
          />
          <app-kpi-card
            [primary]="true"
            label="Total Orders"
            icon="receipt_long"
            [value]="k.orders.value"
            [format]="integer"
            [change]="k.orders.changePercent"
            [trend]="k.orders.trend"
          />
          <app-kpi-card
            [primary]="true"
            label="Total Revenue"
            icon="account_balance_wallet"
            [value]="k.revenue.value"
            [format]="money(k.currency)"
            [change]="k.revenue.changePercent"
            [trend]="k.revenue.trend"
          />
          <app-kpi-card
            [primary]="true"
            label="Average Order Value"
            icon="shopping_basket"
            [value]="k.averageOrderValue.value"
            [format]="money(k.currency)"
            [change]="k.averageOrderValue.changePercent"
            [trend]="k.averageOrderValue.trend"
          />
        </div>

        <div class="grid secondary" [class.is-refreshing]="refreshing()">
          @if (profit(); as p) {
            <app-kpi-card
              label="Gross Profit"
              icon="savings"
              [value]="p.metric.value"
              [format]="money(k.currency)"
              [change]="p.metric.changePercent"
              [trend]="p.metric.trend"
              [sample]="true"
            />
          }
          <app-kpi-card
            label="Products Sold"
            icon="inventory_2"
            [value]="k.productsSold.value"
            [format]="quantity"
            [change]="k.productsSold.changePercent"
            [trend]="k.productsSold.trend"
          />
          @if (k.lowStockCount !== null) {
            <app-kpi-card
              label="Low Stock Items"
              icon="warning_amber"
              [value]="k.lowStockCount"
              [format]="integer"
              [attention]="k.lowStockCount > 0 || (k.outOfStockCount ?? 0) > 0"
              [note]="stockNote(k)"
              link="/admin/inventory"
              linkLabel="View inventory"
            />
          }
          @if (k.openBills; as bills) {
            <app-kpi-card
              label="Pending Payments"
              icon="pending_actions"
              [value]="bills.amount"
              [format]="money(k.currency)"
              [attention]="bills.count > 0"
              [note]="bills.count === 1 ? '1 open bill awaiting payment' : bills.count + ' open bills awaiting payment'"
              [link]="canViewBills() ? '/pos/held-bills' : null"
              linkLabel="View open bills"
            />
          }
        </div>

        @if (k.ownDataOnly) {
          <p class="scope-note">
            <mat-icon aria-hidden="true">person</mat-icon>
            Showing your own sales only.
          </p>
        }
      }
    }
  `,
  styles: [
    `
      :host { display: block; }
      .grid { display: grid; gap: 16px; transition: opacity 0.2s ease; }
      .grid.primary, .grid.secondary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .grid.secondary { margin-top: 16px; }
      @media (max-width: 1279.98px) { .grid.primary, .grid.secondary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      @media (max-width: 559.98px) { .grid.primary, .grid.secondary { grid-template-columns: 1fr; } }
      .grid.is-refreshing { opacity: 0.55; }
      .placeholder { height: 132px; border-radius: 16px; border: 1px solid var(--app-border); background: linear-gradient(90deg, #f8fafc 25%, #f1f5f9 37%, #f8fafc 63%); background-size: 400% 100%; animation: shimmer 1.4s ease infinite; }
      .error { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 12px; border: 1px solid #fecaca; background: var(--app-danger-soft); color: var(--app-danger-text); }
      .error mat-icon { flex: none; }
      .error button { margin-left: auto; }
      .scope-note { display: flex; align-items: center; gap: 6px; margin: 12px 2px 0; font-size: 13px; color: var(--app-text-muted); }
      .scope-note mat-icon { width: 18px; height: 18px; font-size: 18px; }
      @keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
    `
  ]
})
export class KpisWidgetComponent extends DashboardWidgetBase<KpiResponse> {
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationCenterService);

  protected readonly placeholders = [1, 2, 3, 4];

  protected readonly integer = (value: number): string => this.format.number(value, 0);
  protected readonly quantity = (value: number): string => this.format.number(value, 1);
  protected money(currency: string | null): (value: number) => string {
    return (value) => this.format.money(value, currency);
  }

  /** Sample gross profit - only for callers the server says may see profit (profitAvailable present). */
  protected readonly profit = computed(() => {
    const data = this.data();
    return data && data.profitAvailable !== null ? sampleGrossProfit(this.filter.range()) : null;
  });

  protected readonly canViewBills = computed(() => this.authService.hasPermission('SALES_VIEW'));

  protected stockNote(k: KpiResponse): string {
    const out = k.outOfStockCount ?? 0;
    return out > 0 ? `${out} out of stock` : 'Everything above threshold';
  }

  protected override fetch(range: DateRange, storeId: number | null): Observable<KpiResponse> {
    return this.api.kpis(range, storeId);
  }

  /** The header bell mirrors what needs attention (low stock, open bills), from the same response. */
  protected override onData(k: KpiResponse): void {
    const items: AppNotification[] = [];
    if (k.outOfStockCount) {
      items.push({
        id: 'out-of-stock',
        title: `${k.outOfStockCount} product${k.outOfStockCount === 1 ? '' : 's'} out of stock`,
        detail: 'Restock to keep selling.',
        icon: 'remove_shopping_cart',
        link: '/admin/inventory',
        severity: 'danger'
      });
    }
    if (k.lowStockCount) {
      items.push({
        id: 'low-stock',
        title: `${k.lowStockCount} product${k.lowStockCount === 1 ? '' : 's'} running low`,
        detail: 'At or below the low-stock threshold.',
        icon: 'warning_amber',
        link: '/admin/inventory',
        severity: 'warning'
      });
    }
    if (k.openBills && k.openBills.count > 0) {
      items.push({
        id: 'open-bills',
        title: `${k.openBills.count} open bill${k.openBills.count === 1 ? '' : 's'} awaiting payment`,
        detail: this.format.money(k.openBills.amount, k.currency),
        icon: 'pending_actions',
        link: this.canViewBills() ? '/pos/held-bills' : '/dashboard',
        severity: 'info'
      });
    }
    this.notifications.set(items);
  }
}
