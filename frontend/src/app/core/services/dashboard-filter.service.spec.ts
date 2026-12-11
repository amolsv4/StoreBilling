import { TestBed } from '@angular/core/testing';
import { DashboardFilterService, resolvePreset, toIsoDate } from './dashboard-filter.service';

describe('dashboard filters', () => {
  // 2026-10-14 12:00 local time; presets are calendar-date based so the hour must not matter.
  const now = new Date(2026, 9, 14, 12, 0, 0);

  it('formats local calendar dates without a UTC shift', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(toIsoDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('resolves the presets relative to today', () => {
    expect(resolvePreset('today', now)).toEqual({ from: '2026-10-14', to: '2026-10-14' });
    expect(resolvePreset('yesterday', now)).toEqual({ from: '2026-10-13', to: '2026-10-13' });
    expect(resolvePreset('last7', now)).toEqual({ from: '2026-10-08', to: '2026-10-14' });
    expect(resolvePreset('last30', now)).toEqual({ from: '2026-09-15', to: '2026-10-14' });
    expect(resolvePreset('thisMonth', now)).toEqual({ from: '2026-10-01', to: '2026-10-14' });
  });

  it('rolls presets across month and year boundaries', () => {
    const newYear = new Date(2026, 0, 3);
    expect(resolvePreset('last7', newYear)).toEqual({ from: '2025-12-28', to: '2026-01-03' });
  });

  describe('service', () => {
    let service: DashboardFilterService;

    beforeEach(() => {
      TestBed.configureTestingModule({});
      service = TestBed.inject(DashboardFilterService);
    });

    it('defaults to the last 7 days across all stores', () => {
      expect(service.preset()).toBe('last7');
      expect(service.storeId()).toBeNull();
      expect(service.label()).toBe('Last 7 days');
    });

    it('switches to a custom range and labels it', () => {
      service.setCustom({ from: '2026-10-01', to: '2026-10-09' });
      expect(service.preset()).toBe('custom');
      expect(service.range()).toEqual({ from: '2026-10-01', to: '2026-10-09' });
      expect(service.label()).toBe('2026-10-01 - 2026-10-09');
    });

    it('labels a one-day custom range as a single date', () => {
      service.setCustom({ from: '2026-10-05', to: '2026-10-05' });
      expect(service.label()).toBe('2026-10-05');
    });

    it('remembers the selected store and can clear it', () => {
      service.setStore(7);
      expect(service.storeId()).toBe(7);
      service.setStore(null);
      expect(service.storeId()).toBeNull();
    });
  });
});
