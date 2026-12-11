import { InjectionToken } from '@angular/core';

export interface AppCurrency {
  /** ISO 4217 code. */
  code: string;
  /** BCP 47 locale driving digit grouping (`en-IN` gives lakh/crore grouping: 1,24,500.00). */
  locale: string;
}

/**
 * The default display currency. Responses that carry their own currency (sales do) override the code, so a
 * shop trading in another currency never sees the wrong symbol; this default only applies to data with none.
 * Provide a different value at the app root (or from configuration) to change the house default.
 */
export const APP_CURRENCY = new InjectionToken<AppCurrency>('APP_CURRENCY', {
  providedIn: 'root',
  factory: () => ({ code: 'INR', locale: 'en-IN' })
});
