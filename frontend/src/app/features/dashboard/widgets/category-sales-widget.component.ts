import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CategorySalesResponse } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { DonutChartComponent, DonutDatum } from '../../../shared/charts/donut-chart.component';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { CategoryColors } from '../category-colors.service';
import { DashboardWidgetBase } from '../dashboard-widget.base';

/** A donut stays readable up to about six slices: the top five categories, everything else folded into Other. */
const VISIBLE_CATEGORIES = 5;

@Component({
  selector: 'app-category-sales-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, DonutChartComponent],
  template: `
    <app-widget-card
      title="Sales by category"
      [subtitle]="filter.label()"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [empty]="data() !== null && data()!.categories.length === 0"
      emptyMessage="No category sales in this period."
      [tableToggle]="true"
      [(tableView)]="tableView"
      [skeletonHeight]="200"
      (retry)="reload()"
    >
      @if (data(); as d) {
        <app-donut-chart
          [data]="segments()"
          [valueFormat]="money()"
          [centerValue]="compactTotal()"
          centerLabel="Total sales"
          [tableView]="tableView()"
          ariaLabel="Sales by category"
        />
      }
    </app-widget-card>
  `,
  styles: [':host { display: block; height: 100%; }']
})
export class CategorySalesWidgetComponent extends DashboardWidgetBase<CategorySalesResponse> {
  private readonly colours = inject(CategoryColors);

  protected readonly money = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.money(value, currency);
  });

  protected readonly compactTotal = computed(() => {
    const d = this.data();
    return d ? this.format.compactMoney(d.total, d.currency) : '';
  });

  protected readonly segments = computed<DonutDatum[]>(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    const named = d.categories.filter((c) => c.categoryId !== null);
    const shown = named.slice(0, VISIBLE_CATEGORIES);
    const folded = [...named.slice(VISIBLE_CATEGORIES), ...d.categories.filter((c) => c.categoryId === null)];
    const colours = this.colours.resolve(shown.map((c) => String(c.categoryId)));

    const segments: DonutDatum[] = shown.map((c) => ({
      key: String(c.categoryId),
      name: c.name,
      value: c.amount,
      color: colours.get(String(c.categoryId)) ?? 'var(--viz-other)'
    }));
    if (folded.length > 0) {
      segments.push({ key: 'other', name: 'Other', value: folded.reduce((sum, c) => sum + c.amount, 0), color: 'var(--viz-other)' });
    }
    return segments;
  });

  protected override fetch(range: DateRange, storeId: number | null): Observable<CategorySalesResponse> {
    return this.api.salesByCategory(range, storeId);
  }
}
