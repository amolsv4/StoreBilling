import { Injectable, computed, signal } from '@angular/core';

export type RangePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'custom';

/** Inclusive calendar-date range, `yyyy-MM-dd` (the user's local calendar, not UTC). */
export interface DateRange {
  from: string;
  to: string;
}

export const RANGE_PRESETS: { id: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'thisMonth', label: 'This month' }
];

/** Formats a Date as local `yyyy-MM-dd` (toISOString would shift the day for users east/west of UTC). */
export function toIsoDate(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function shiftDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function resolvePreset(preset: Exclude<RangePreset, 'custom'>, now = new Date()): DateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (preset) {
    case 'today':
      return { from: toIsoDate(today), to: toIsoDate(today) };
    case 'yesterday': {
      const y = shiftDays(today, -1);
      return { from: toIsoDate(y), to: toIsoDate(y) };
    }
    case 'last7':
      return { from: toIsoDate(shiftDays(today, -6)), to: toIsoDate(today) };
    case 'last30':
      return { from: toIsoDate(shiftDays(today, -29)), to: toIsoDate(today) };
    case 'thisMonth':
      return { from: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: toIsoDate(today) };
  }
}

/**
 * The date range and store the dashboard and sales screens are filtered by. Lives in the app shell's
 * top bar, so it is shared state: the header controls write it, the widgets read it.
 */
@Injectable({ providedIn: 'root' })
export class DashboardFilterService {
  readonly preset = signal<RangePreset>('last7');
  private readonly custom = signal<DateRange | null>(null);

  /** `null` = every store the signed-in user may access (the server applies the actual restriction). */
  readonly storeId = signal<number | null>(null);

  readonly range = computed<DateRange>(() => {
    const preset = this.preset();
    const custom = this.custom();
    return preset === 'custom' && custom ? custom : resolvePreset(preset === 'custom' ? 'last7' : preset);
  });

  readonly label = computed(() => {
    const preset = this.preset();
    if (preset !== 'custom') {
      return RANGE_PRESETS.find((p) => p.id === preset)?.label ?? 'Last 7 days';
    }
    const { from, to } = this.range();
    return from === to ? from : `${from} - ${to}`;
  });

  setPreset(preset: Exclude<RangePreset, 'custom'>): void {
    this.preset.set(preset);
  }

  setCustom(range: DateRange): void {
    this.custom.set(range);
    this.preset.set('custom');
  }

  setStore(storeId: number | null): void {
    this.storeId.set(storeId);
  }
}
