/** Pure helpers shared by the SVG chart components (no DOM access, so they are unit-testable). */

/** A readable y-axis: round tick values starting at 0 and a "nice" upper bound at or above `max`. */
export function niceScale(max: number, tickCount = 4): { max: number; ticks: number[] } {
  if (!isFinite(max) || max <= 0) {
    return { max: 1, ticks: [0, 1] };
  }
  const maxIntervals = tickCount + 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max / maxIntervals)));
  let step = magnitude * 10;
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (Math.ceil(max / (multiple * magnitude)) <= maxIntervals) {
      step = multiple * magnitude;
      break;
    }
  }
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= niceMax + step / 2; value += step) {
    ticks.push(Number(value.toFixed(10)));
  }
  return { max: niceMax, ticks };
}

/** 1,234 -> "1.2K", 1,200,000 -> "1.2M" (axis ticks stay short; exact values live in tooltips/tables). */
export function compactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return trim(value / 1_000_000_000) + 'B';
  if (abs >= 1_000_000) return trim(value / 1_000_000) + 'M';
  if (abs >= 1_000) return trim(value / 1_000) + 'K';
  return trim(value);
}

function trim(value: number): string {
  return Number(value.toFixed(1)).toString();
}

/** Every n-th index so that labels at least `minGap` px apart are shown, always including the last one. */
export function sparseLabelIndexes(count: number, plotWidth: number, minGap = 64): Set<number> {
  const result = new Set<number>();
  if (count <= 0) {
    return result;
  }
  const perLabel = Math.max(1, Math.ceil((minGap * (count - 1)) / Math.max(plotWidth, 1)));
  for (let i = 0; i < count; i += perLabel) {
    result.add(i);
  }
  // Keep the final label only if it does not crowd the previous shown one.
  const last = count - 1;
  const lastShown = Math.max(...result);
  if (last !== lastShown && last - lastShown >= perLabel * 0.6) {
    result.add(last);
  }
  return result;
}

/** SVG path for a polyline through the given points. */
export function linePath(points: ReadonlyArray<{ x: number; y: number }>): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(p.x)},${round(p.y)}`).join(' ');
}

/** Closed area under a polyline down to `baselineY`. */
export function areaPath(points: ReadonlyArray<{ x: number; y: number }>, baselineY: number): string {
  if (points.length === 0) {
    return '';
  }
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)} L${round(last.x)},${round(baselineY)} L${round(first.x)},${round(baselineY)} Z`;
}

/**
 * A column that is rounded only at its data end (the top, 4px) and square at the baseline, as the chart
 * mark spec asks. Heights under 1px are drawn as a flat hairline so tiny values stay visible.
 */
export function topRoundedBar(x: number, y: number, width: number, height: number, radius = 4): string {
  const h = Math.max(height, 0);
  if (h < 1) {
    return `M${round(x)},${round(y + h)} h${round(width)} v${-round(Math.max(h, 0.5))} h${-round(width)} Z`;
  }
  const r = Math.min(radius, width / 2, h);
  return [
    `M${round(x)},${round(y + h)}`,
    `V${round(y + r)}`,
    `Q${round(x)},${round(y)} ${round(x + r)},${round(y)}`,
    `H${round(x + width - r)}`,
    `Q${round(x + width)},${round(y)} ${round(x + width)},${round(y + r)}`,
    `V${round(y + h)}`,
    'Z'
  ].join(' ');
}

export interface DonutSegment {
  path: string;
  /** Mid-angle direction vector (unit), used to nudge a hovered segment outward. */
  dx: number;
  dy: number;
}

/**
 * Annular sector from `start` to `end` radians (0 = 12 o'clock, clockwise). `gapPx` of the surface colour is
 * left between neighbouring segments by shrinking each by half the gap at both ends.
 */
export function donutSegment(cx: number, cy: number, outer: number, inner: number, start: number, end: number, gapPx = 2): DonutSegment {
  const padOuter = gapPx / 2 / outer;
  const padInner = gapPx / 2 / inner;
  const a0 = start + padOuter;
  const a1 = Math.max(end - padOuter, a0 + 0.001);
  const b0 = start + padInner;
  const b1 = Math.max(end - padInner, b0 + 0.001);
  const point = (r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [ox0, oy0] = point(outer, a0);
  const [ox1, oy1] = point(outer, a1);
  const [ix1, iy1] = point(inner, b1);
  const [ix0, iy0] = point(inner, b0);
  const path = [
    `M${round(ox0)},${round(oy0)}`,
    `A${outer},${outer} 0 ${large} 1 ${round(ox1)},${round(oy1)}`,
    `L${round(ix1)},${round(iy1)}`,
    `A${inner},${inner} 0 ${large} 0 ${round(ix0)},${round(iy0)}`,
    'Z'
  ].join(' ');
  const mid = (start + end) / 2;
  return { path, dx: Math.sin(mid), dy: -Math.cos(mid) };
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Clamp an index into [0, count-1]. */
export function clampIndex(index: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index));
}
