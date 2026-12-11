import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { Observable } from 'rxjs';
import { PaymentMethodsResponse } from '../../../core/models/dashboard.model';
import { DateRange } from '../../../core/services/dashboard-filter.service';
import { HBarChartComponent, HBarDatum } from '../../../shared/charts/hbar-chart.component';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardWidgetBase } from '../dashboard-widget.base';
import { paymentMethodLabel } from '../payment-labels';

/** Payment-method mix as horizontal bars: one nominal series, so one hue; the figures sit at the bar tips. */
@Component({
  selector: 'app-payment-methods-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, HBarChartComponent],
  template: `
    <app-widget-card
      title="Payment methods"
      [subtitle]="filter.label()"
      [loading]="loading()"
      [refreshing]="refreshing()"
      [error]="error()"
      [empty]="data() !== null && data()!.methods.length === 0"
      emptyMessage="No payments were taken in this period."
      [skeletonHeight]="180"
      (retry)="reload()"
    >
      @if (data()) {
        <app-hbar-chart [data]="rows()" [valueFormat]="money()" ariaLabel="Payments by method" />
      }
    </app-widget-card>
  `,
  styles: [':host { display: block; height: 100%; }']
})
export class PaymentMethodsWidgetComponent extends DashboardWidgetBase<PaymentMethodsResponse> {
  protected readonly money = computed(() => {
    const currency = this.data()?.currency ?? null;
    return (value: number) => this.format.money(value, currency);
  });

  protected readonly rows = computed<HBarDatum[]>(() =>
    (this.data()?.methods ?? []).map((m) => ({
      key: m.method,
      name: paymentMethodLabel(m.method),
      value: m.amount,
      detail: `${m.count} ${m.count === 1 ? 'payment' : 'payments'} · ${m.percent.toFixed(1)}%`
    }))
  );

  protected override fetch(range: DateRange, storeId: number | null): Observable<PaymentMethodsResponse> {
    return this.api.paymentMethods(range, storeId);
  }
}
