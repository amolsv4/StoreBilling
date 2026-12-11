import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { InventoryAlertsResponse, StockAlert } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { DashboardWidgetBase } from '../dashboard-widget.base';

/**
 * Stock needing attention: out of stock, low stock (per-store threshold from the LOW_STOCK_THRESHOLD
 * configuration) and recent restocks. Urgency is shown by an icon and a count as well as colour, and the
 * level meter's unfilled track is a lighter step of the same hue.
 */
@Component({
  selector: 'app-inventory-alerts-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, WidgetCardComponent, MatButtonModule, MatIconModule, RouterLink, HasPermissionDirective],
  template: `
    <app-widget-card
      title="Inventory alerts"
      subtitle="Current stock levels"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [skeletonHeight]="200"
      (retry)="reload()"
    >
      <a widgetActions mat-stroked-button routerLink="/admin/inventory" class="open">
        <mat-icon aria-hidden="true">inventory</mat-icon>View inventory
      </a>

      @if (data(); as d) {
        <div class="columns">
          <section aria-labelledby="out-heading">
            <h3 id="out-heading" class="danger">
              <mat-icon aria-hidden="true">remove_shopping_cart</mat-icon>Out of stock
              <span class="count">{{ d.outOfStockCount }}</span>
            </h3>
            <ul>
              @for (a of d.outOfStock; track a.productId + '-' + a.storeId) {
                <li>
                  <div class="who">
                    <span class="name">{{ a.name }}</span>
                    <span class="sub">{{ a.sku }} · {{ a.storeName }}</span>
                  </div>
                  <span class="qty">0 left</span>
                  <ng-container *ngTemplateOutlet="update"></ng-container>
                </li>
              } @empty {
                <li class="none"><mat-icon aria-hidden="true">check_circle</mat-icon>Nothing is out of stock.</li>
              }
            </ul>
          </section>

          <section aria-labelledby="low-heading">
            <h3 id="low-heading" class="warning">
              <mat-icon aria-hidden="true">warning_amber</mat-icon>Low stock
              <span class="count">{{ d.lowStockCount }}</span>
            </h3>
            <ul>
              @for (a of d.lowStock; track a.productId + '-' + a.storeId) {
                <li>
                  <div class="who">
                    <span class="name">{{ a.name }}</span>
                    <span class="sub">{{ a.sku }} · {{ a.storeName }}</span>
                    <span class="meter" aria-hidden="true"><span [style.width.%]="level(a)"></span></span>
                  </div>
                  <span class="qty">{{ format.number(a.quantityOnHand, 1) }} <small>/ min {{ format.number(a.threshold, 0) }}</small></span>
                  <ng-container *ngTemplateOutlet="update"></ng-container>
                </li>
              } @empty {
                <li class="none"><mat-icon aria-hidden="true">check_circle</mat-icon>Every product is above its minimum.</li>
              }
            </ul>
          </section>

          <section aria-labelledby="restock-heading">
            <h3 id="restock-heading" class="good">
              <mat-icon aria-hidden="true">local_shipping</mat-icon>Recently restocked
            </h3>
            <ul>
              @for (r of d.recentlyRestocked; track $index) {
                <li>
                  <div class="who">
                    <span class="name">{{ r.name }}</span>
                    <span class="sub">{{ r.sku }} · {{ r.storeName }} · {{ r.source }}</span>
                  </div>
                  <span class="qty plus">+{{ format.number(r.quantityAdded, 1) }}</span>
                </li>
              } @empty {
                <li class="none"><mat-icon aria-hidden="true">history</mat-icon>No restocks in the last 7 days.</li>
              }
            </ul>
          </section>
        </div>
      }
    </app-widget-card>

    <ng-template #update>
      <a *appHasPermission="'INVENTORY_ADJUST'" mat-icon-button routerLink="/admin/stock-adjustment" class="update" aria-label="Update stock" title="Update stock">
        <mat-icon aria-hidden="true">edit</mat-icon>
      </a>
    </ng-template>
  `,
  styles: [
    `
      :host { display: block; height: 100%; }
      .open { height: 34px; border-radius: 10px; font-weight: 600; }
      .columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
      h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--app-text); }
      h3 mat-icon { width: 20px; height: 20px; font-size: 20px; }
      h3.danger mat-icon { color: var(--app-danger); }
      h3.warning mat-icon { color: var(--app-warning); }
      h3.good mat-icon { color: var(--app-success); }
      .count { margin-left: auto; min-width: 24px; padding: 1px 8px; border-radius: 999px; background: #f1f5f9; color: var(--app-text); font-size: 12px; font-weight: 700; text-align: center; }
      ul { margin: 0; padding: 0; list-style: none; }
      li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; column-gap: 10px; padding: 9px 0; border-bottom: 1px solid #f1f5f9; }
      li:last-child { border-bottom: 0; }
      li.none { grid-template-columns: auto 1fr; justify-content: start; gap: 8px; color: var(--app-text-muted); font-size: 13px; }
      li.none mat-icon { width: 18px; height: 18px; font-size: 18px; color: var(--app-success); }
      .who { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
      .name { font-size: 13px; font-weight: 600; color: var(--app-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sub { font-size: 12px; color: var(--app-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .qty { font-size: 13px; font-weight: 700; color: var(--app-text); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .qty small { font-weight: 500; color: var(--app-text-muted); }
      .qty.plus { color: var(--app-success-text); }
      .meter { display: block; height: 4px; margin-top: 4px; border-radius: 2px; background: #fde68a; overflow: hidden; }
      .meter span { display: block; height: 100%; border-radius: 2px; background: var(--app-warning); }
      .update { width: 32px; height: 32px; padding: 4px; color: var(--app-text-muted); }
      @media (max-width: 1100px) { .columns { grid-template-columns: 1fr; gap: 20px; } }
    `
  ]
})
export class InventoryAlertsWidgetComponent extends DashboardWidgetBase<InventoryAlertsResponse> {
  /** Fill of the level meter: current stock as a share of the minimum (a full bar = right at the minimum). */
  protected level(alert: StockAlert): number {
    return alert.threshold > 0 ? Math.max(4, Math.min(100, (alert.quantityOnHand / alert.threshold) * 100)) : 0;
  }

  protected override fetch(_range: DateRange, storeId: number | null): Observable<InventoryAlertsResponse> {
    return this.api.inventoryAlerts(storeId);
  }
}
