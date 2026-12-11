import { Pipe, PipeTransform, inject } from '@angular/core';
import { APP_CURRENCY } from '../../core/config/app-currency';

const formatters = new Map<string, Intl.NumberFormat>();

/** Cached `Intl.NumberFormat` (constructing one per cell is measurably slow in tables). */
export function currencyFormatter(locale: string, currency: string, compact: boolean): Intl.NumberFormat {
  const key = `${locale}|${currency}|${compact}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : 2
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** `{{ amount | appCurrency }}` -> ₹1,24,500.00;  `| appCurrency: 'USD'`;  `| appCurrency: null : true` -> ₹1.2L */
@Pipe({ name: 'appCurrency', standalone: true })
export class AppCurrencyPipe implements PipeTransform {
  private readonly defaults = inject(APP_CURRENCY);

  transform(value: number | null | undefined, currency?: string | null, compact = false): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '—';
    }
    return currencyFormatter(this.defaults.locale, currency || this.defaults.code, compact).format(value);
  }
}
