import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { Observable } from 'rxjs';
import { RevenueProfitPoint, RevenueProfitResponse } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { parseIsoDate } from '../../../core/utils/dates';
import { BarChartComponent, BarSeries } from '../../../shared/charts/bar-chart.component';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';
import { sampleRevenueProfit } from '../dashboard-sample.data';

/**
 * Revenue vs profit as grouped columns. Profit needs a per-product cost price which the system does not
 * record yet, so until the backend reports `profitAvailable`, the whole widget shows clearly-labelled sample
 * data (mixing real revenue with invented profit would be worse than either alone).
 */
@Component({
  selector: 'app-revenue-profit-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, BarChartComponent],
  template: `
    <app-widget-card
      title="Revenue vs profit"
      [subtitle]="filter.label() + (bucketed() ? ' (weekly totals)' : '')"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [sample]="usingSample()"
      [tableToggle]="true"
      [(tableView)]="tableView"
      [skeletonHeight]="250"
      (retry)="reload()"
    >
      @if (data()) {
        <app-bar-chart
          [categories]="labels()"
          [tooltipLabels]="tooltipLabels()"
          [series]="series()"
          [valueFormat]="money()"
          [axisFormat]="compact()"
          [tableView]="tableView()"
          [height]="260"
          caption="Period"
          ariaLabel="Revenue and profit"
        />
      }
    </app-widget-card>
  `,
  styles: [':host { display: block; height: 100%; }']
})
export class RevenueProfitWidgetComponent extends DashboardWidgetBase<RevenueProfitResponse> {
  /** Longer than this many bars and the chart gets too dense to read: group by week instead. */
  private static readonly MAX_BARS = 31;

  protected readonly usingSample = computed(() => this.data() !== null && !this.data()!.profitAvailable);

  private readonly points = computed<RevenueProfitPoint[]>(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    return d.profitAvailable ? d.points : sampleRevenueProfit(this.filter.range());
  });

  private readonly grouped = computed(() => {
    const points = this.points();
    if (points.length <= RevenueProfitWidgetComponent.MAX_BARS) {
      return { bucketed: false, rows: points.map((p) => ({ start: p.date, revenue: p.revenue, profit: p.profit ?? 0 })) };
    }
    const weeks = new Map<string, { start: string; revenue: number; profit: number }>();
    for (const p of points) {
      const date = parseIsoDate(p.date);
      const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
      const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      const bucket = weeks.get(key) ?? { start: key, revenue: 0, profit: 0 };
      bucket.revenue += p.revenue;
      bucket.profit += p.profit ?? 0;
      weeks.set(key, bucket);
    }
    return { bucketed: true, rows: [...weeks.values()] };
  });

  protected readonly bucketed = computed(() => this.grouped().bucketed);
  protected readonly labels = computed(() => this.grouped().rows.map((r) => this.format.dayLabel(r.start)));
  protected readonly tooltipLabels = computed(() =>
    this.grouped().rows.map((r) => (this.bucketed() ? `Week of ${this.format.dayLabel(r.start)}` : this.format.fullDayLabel(r.start)))
  );

  protected readonly series = computed<BarSeries[]>(() => [
    { name: 'Revenue', values: this.grouped().rows.map((r) => r.revenue), color: 'var(--viz-1)' },
    { name: 'Profit', values: this.grouped().rows.map((r) => r.profit), color: 'var(--viz-2)' }
  ]);

  protected readonly money = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.money(value, currency);
  });

  protected readonly compact = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.compactMoney(value, currency);
  });

  protected override fetch(range: DateRange, storeId: number | null): Observable<RevenueProfitResponse> {
    return this.api.revenueProfit(range, storeId);
  }
}
