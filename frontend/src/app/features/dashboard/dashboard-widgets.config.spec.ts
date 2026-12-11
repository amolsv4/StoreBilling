import { TestBed } from '@angular/core/testing';
import { CategoryColors } from './category-colors.service';
import { DASHBOARD_WIDGETS, DashboardWidgetDef, packWidgets } from './dashboard-widgets.config';

const visibleFor = (permissions: string[]): DashboardWidgetDef[] =>
  DASHBOARD_WIDGETS.filter((w) => w.requires.some((p) => permissions.includes(p)));

describe('dashboard widget registry', () => {
  it('every widget declares at least one permission and a valid span', () => {
    for (const widget of DASHBOARD_WIDGETS) {
      expect(widget.requires.length).withContext(widget.id).toBeGreaterThan(0);
      expect([4, 6, 8, 12]).withContext(widget.id).toContain(widget.span);
    }
  });

  it('widget ids are unique', () => {
    const ids = DASHBOARD_WIDGETS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only dashboard permissions gate widgets (so roles are configured, not coded)', () => {
    for (const widget of DASHBOARD_WIDGETS) {
      for (const permission of widget.requires) {
        expect(permission.startsWith('DASHBOARD_')).withContext(widget.id).toBeTrue();
      }
    }
  });

  describe('packing', () => {
    const rowTotals = (placed: ReturnType<typeof packWidgets>): number[] => {
      const totals: number[] = [];
      let used = 0;
      for (const widget of placed) {
        if (used + widget.placedSpan > 12) {
          totals.push(used);
          used = 0;
        }
        used += widget.placedSpan;
      }
      totals.push(used);
      return totals;
    };

    it('fills every row to exactly 12 columns whichever subset a role sees', () => {
      const subsets: string[][] = [
        ['DASHBOARD_VIEW'],
        ['DASHBOARD_VIEW', 'DASHBOARD_INVENTORY'],
        ['DASHBOARD_VIEW', 'DASHBOARD_SALES', 'DASHBOARD_FINANCIAL', 'DASHBOARD_PROFIT'],
        ['DASHBOARD_VIEW', 'DASHBOARD_SALES', 'DASHBOARD_INVENTORY', 'DASHBOARD_FINANCIAL'],
        ['DASHBOARD_VIEW', 'DASHBOARD_SALES', 'DASHBOARD_INVENTORY', 'DASHBOARD_FINANCIAL', 'DASHBOARD_PROFIT']
      ];
      for (const permissions of subsets) {
        expect(rowTotals(packWidgets(visibleFor(permissions)))).withContext(permissions.join()).toEqual(
          rowTotals(packWidgets(visibleFor(permissions))).map(() => 12)
        );
      }
    });

    it('shows nothing for a user with no dashboard permission', () => {
      expect(packWidgets(visibleFor(['SALES_VIEW']))).toEqual([]);
    });

    it('a cashier-style dashboard (view only) is KPIs + quick actions + transactions', () => {
      expect(packWidgets(visibleFor(['DASHBOARD_VIEW'])).map((w) => w.id)).toEqual(['kpis', 'quick-actions', 'recent-transactions']);
    });

    it('never shows profit or stock widgets without their own permission', () => {
      const ids = packWidgets(visibleFor(['DASHBOARD_VIEW', 'DASHBOARD_SALES', 'DASHBOARD_FINANCIAL'])).map((w) => w.id);
      expect(ids).not.toContain('revenue-profit');
      expect(ids).not.toContain('inventory-alerts');
      expect(ids).toContain('payment-methods');
    });
  });
});

describe('CategoryColors', () => {
  let colours: CategoryColors;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    colours = TestBed.inject(CategoryColors);
  });

  it('keeps a category on its colour when a filter reorders or drops others', () => {
    const first = colours.resolve(['grocery', 'gold', 'dairy']);
    const filtered = colours.resolve(['dairy', 'grocery']);
    expect(filtered.get('grocery')).toBe(first.get('grocery'));
    expect(filtered.get('dairy')).toBe(first.get('dairy'));
  });

  it('never gives two categories on screen the same colour', () => {
    const all = colours.resolve(['a', 'b', 'c', 'd', 'e']);
    expect(new Set(all.values()).size).toBe(5);
  });

  it('falls back to the neutral colour instead of inventing a seventh hue', () => {
    const seven = colours.resolve(['1', '2', '3', '4', '5', '6', '7']);
    expect(seven.get('7')).toBe('var(--viz-other)');
    expect(seven.get('1')).toBe('var(--viz-1)');
  });
});
