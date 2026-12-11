import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { linePath, round } from './chart-utils';

/**
 * Stat-tile trend: the whole series in the neutral context colour, with the current (last) segment and an
 * end-dot in the accent - a glance shows the shape and where "now" is. Decorative (aria-hidden): the tile's
 * number and delta carry the meaning.
 */
@Component({
  selector: 'app-sparkline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="width()" [attr.height]="height()" [attr.viewBox]="'0 0 ' + width() + ' ' + height()" aria-hidden="true" focusable="false">
      @if (geometry(); as g) {
        <path class="context" [attr.d]="g.all" />
        @if (g.last) {
          <path class="current" [attr.d]="g.last" />
        }
        <circle class="dot" r="4" [attr.cx]="g.end.x" [attr.cy]="g.end.y" />
      }
    </svg>
  `,
  styles: [
    `
      :host { display: inline-block; line-height: 0; }
      svg { overflow: visible; }
      path { fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .context { stroke: #cbd5e1; }
      .current { stroke: var(--viz-1); }
      .dot { fill: var(--viz-1); stroke: var(--app-card); stroke-width: 2px; }
    `
  ]
})
export class SparklineComponent {
  readonly values = input.required<number[]>();
  readonly width = input(96);
  readonly height = input(34);

  protected readonly geometry = computed(() => {
    const values = this.values();
    if (values.length === 0) {
      return null;
    }
    const inset = 5; // room for the end-dot and its ring
    const w = this.width() - inset * 2;
    const h = this.height() - inset * 2;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const points = values.map((value, i) => ({
      x: round(inset + (values.length === 1 ? w : (i * w) / (values.length - 1))),
      y: round(inset + (span === 0 ? h / 2 : h - ((value - min) / span) * h))
    }));
    const end = points[points.length - 1];
    return {
      all: linePath(points),
      last: points.length > 1 ? linePath(points.slice(-2)) : '',
      end
    };
  });
}
