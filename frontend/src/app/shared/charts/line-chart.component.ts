import { ChangeDetectionStrategy, Component, computed, input, signal, viewChild } from '@angular/core';
import { ElementSizeDirective } from '../directives/element-size.directive';
import { areaPath, clampIndex, compactNumber, linePath, niceScale, sparseLabelIndexes } from './chart-utils';

export interface LineSeries {
  name: string;
  values: number[];
  /** Any CSS colour, normally a `var(--viz-n)` token. */
  color: string;
  /** Faint wash under the line (10% of the series colour) - for the series the story is about. */
  area?: boolean;
}

/**
 * Interactive line/area chart in plain SVG: 2px lines, hairline recessive grid, end-dots with a surface ring,
 * a crosshair that snaps to the nearest point and lists every series in one tooltip. Reachable by keyboard
 * (arrow keys) and available as a table. Series colours come from the caller so colour follows the entity.
 */
@Component({
  selector: 'app-line-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementSizeDirective],
  templateUrl: './line-chart.component.html',
  styleUrl: './line-chart.component.scss'
})
export class LineChartComponent {
  readonly labels = input.required<string[]>();
  /** Fuller labels for tooltip/table (e.g. "Mon, 14 Oct"); falls back to `labels`. */
  readonly tooltipLabels = input<string[] | null>(null);
  readonly series = input.required<LineSeries[]>();
  readonly valueFormat = input<(value: number) => string>((value) => String(value));
  readonly axisFormat = input<(value: number) => string>(compactNumber);
  readonly height = input(260);
  readonly tableView = input(false);
  readonly ariaLabel = input('Line chart');
  /** Caption/first column header for the table twin. */
  readonly caption = input('Period');

  private readonly sizer = viewChild.required(ElementSizeDirective);

  protected readonly pad = { top: 14, right: 20, bottom: 28, left: 46 };
  protected readonly hoverIndex = signal<number | null>(null);

  protected readonly width = computed(() => Math.max(this.sizer().width(), 240));
  /** Height of the plot area: whatever the card gives it, but never less than the requested minimum. */
  protected readonly boxHeight = computed(() => Math.max(this.sizer().height(), this.height()));
  protected readonly plotWidth = computed(() => this.width() - this.pad.left - this.pad.right);
  protected readonly plotHeight = computed(() => this.boxHeight() - this.pad.top - this.pad.bottom);
  protected readonly count = computed(() => Math.max(...this.series().map((s) => s.values.length), this.labels().length, 0));

  protected readonly scale = computed(() => {
    const all = this.series().flatMap((s) => s.values);
    return niceScale(Math.max(0, ...all), 4);
  });

  protected readonly baselineY = computed(() => this.pad.top + this.plotHeight());

  protected x(index: number): number {
    const n = this.count();
    return this.pad.left + (n <= 1 ? this.plotWidth() / 2 : (index * this.plotWidth()) / (n - 1));
  }

  protected y(value: number): number {
    return this.pad.top + this.plotHeight() - (value / this.scale().max) * this.plotHeight();
  }

  protected readonly drawn = computed(() =>
    this.series().map((s) => {
      const points = s.values.map((value, i) => ({ x: this.x(i), y: this.y(value) }));
      return {
        ...s,
        points,
        line: linePath(points),
        area: s.area ? areaPath(points, this.baselineY()) : '',
        end: points.length ? points[points.length - 1] : null,
        endValue: s.values.length ? s.values[s.values.length - 1] : null
      };
    })
  );

  /** Anchor for the single direct label (the end value of the first series). */
  protected readonly primaryEnd = computed(() => {
    const first = this.drawn()[0];
    return first && first.end ? { x: first.end.x, y: first.end.y, value: first.endValue ?? 0 } : null;
  });

  protected readonly yTicks = computed(() => this.scale().ticks.map((tick) => ({ y: this.y(tick), label: this.axisFormat()(tick) })));

  protected readonly xTicks = computed(() => {
    const shown = sparseLabelIndexes(this.count(), this.plotWidth());
    return this.labels()
      .map((label, i) => ({ x: this.x(i), label, show: shown.has(i) }))
      .filter((tick) => tick.show);
  });

  /** Changes whenever the data does, so the draw-in animation replays on a new dataset only. */
  protected readonly renderKey = computed(() => this.series().map((s) => s.values.join(',')).join('|'));

  protected readonly summary = computed(() => {
    const first = this.series()[0];
    if (!first || first.values.length === 0) {
      return this.ariaLabel();
    }
    const last = first.values[first.values.length - 1];
    return `${this.ariaLabel()}. ${first.name}: latest ${this.valueFormat()(last)}. Use the arrow keys to read each point.`;
  });

  protected readonly tooltip = computed(() => {
    const index = this.hoverIndex();
    if (index === null || index >= this.count()) {
      return null;
    }
    const left = this.x(index);
    return {
      index,
      left,
      flip: left > this.width() * 0.55,
      title: (this.tooltipLabels() ?? this.labels())[index] ?? '',
      rows: this.series().map((s) => ({ name: s.name, color: s.color, value: s.values[index] ?? 0 })),
      dots: this.drawn().filter((s) => s.points[index]).map((s) => ({ color: s.color, point: s.points[index] }))
    };
  });

  protected tableRows = computed(() =>
    Array.from({ length: this.count() }, (_, i) => ({
      label: (this.tooltipLabels() ?? this.labels())[i] ?? '',
      values: this.series().map((s) => s.values[i] ?? 0)
    }))
  );

  protected onPointerMove(event: PointerEvent): void {
    const svg = event.currentTarget as SVGElement;
    const rect = svg.getBoundingClientRect();
    const n = this.count();
    if (n === 0) {
      return;
    }
    const relative = event.clientX - rect.left - this.pad.left;
    const index = n <= 1 ? 0 : Math.round((relative / this.plotWidth()) * (n - 1));
    this.hoverIndex.set(clampIndex(index, n));
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.count();
    const current = this.hoverIndex() ?? n - 1;
    if (event.key === 'ArrowRight') {
      this.hoverIndex.set(clampIndex(current + 1, n));
    } else if (event.key === 'ArrowLeft') {
      this.hoverIndex.set(clampIndex(current - 1, n));
    } else if (event.key === 'Home') {
      this.hoverIndex.set(0);
    } else if (event.key === 'End') {
      this.hoverIndex.set(n - 1);
    } else if (event.key === 'Escape') {
      this.hoverIndex.set(null);
      return;
    } else {
      return;
    }
    event.preventDefault();
  }

  protected onFocus(): void {
    if (this.hoverIndex() === null && this.count() > 0) {
      this.hoverIndex.set(this.count() - 1);
    }
  }

  protected clear(): void {
    this.hoverIndex.set(null);
  }
}
