import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { PageResponse } from '../../../core/models/api-response.model';
import { TransactionQuery, TransactionRow, TransactionStatus } from '../../../core/models/dashboard.model';
import { DashboardFilterService } from '../../../core/services/dashboard-filter.service';
import { DashboardService } from '../../../core/services/dashboard.service';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';
import { DashboardFormat } from '../dashboard-format.service';
import { paymentMethodLabel } from '../payment-labels';
import { TransactionDetailDialogComponent } from './transaction-detail-dialog.component';

type SortKey = 'invoice' | 'date' | 'customer' | 'cashier' | 'total' | 'status';

interface Column {
  key: SortKey | 'payment' | 'actions';
  label: string;
  sortable: boolean;
  numeric?: boolean;
}

const STATUS_VIEW: Record<TransactionStatus, { label: string; icon: string }> = {
  COMPLETED: { label: 'Completed', icon: 'check_circle' },
  PENDING: { label: 'Pending', icon: 'schedule' },
  REFUNDED: { label: 'Refunded', icon: 'undo' },
  CANCELLED: { label: 'Cancelled', icon: 'cancel' }
};

/**
 * Transactions table, used both as a dashboard widget (compact, with a "view all" link) and as the full
 * Sales screen. Search, sorting and paging are server-side; the date range and store come from the shared
 * header filters. On narrow screens each row becomes a stacked card. Status is icon + text, never colour alone.
 */
@Component({
  selector: 'app-recent-transactions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, MatButtonModule, MatIconModule, MatTooltipModule, RouterLink],
  templateUrl: './recent-transactions.component.html',
  styleUrl: './recent-transactions.component.scss'
})
export class RecentTransactionsComponent {
  protected readonly filter = inject(DashboardFilterService);
  private readonly api = inject(DashboardService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly format = inject(DashboardFormat);

  /** Rows per page in widget mode (the full page offers a page-size choice). */
  readonly pageSize = input(8);
  /** Full-page mode: page-size picker, no "view all" link, larger heading. */
  readonly fullPage = input(false);
  /** Seed for the search box, e.g. from the header search (`/sales?q=...`). */
  readonly initialSearch = input('');

  protected readonly columns: Column[] = [
    { key: 'invoice', label: 'Invoice', sortable: true },
    { key: 'date', label: 'Date & time', sortable: true },
    { key: 'customer', label: 'Customer', sortable: true },
    { key: 'cashier', label: 'Cashier', sortable: true },
    { key: 'payment', label: 'Payment', sortable: false },
    { key: 'total', label: 'Total', sortable: true, numeric: true },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'actions', label: 'Actions', sortable: false }
  ];
  protected readonly pageSizes = [10, 25, 50];

  protected readonly page = signal(0);
  protected readonly size = signal(0);
  protected readonly sort = signal<SortKey>('date');
  protected readonly direction = signal<'asc' | 'desc'>('desc');
  protected readonly search = signal('');
  protected readonly searchText = signal('');

  protected readonly result = signal<PageResponse<TransactionRow> | null>(null);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly rows = computed(() => this.result()?.content ?? []);
  protected readonly total = computed(() => this.result()?.totalElements ?? 0);
  protected readonly effectiveSize = computed(() => this.size() || this.pageSize());
  protected readonly firstItem = computed(() => (this.total() === 0 ? 0 : this.page() * this.effectiveSize() + 1));
  protected readonly lastItem = computed(() => Math.min(this.total(), (this.page() + 1) * this.effectiveSize()));
  protected readonly hasPrevious = computed(() => this.page() > 0);
  protected readonly hasNext = computed(() => this.lastItem() < this.total());

  private readonly typed = new Subject<string>();
  private subscription?: Subscription;

  constructor() {
    this.typed
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((text) => {
        this.search.set(text);
        this.page.set(0);
      });

    // Header-search seeding (and changes to it while this page is open).
    effect(() => {
      const seed = this.initialSearch();
      untracked(() => {
        this.searchText.set(seed);
        this.search.set(seed);
        this.page.set(0);
      });
    });

    // Any filter, sort, paging or search change refetches; the previous page stays (dimmed) meanwhile.
    effect(() => {
      const range = this.filter.range();
      const query: TransactionQuery = {
        from: range.from,
        to: range.to,
        storeId: this.filter.storeId(),
        search: this.search(),
        page: this.page(),
        size: this.effectiveSize(),
        sort: this.sort(),
        direction: this.direction()
      };
      untracked(() => this.load(query));
    });

    // New date range / store: back to the first page.
    effect(() => {
      this.filter.range();
      this.filter.storeId();
      untracked(() => this.page.set(0));
    });

    this.destroyRef.onDestroy(() => this.subscription?.unsubscribe());
  }

  protected reload(): void {
    const range = this.filter.range();
    this.load({
      from: range.from,
      to: range.to,
      storeId: this.filter.storeId(),
      search: this.search(),
      page: this.page(),
      size: this.effectiveSize(),
      sort: this.sort(),
      direction: this.direction()
    });
  }

  private load(query: TransactionQuery): void {
    this.subscription?.unsubscribe();
    if (this.result() === null) {
      this.loading.set(true);
    } else {
      this.refreshing.set(true);
    }
    this.error.set(null);
    this.subscription = this.api.transactions(query).subscribe({
      next: (page) => {
        this.result.set(page);
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.refreshing.set(false);
        this.error.set(err?.error?.message ?? 'Transactions could not be loaded.');
      }
    });
  }

  protected onSearchInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.searchText.set(text);
    this.typed.next(text);
  }

  protected clearSearch(): void {
    this.searchText.set('');
    this.typed.next('');
  }

  protected sortBy(key: string): void {
    const column = key as SortKey;
    if (this.sort() === column) {
      this.direction.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sort.set(column);
      this.direction.set(column === 'date' || column === 'total' ? 'desc' : 'asc');
    }
    this.page.set(0);
  }

  protected ariaSort(key: string): 'ascending' | 'descending' | 'none' {
    return this.sort() === key ? (this.direction() === 'asc' ? 'ascending' : 'descending') : 'none';
  }

  protected previous(): void {
    this.page.update((p) => Math.max(0, p - 1));
  }

  protected next(): void {
    this.page.update((p) => p + 1);
  }

  protected setPageSize(size: number): void {
    this.size.set(size);
    this.page.set(0);
  }

  protected statusView(status: TransactionStatus): { label: string; icon: string } {
    return STATUS_VIEW[status] ?? STATUS_VIEW.PENDING;
  }

  protected methods(row: TransactionRow): string {
    return row.paymentMethods.length ? row.paymentMethods.map(paymentMethodLabel).join(', ') : '—';
  }

  protected openDetails(row: TransactionRow): void {
    this.dialog.open(TransactionDetailDialogComponent, { data: row, width: '560px', maxWidth: '94vw', autoFocus: 'dialog' });
  }
}
