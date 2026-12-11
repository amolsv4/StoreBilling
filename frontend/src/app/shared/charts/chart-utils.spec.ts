import { clampIndex, compactNumber, donutSegment, linePath, niceScale, sparseLabelIndexes, topRoundedBar } from './chart-utils';

describe('chart-utils', () => {
  describe('niceScale', () => {
    it('rounds the maximum up to a clean step and starts at zero', () => {
      const { max, ticks } = niceScale(47_300, 4);
      expect(max).toBe(50_000);
      expect(ticks).toEqual([0, 10_000, 20_000, 30_000, 40_000, 50_000]);
    });

    it('never returns a degenerate scale for empty or zero data', () => {
      expect(niceScale(0).max).toBeGreaterThan(0);
      expect(niceScale(NaN).ticks.length).toBeGreaterThan(1);
    });

    it('handles very small values', () => {
      const { max, ticks } = niceScale(0.7, 4);
      expect(max).toBeGreaterThanOrEqual(0.7);
      expect(ticks[0]).toBe(0);
    });
  });

  describe('compactNumber', () => {
    it('keeps axis labels short', () => {
      expect(compactNumber(0)).toBe('0');
      expect(compactNumber(950)).toBe('950');
      expect(compactNumber(1_000)).toBe('1K');
      expect(compactNumber(12_500)).toBe('12.5K');
      expect(compactNumber(3_400_000)).toBe('3.4M');
    });
  });

  describe('sparseLabelIndexes', () => {
    it('shows every label when there is room and always includes the first', () => {
      const shown = sparseLabelIndexes(5, 600, 64);
      expect([...shown]).toEqual([0, 1, 2, 3, 4]);
    });

    it('thins labels out when they would collide', () => {
      const shown = sparseLabelIndexes(30, 300, 64);
      expect(shown.has(0)).toBeTrue();
      expect(shown.size).toBeLessThan(10);
    });

    it('handles an empty series', () => {
      expect(sparseLabelIndexes(0, 400).size).toBe(0);
    });
  });

  describe('paths', () => {
    it('builds a polyline path', () => {
      expect(linePath([{ x: 0, y: 10 }, { x: 5, y: 20 }])).toBe('M0,10 L5,20');
    });

    it('rounds only the top corners of a column and keeps the baseline square', () => {
      const path = topRoundedBar(10, 20, 16, 40, 4);
      expect(path.startsWith('M10,60')).toBeTrue(); // starts on the baseline
      expect(path).toContain('Q10,20 14,20'); // rounded top-left
      expect(path).toContain('Q26,20 26,24'); // rounded top-right
    });

    it('draws a hairline for a near-zero value instead of vanishing', () => {
      expect(topRoundedBar(0, 100, 10, 0)).toContain('v');
    });

    it('leaves a gap between donut segments and points the lift direction outward', () => {
      const a = donutSegment(88, 88, 82, 60, 0, Math.PI / 2, 2);
      const b = donutSegment(88, 88, 82, 60, Math.PI / 2, Math.PI, 2);
      expect(a.path).not.toEqual(b.path);
      // mid-angle of the first quarter points up-right
      expect(a.dx).toBeGreaterThan(0);
      expect(a.dy).toBeLessThan(0);
    });
  });

  it('clamps indexes into range', () => {
    expect(clampIndex(-3, 5)).toBe(0);
    expect(clampIndex(9, 5)).toBe(4);
    expect(clampIndex(2, 5)).toBe(2);
  });
});
