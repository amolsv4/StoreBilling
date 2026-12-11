import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { Observable } from 'rxjs';
import { HourlySalesResponse } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { BarChartComponent, BarSeries } from '../../../shared/charts/bar-chart.component';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';

/**
 * Sales by hour of day over the selected period. Emphasis form: the peak hour wears the accent and carries
 * its value, every other hour is neutral context; the tooltip and table give the rest.
 */
@Component({
  selector: 'app-hourly-sales-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, BarChartComponent],
  template: `
    <app-widget-card
      title="Hourly sales"
      [subtitle]="subtitle()"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [empty]="data() !== null && data()!.peakHour === null"
      emptyMessage="No sales in this period to break down by hour."
      [tableToggle]="true"
      [(tableView)]="tableView"
      [skeletonHeight]="230"
      (retry)="reload()"
    >
      @if (data(); as d) {
        <app-bar-chart
          [categories]="labels()"
          [tooltipLabels]="tooltipLabels()"
          [series]="series()"
          [highlightIndex]="d.peakHour"
          [valueFormat]="money()"
          [axisFormat]="compact()"
          [tableView]="tableView()"
          [height]="240"
          [maxBarWidth]="20"
          caption="Hour"
          ariaLabel="Sales by hour of day"
        />
      }
    </app-widget-card>
  `,
  styles: [':host { display: block; height: 100%; }']
})
export class HourlySalesWidgetComponent extends DashboardWidgetBase<HourlySalesResponse> {
  protected readonly subtitle = computed(() => {
    const d = this.data();
    return d && d.peakHour !== null ? `Peak hour: ${this.format.hourLabel(d.peakHour)}` : this.filter.label();
  });

  protected readonly labels = computed(() => (this.data()?.points ?? []).map((p) => this.format.hourLabel(p.hour).replace(' ', '').toLowerCase()));
  protected readonly tooltipLabels = computed(() =>
    (this.data()?.points ?? []).map((p) => `${this.format.hourLabel(p.hour)} - ${this.format.hourLabel((p.hour + 1) % 24)}`)
  );

  protected readonly series = computed<BarSeries[]>(() => [
    { name: 'Revenue', values: (this.data()?.points ?? []).map((p) => p.revenue), color: 'var(--viz-1)' }
  ]);

  protected readonly money = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.money(value, currency);
  });

  protected readonly compact = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.compactMoney(value, currency);
  });

  protected override fetch(range: DateRange, storeId: number | null): Observable<HourlySalesResponse> {
    return this.api.hourlySales(range, storeId);
  }
}
