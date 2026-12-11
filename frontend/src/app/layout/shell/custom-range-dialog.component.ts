import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { DateRange, toIsoDate } from '../../core/services/dashboard-filter.service';

/**
 * Dialog body for the "Custom range" entry. Closes with a {@link DateRange} or `undefined`.
 * Lives in its own file so the datepicker code is only downloaded when someone actually opens it
 * (the date-range selector imports it dynamically).
 */
@Component({
  selector: 'app-custom-range-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideNativeDateAdapter()],
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatDatepickerModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>Custom date range</h2>
    <form [formGroup]="form" (ngSubmit)="apply()">
      <mat-dialog-content>
        <mat-form-field appearance="outline" class="range-field">
          <mat-label>Start and end date</mat-label>
          <mat-date-range-input [rangePicker]="picker" [max]="today">
            <input matStartDate formControlName="start" placeholder="Start" aria-label="Start date" />
            <input matEndDate formControlName="end" placeholder="End" aria-label="End date" />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="picker"></mat-datepicker-toggle>
          <mat-date-range-picker #picker></mat-date-range-picker>
          @if (form.controls.start.hasError('required') || form.controls.end.hasError('required')) {
            <mat-error>Pick both a start and an end date</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button type="submit" [disabled]="form.invalid">Apply</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: ['.range-field { width: min(420px, 80vw); }']
})
export class CustomRangeDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<CustomRangeDialogComponent, DateRange>);
  private readonly initial = inject<DateRange>(MAT_DIALOG_DATA);

  readonly today = new Date();
  readonly form = new FormGroup({
    start: new FormControl<Date | null>(this.parse(this.initial.from), Validators.required),
    end: new FormControl<Date | null>(this.parse(this.initial.to), Validators.required)
  });

  apply(): void {
    const { start, end } = this.form.getRawValue();
    if (!start || !end) {
      return;
    }
    this.dialogRef.close({ from: toIsoDate(start), to: toIsoDate(end) });
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  private parse(isoDate: string): Date {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
}
