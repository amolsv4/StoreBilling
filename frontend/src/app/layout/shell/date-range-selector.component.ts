import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { DashboardFilterService, DateRange, RANGE_PRESETS } from '../../core/services/dashboard-filter.service';

/** Header control that shows the active range and lets the user pick a preset or a custom range. */
@Component({
  selector: 'app-date-range-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatDialogModule],
  template: `
    <button
      mat-stroked-button
      class="range-btn"
      type="button"
      [matMenuTriggerFor]="menu"
      aria-label="Change date range"
    >
      <mat-icon aria-hidden="true">date_range</mat-icon>
      <span class="range-label">{{ filter.label() }}</span>
      <mat-icon iconPositionEnd aria-hidden="true" class="caret">arrow_drop_down</mat-icon>
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      @for (preset of presets; track preset.id) {
        <button mat-menu-item type="button" (click)="filter.setPreset(preset.id)" [class.is-selected]="filter.preset() === preset.id">
          <mat-icon aria-hidden="true">{{ filter.preset() === preset.id ? 'check' : '' }}</mat-icon>
          <span>{{ preset.label }}</span>
        </button>
      }
      <button mat-menu-item type="button" (click)="openCustom()" [class.is-selected]="filter.preset() === 'custom'">
        <mat-icon aria-hidden="true">{{ filter.preset() === 'custom' ? 'check' : 'edit_calendar' }}</mat-icon>
        <span>Custom range…</span>
      </button>
    </mat-menu>
  `,
  styles: [
    `
      :host { display: inline-block; min-width: 0; }
      .range-btn {
        width: 100%;
        height: 40px;
        border-radius: 10px;
        border-color: var(--app-border-strong);
        color: var(--app-text);
        font-weight: 500;
        white-space: nowrap;
      }
      .range-btn .caret { margin: 0 -6px 0 0; }
      .range-label { max-width: 190px; overflow: hidden; text-overflow: ellipsis; }
      .is-selected { font-weight: 600; color: var(--app-primary-text); }
    `
  ]
})
export class DateRangeSelectorComponent {
  protected readonly filter = inject(DashboardFilterService);
  private readonly dialog = inject(MatDialog);
  protected readonly presets = RANGE_PRESETS;

  async openCustom(): Promise<void> {
    // Loaded on demand: the datepicker is the heaviest piece of the header and rarely used.
    const { CustomRangeDialogComponent } = await import('./custom-range-dialog.component');
    this.dialog
      .open<InstanceType<typeof CustomRangeDialogComponent>, DateRange, DateRange | undefined>(CustomRangeDialogComponent, {
        data: this.filter.range(),
        autoFocus: 'first-tabbable'
      })
      .afterClosed()
      .subscribe((range) => {
        if (range) {
          this.filter.setCustom(range);
        }
      });
  }
}
