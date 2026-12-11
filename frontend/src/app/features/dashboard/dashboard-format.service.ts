import { Injectable, inject } from '@angular/core';
import { APP_CURRENCY } from '../../core/config/app-currency';
import { currencyFormatter } from '../../shared/pipes/app-currency.pipe';

/** Consistent money / number / date formatting for every dashboard widget (one place, one locale). */
@Injectable({ providedIn: 'root' })
export class DashboardFormat {
  private readonly defaults = inject(APP_CURRENCY);

  money(value: number, currency?: string | null): string {
    return currencyFormatter(this.defaults.locale, currency || this.defaults.code, false).format(value);
  }

  /** Short form for axes and tight spaces: ₹1.2L, ₹45K. */
  compactMoney(value: number, currency?: string | null): string {
    return currencyFormatter(this.defaults.locale, currency || this.defaults.code, true).format(value);
  }

  number(value: number, maximumFractionDigits = 0): string {
    return new Intl.NumberFormat(this.defaults.locale, { maximumFractionDigits }).format(value);
  }

  /** `2026-10-14` -> "14 Oct" (parsed as a local calendar date, never shifted by time zone). */
  dayLabel(isoDate: string): string {
    return new Intl.DateTimeFormat(this.defaults.locale, { day: 'numeric', month: 'short' }).format(this.parseDate(isoDate));
  }

  /** `2026-10-14` -> "Wed, 14 Oct 2026". */
  fullDayLabel(isoDate: string): string {
    return new Intl.DateTimeFormat(this.defaults.locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(
      this.parseDate(isoDate)
    );
  }

  monthLabel(isoDate: string): string {
    return new Intl.DateTimeFormat(this.defaults.locale, { month: 'short', year: 'numeric' }).format(this.parseDate(isoDate));
  }

  /** 0 -> "12 AM", 13 -> "1 PM". */
  hourLabel(hour: number): string {
    return new Intl.DateTimeFormat(this.defaults.locale, { hour: 'numeric', hour12: true }).format(new Date(2000, 0, 1, hour));
  }

  dateTime(isoDateTime: string): string {
    return new Intl.DateTimeFormat(this.defaults.locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(isoDateTime));
  }

  private parseDate(isoDate: string): Date {
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
}
