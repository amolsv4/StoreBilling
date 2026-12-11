import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../core/services/auth.service';
import { DashboardFilterService } from '../../core/services/dashboard-filter.service';
import { StoreService } from '../../core/services/store.service';
import { Store } from '../../core/models/store.model';

/**
 * Header store picker for the dashboard/sales filters. The list comes from `GET /stores`, which the
 * server already limits to the caller's accessible stores, and "all" means "every store I may see" -
 * the dashboard endpoints apply the same restriction, so this can never widen access. Hidden when the
 * user has a single store (nothing to choose).
 */
@Component({
  selector: 'app-store-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatSelectModule, MatIconModule],
  template: `
    @if (stores().length > 1) {
      <mat-select
        class="store-select"
        [value]="filter.storeId() ?? ALL"
        (selectionChange)="onChange($event.value)"
        aria-label="Store"
        panelClass="store-select-panel"
      >
        <mat-select-trigger>
          <mat-icon aria-hidden="true" class="trigger-icon">storefront</mat-icon>
          {{ selectedLabel() }}
        </mat-select-trigger>
        <mat-option [value]="ALL">{{ allLabel() }}</mat-option>
        @for (store of stores(); track store.id) {
          <mat-option [value]="store.id">{{ store.name }}</mat-option>
        }
      </mat-select>
    }
  `,
  styles: [
    `
      :host { display: inline-block; width: 210px; min-width: 0; }
      .store-select {
        width: 100%;
        height: 40px;
        padding: 0 12px;
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        border: 1px solid var(--app-border-strong);
        border-radius: 10px;
        background: var(--app-card);
        color: var(--app-text);
        font-size: 14px;
        font-weight: 500;
      }
      .trigger-icon { vertical-align: middle; margin-right: 6px; font-size: 20px; width: 20px; height: 20px; color: var(--app-primary-strong); }
    `
  ]
})
export class StoreSelectorComponent {
  protected readonly filter = inject(DashboardFilterService);
  private readonly authService = inject(AuthService);
  private readonly storeService = inject(StoreService);

  /** Option value meaning "every store I may see" (mat-select cannot select a null value). */
  protected readonly ALL = 0;
  protected readonly stores = signal<Store[]>([]);
  protected readonly allLabel = computed(() => (this.authService.currentUser()?.allStores ? 'All stores' : 'All my stores'));
  protected readonly selectedLabel = computed(() => {
    const id = this.filter.storeId();
    return id === null ? this.allLabel() : (this.stores().find((s) => s.id === id)?.name ?? this.allLabel());
  });

  protected onChange(value: number): void {
    this.filter.setStore(value === this.ALL ? null : value);
  }

  constructor() {
    this.storeService.listAll().subscribe((stores) => this.stores.set(stores.filter((s) => s.active)));
  }
}
