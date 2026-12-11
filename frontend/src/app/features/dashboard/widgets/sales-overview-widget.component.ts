import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { SalesTrendResponse, TrendGranularity } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { LineChartComponent, LineSeries } from '../../../shared/charts/line-chart.component';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';

const GRANULARITIES: { id: TrendGranularity; label: string }[] = [
  { id: 'DAY', label: 'Daily' },
  { id: 'WEEK', label: 'Weekly' },
  { id: 'MONTH', label: 'Monthly' }
];

/**
 * Revenue over the selected period against the preceding period of equal length. Emphasis form: the current
 * period wears the accent (with a faint area wash), the comparison period is neutral context.
 */
@Component({
  selector: 'app-sales-overview-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, LineChartComponent],
  template: `
    <app-widget-card
      title="Sales overview"
      [subtitle]="filter.label() + ' compared with the previous period'"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [empty]="isEmpty()"
      emptyMessage="No sales were recorded in this period."
      [tableToggle]="true"
      [(tableView)]="tableView"
      [skeletonHeight]="260"
      (retry)="reload()"
    >
      <div widgetActions class="segmented" role="group" aria-label="Group by">
        @for (g of granularities; track g.id) {
          <button type="button" [class.is-on]="granularity() === g.id" [attr.aria-pressed]="granularity() === g.id" (click)="setGranularity(g.id)">
            {{ g.label }}
          </button>
        }
      </div>
      @if (data(); as d) {
        <app-line-chart
          [labels]="labels()"
          [tooltipLabels]="tooltipLabels()"
          [series]="series()"
          [valueFormat]="money()"
          [axisFormat]="compact()"
          [tableView]="tableView()"
          [height]="270"
          caption="Period"
          [ariaLabel]="'Sales over time, ' + d.granularity.toLowerCase() + ' view'"
        />
      }
    </app-widget-card>
  `,
  styles: [
    `
      :host { display: block; height: 100%; }
      .segmented { display: inline-flex; padding: 2px; border-radius: 10px; background: #f1f5f9; }
      .segmented button { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--app-text-muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease; }
      .segmented button:hover { color: var(--app-text); }
      .segmented button.is-on { background: #fff; color: var(--app-primary-text); box-shadow: 0 1px 2px rgb(15 23 42 / 10%); }
    `
  ]
})
export class SalesOverviewWidgetComponent extends DashboardWidgetBase<SalesTrendResponse> {
  protected readonly granularities = GRANULARITIES;
  protected readonly granularity = signal<TrendGranularity>('DAY');
  private userChoseGranularity = false;

  protected readonly isEmpty = computed(() => {
    const d = this.data();
    return d !== null && d.current.every((p) => p.revenue === 0);
  });

  protected readonly money = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.money(value, currency);
  });

  protected readonly compact = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.compactMoney(value, currency);
  });

  protected readonly labels = computed(() => {
    const d = this.data();
    return d ? d.current.map((p) => this.label(p.date, d.granularity, false)) : [];
  });

  protected readonly tooltipLabels = computed(() => {
    const d = this.data();
    return d ? d.current.map((p) => this.label(p.date, d.granularity, true)) : [];
  });

  protected readonly series = computed<LineSeries[]>(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    return [
      { name: 'Current period', values: d.current.map((p) => p.revenue), color: 'var(--viz-1)', area: true },
      { name: 'Previous period', values: d.previous.slice(0, d.current.length).map((p) => p.revenue), color: 'var(--viz-other)' }
    ];
  });

  protected setGranularity(granularity: TrendGranularity): void {
    this.userChoseGranularity = true;
    this.granularity.set(granularity);
    this.reload();
  }

  protected override fetch(range: DateRange, storeId: number | null): Observable<SalesTrendResponse> {
    if (!this.userChoseGranularity) {
      this.granularity.set(this.defaultGranularity(range));
    }
    return this.api.salesTrend(range, storeId, this.granularity());
  }

  /** Short ranges read best daily; long ones are bucketed so the chart never has hundreds of points. */
  private defaultGranularity(range: DateRange): TrendGranularity {
    const days = (new Date(range.to).getTime() - new Date(range.from).getTime()) / 86_400_000 + 1;
    return days <= 45 ? 'DAY' : days <= 180 ? 'WEEK' : 'MONTH';
  }

  private label(date: string, granularity: TrendGranularity, full: boolean): string {
    switch (granularity) {
      case 'DAY':
        return full ? this.format.fullDayLabel(date) : this.format.dayLabel(date);
      case 'WEEK':
        return full ? `Week of ${this.format.dayLabel(date)}` : this.format.dayLabel(date);
      case 'MONTH':
        return this.format.monthLabel(date);
    }
  }
}
