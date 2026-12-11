import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { WidgetCardComponent } from '../../../shared/components/widget-card/widget-card.component';

interface QuickAction {
  label: string;
  icon: string;
  link: string;
  /** Opens the target screen's "create" dialog (handled by the product/customer lists). */
  create?: boolean;
  permission: string;
  primary?: boolean;
}

/**
 * Shortcuts to the things people do most. Each tile appears only if the user holds the permission to do it
 * there, and each one lands on a real screen. (Sales returns and reports are not offered: those modules do
 * not exist yet, and a dead shortcut is worse than none.)
 */
const ACTIONS: QuickAction[] = [
  { label: 'New sale', icon: 'add_shopping_cart', link: '/pos', permission: 'SALES_CREATE', primary: true },
  { label: 'Add product', icon: 'add_box', link: '/admin/product', create: true, permission: 'PRODUCT_CREATE' },
  { label: 'Add customer', icon: 'person_add', link: '/admin/customer', create: true, permission: 'CUSTOMER_CREATE' },
  { label: 'Record purchase', icon: 'local_shipping', link: '/admin/purchase-receipt/new', permission: 'PURCHASE_CREATE' },
  { label: 'Adjust stock', icon: 'tune', link: '/admin/stock-adjustment', permission: 'INVENTORY_ADJUST' },
  { label: 'View sales', icon: 'receipt_long', link: '/sales', permission: 'DASHBOARD_VIEW' }
];

@Component({
  selector: 'app-quick-actions-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WidgetCardComponent, MatIconModule, RouterLink],
  template: `
    <app-widget-card title="Quick actions" subtitle="Jump straight to a task">
      <nav class="tiles" aria-label="Quick actions">
        @for (action of visible(); track action.label) {
          <a
            class="tile"
            [class.primary]="action.primary"
            [routerLink]="action.link"
            [queryParams]="action.create ? { new: 1 } : null"
          >
            <mat-icon aria-hidden="true">{{ action.icon }}</mat-icon>
            <span>{{ action.label }}</span>
          </a>
        }
      </nav>
    </app-widget-card>
  `,
  styles: [
    `
      :host { display: block; height: 100%; container-type: inline-size; }
      .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 10px; }
      .tile { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 8px; min-height: 76px; padding: 12px 14px; border: 1px solid var(--app-border); border-radius: 12px; background: var(--app-card); color: var(--app-text); font-size: 13px; font-weight: 600; text-decoration: none; transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease; }
      .tile mat-icon { width: 24px; height: 24px; font-size: 24px; color: var(--app-primary-strong); }
      .tile:hover { border-color: var(--app-primary-border); background: var(--app-primary-soft); transform: translateY(-1px); }
      .tile:active { transform: translateY(0); }
      .tile.primary { grid-column: 1 / -1; flex-direction: row; align-items: center; justify-content: flex-start; min-height: 56px; border: 0; background: var(--app-gradient-primary); color: #fff; font-size: 15px; box-shadow: 0 4px 12px rgb(234 88 12 / 28%); }
      .tile.primary mat-icon { color: #fff; }
      .tile.primary:hover { filter: brightness(1.05); box-shadow: 0 6px 16px rgb(234 88 12 / 36%); }
    `
  ]
})
export class QuickActionsWidgetComponent {
  private readonly authService = inject(AuthService);
  protected readonly visible = computed(() => ACTIONS.filter((a) => this.authService.hasPermission(a.permission)));
}
