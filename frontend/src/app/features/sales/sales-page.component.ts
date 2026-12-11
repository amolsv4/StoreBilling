import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { RecentTransactionsComponent } from '../dashboard/widgets/recent-transactions.component';

/**
 * Sales: the full transactions list behind the dashboard's "View all transactions" and the header search.
 * Same component and same server-side scoping as the dashboard widget (own sales only without
 * DASHBOARD_SALES, otherwise the caller's stores), filtered by the shared date range and store.
 */
@Component({
  selector: 'app-sales-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RecentTransactionsComponent],
  template: `<app-recent-transactions [fullPage]="true" [pageSize]="10" [initialSearch]="search()" />`,
  styles: [':host { display: block; max-width: 1680px; margin: 0 auto; }']
})
export class SalesPageComponent {
  private readonly route = inject(ActivatedRoute);
  protected readonly search = toSignal(this.route.queryParamMap.pipe(map((params) => params.get('q') ?? '')), { initialValue: '' });
}
