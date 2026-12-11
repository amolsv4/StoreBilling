import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Observable } from 'rxjs';
import { TopProductsResponse } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';

/**
 * Best sellers by revenue. There is no product image in the data model, so each row gets a neutral monogram
 * thumbnail; the thin bar is revenue relative to the #1 product (a quick "how far behind" cue).
 */
@Component({
  selector: 'app-top-products-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent],
  template: `
    <app-widget-card
      title="Top selling products"
      [subtitle]="filter.label()"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [empty]="data() !== null && data()!.products.length === 0"
      emptyMessage="No products sold in this period."
      [skeletonHeight]="240"
      (retry)="reload()"
    >
      @if (data(); as d) {
        <ol class="products">
          @for (p of d.products; track p.productId; let i = $index) {
            <li>
              <span class="rank" aria-hidden="true">{{ i + 1 }}</span>
              <span class="thumb" aria-hidden="true">{{ initials(p.name) }}</span>
              <div class="info">
                <span class="name" [title]="p.name">{{ p.name }}</span>
                <span class="sku">{{ p.sku }} · {{ format.number(p.quantity, 1) }} sold</span>
                <span class="meter" aria-hidden="true"><span [style.width.%]="p.sharePercent"></span></span>
              </div>
              <strong class="revenue">{{ format.money(p.revenue, d.currency) }}</strong>
            </li>
          }
        </ol>
      }
    </app-widget-card>
  `,
  styles: [
    `
      :host { display: block; height: 100%; }
      .products { margin: 0; padding: 0; list-style: none; display: grid; }
      li { display: grid; grid-template-columns: 18px 40px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; padding: 10px 0; border-bottom: 1px solid #f1f5f9; }
      li:last-child { border-bottom: 0; }
      .rank { font-size: 12px; font-weight: 600; color: var(--app-text-muted); text-align: center; }
      .thumb { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; background: var(--app-primary-soft-2); color: var(--app-primary-text); font-size: 13px; font-weight: 700; }
      .info { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
      .name { font-size: 14px; font-weight: 600; color: var(--app-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sku { font-size: 12px; color: var(--app-text-muted); }
      .meter { display: block; height: 4px; margin-top: 4px; border-radius: 2px; background: #f1f5f9; overflow: hidden; }
      .meter span { display: block; height: 100%; border-radius: 2px; background: var(--viz-1); animation: fill 0.6s ease both; transform-origin: left; }
      .revenue { font-size: 14px; color: var(--app-text); white-space: nowrap; font-variant-numeric: tabular-nums; }
      @keyframes fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    `
  ]
})
export class TopProductsWidgetComponent extends DashboardWidgetBase<TopProductsResponse> {
  protected initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    return ((words[0]?.[0] ?? '') + (words.length > 1 ? (words[1]?.[0] ?? '') : (words[0]?.[1] ?? ''))).toUpperCase();
  }

  protected override fetch(range: DateRange, storeId: number | null): Observable<TopProductsResponse> {
    return this.api.topProducts(range, storeId, 5);
  }
}
