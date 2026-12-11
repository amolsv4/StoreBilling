import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TransactionRow } from '../../../core/models/dashboard.model';
import { SaleResponse } from '../../../core/models/sale.model';
import { AuthService } from '../../../core/services/auth.service';
import { SaleService } from '../../../core/services/sale.service';
import { DashboardFormat } from '../dashboard-format.service';
import { paymentMethodLabel } from '../payment-labels';

/**
 * Detail of one transaction. The summary comes from the row already on screen; line items are fetched from
 * the sales API only when the viewer holds SALES_VIEW (and are subject to its store-access checks) - a
 * dashboard-only viewer, such as an accountant, sees the summary without the basket.
 */
@Component({
  selector: 'app-transaction-detail-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>{{ row.invoiceNumber ?? 'Draft #' + row.id }}</h2>
    <mat-dialog-content>
      <dl class="summary">
        <div><dt>Date &amp; time</dt><dd>{{ format.dateTime(row.date) }}</dd></div>
        <div><dt>Status</dt><dd>{{ row.status === 'COMPLETED' ? 'Completed' : 'Pending (open bill)' }}</dd></div>
        <div><dt>Customer</dt><dd>{{ row.customerName }}</dd></div>
        <div><dt>Cashier</dt><dd>{{ row.cashierName }}</dd></div>
        <div><dt>Payment</dt><dd>{{ methods() }}</dd></div>
        <div><dt>Total</dt><dd class="total">{{ format.money(row.total, row.currency) }}</dd></div>
      </dl>

      @if (canSeeLines()) {
        <h3>Items</h3>
        @if (loading()) {
          <p class="muted">Loading items…</p>
        } @else {
          @if (sale(); as s) {
          <table class="lines">
            <thead>
              <tr><th scope="col">Item</th><th scope="col" class="n">Qty</th><th scope="col" class="n">Amount</th></tr>
            </thead>
            <tbody>
              @for (line of s.lines; track line.id) {
                <tr>
                  <td>{{ line.productName }}<small>{{ line.sku }}</small></td>
                  <td class="n">{{ line.quantity }} {{ line.uom }}</td>
                  <td class="n">{{ format.money(line.lineTotal, row.currency) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="muted">No items on this bill.</td></tr>
              }
            </tbody>
          </table>
          } @else {
            <p class="muted">Items are not available for this transaction.</p>
          }
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close type="button">Close</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; margin: 0 0 8px; }
      .summary div { min-width: 0; }
      dt { font-size: 12px; color: var(--app-text-muted); }
      dd { margin: 2px 0 0; font-size: 14px; color: var(--app-text); overflow-wrap: anywhere; }
      dd.total { font-size: 18px; font-weight: 700; }
      h3 { margin: 18px 0 6px; font-size: 14px; }
      .lines { width: 100%; border-collapse: collapse; font-size: 13px; }
      .lines th { text-align: left; padding: 6px 4px; border-bottom: 1px solid var(--app-border); color: var(--app-text-muted); font-weight: 600; }
      .lines td { padding: 8px 4px; border-bottom: 1px solid #f1f5f9; }
      .lines small { display: block; color: var(--app-text-muted); }
      .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .muted { color: var(--app-text-muted); font-size: 13px; }
      @media (max-width: 480px) { .summary { grid-template-columns: 1fr; } }
    `
  ]
})
export class TransactionDetailDialogComponent {
  protected readonly row = inject<TransactionRow>(MAT_DIALOG_DATA);
  protected readonly format = inject(DashboardFormat);
  private readonly saleService = inject(SaleService);
  private readonly authService = inject(AuthService);

  protected readonly canSeeLines = computed(() => this.authService.hasPermission('SALES_VIEW'));
  protected readonly sale = signal<SaleResponse | null>(null);
  protected readonly loading = signal(false);

  protected readonly methods = computed(() =>
    this.row.paymentMethods.length ? this.row.paymentMethods.map(paymentMethodLabel).join(', ') : '—'
  );

  constructor() {
    if (this.authService.hasPermission('SALES_VIEW')) {
      this.loading.set(true);
      this.saleService.getById(this.row.id).subscribe({
        next: (sale) => {
          this.sale.set(sale);
          this.loading.set(false);
        },
        // 403 (e.g. a store the viewer cannot open) or a deleted draft: fall back to the summary alone.
        error: () => this.loading.set(false)
      });
    }
  }
}
