import { DestroyRef, Directive, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { DashboardFilterService, DateRange } from '../../core/services/dashboard-filter.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { DashboardFormat } from './dashboard-format.service';

/**
 * Shared behaviour of every data widget: refetch whenever the shared date range or store changes, keep the
 * previous render on screen (dimmed) while reloading, and surface failures with a retry. A subclass only
 * says how to fetch and how to draw.
 */
@Directive()
export abstract class DashboardWidgetBase<T> {
  protected readonly filter = inject(DashboardFilterService);
  protected readonly api = inject(DashboardService);
  protected readonly format = inject(DashboardFormat);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<T | null>(null);
  /** True only until the first response arrives (skeleton); later loads set `refreshing` instead. */
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly tableView = signal(false);

  private subscription?: Subscription;

  protected abstract fetch(range: DateRange, storeId: number | null): Observable<T>;

  /** Called with every successful response. */
  protected onData(_data: T): void {
    // optional hook
  }

  constructor() {
    effect(() => {
      const range = this.filter.range();
      const storeId = this.filter.storeId();
      untracked(() => this.load(range, storeId));
    });
    this.destroyRef.onDestroy(() => this.subscription?.unsubscribe());
  }

  reload(): void {
    this.load(this.filter.range(), this.filter.storeId());
  }

  private load(range: DateRange, storeId: number | null): void {
    this.subscription?.unsubscribe();
    if (this.data() === null) {
      this.loading.set(true);
    } else {
      this.refreshing.set(true);
    }
    this.error.set(null);
    this.subscription = this.fetch(range, storeId).subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
        this.refreshing.set(false);
        this.onData(data);
      },
      error: (err) => {
        this.loading.set(false);
        this.refreshing.set(false);
        this.error.set(err?.error?.message ?? 'This widget could not be loaded.');
      }
    });
  }
}
