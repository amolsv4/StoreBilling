import { ChangeDetectionStrategy, Component, computed, input, signal, viewChild } from '@angular/core';
import { ElementSizeDirective } from '../directives/element-size.directive';
import { clampIndex, compactNumber, niceScale, sparseLabelIndexes, topRoundedBar } from './chart-utils';

export interface BarSeries {
  name: string;
  values: number[];
  /** Any CSS colour, normally a `var(--viz-n)` token. */
  color: string;
}

/**
 * Column chart in plain SVG. Marks follow the house spec: at most 24px thick, 4px rounded at the data end and
 * square on the baseline, a 2px surface gap between neighbours, hairline grid. Two modes:
 *  - grouped series (e.g. revenue vs profit): one colour per series, legend shown;
 *  - emphasis (`highlightIndex`): the one bar the story is about wears the accent and gets a value label, the
 *    rest are neutral context.
 * Each column is its own hover/focus target and lifts on hover; values are always reachable via the table view.
 */
@Component({
  selector: 'app-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementSizeDirective],
  templateUrl: './bar-chart.component.html',
  styleUrl: './bar-chart.component.scss'
})
export class BarChartComponent {
  readonly categories = input.required<string[]>();
  readonly tooltipLabels = input<string[] | null>(null);
  readonly series = input.required<BarSeries[]>();
  /** Emphasis mode: index of the one highlighted category (first series only). */
  readonly highlightIndex = input<number | null>(null);
  readonly valueFormat = input<(value: number) => string>((value) => String(value));
  readonly axisFormat = input<(value: number) => string>(compactNumber);
  readonly height = input(240);
  readonly tableView = input(false);
  readonly ariaLabel = input('Bar chart');
  readonly caption = input('Category');
  readonly maxBarWidth = input(24);

  private readonly sizer = viewChild.required(ElementSizeDirective);

  protected readonly pad = { top: 22, right: 12, bottom: 28, left: 46 };
  protected readonly hoverIndex = signal<number | null>(null);

  protected readonly width = computed(() => Math.max(this.sizer().width(), 240));
  /** Height of the plot area: whatever the card gives it, but never less than the requested minimum. */
  protected readonly boxHeight = computed(() => Math.max(this.sizer().height(), this.height()));
  protected readonly plotWidth = computed(() => this.width() - this.pad.left - this.pad.right);
  protected readonly plotHeight = computed(() => this.boxHeight() - this.pad.top - this.pad.bottom);
  protected readonly count = computed(() => this.categories().length);
  protected readonly baselineY = computed(() => this.pad.top + this.plotHeight());
  protected readonly slot = computed(() => (this.count() ? this.plotWidth() / this.count() : 0));

  protected readonly scale = computed(() => niceScale(Math.max(0, ...this.series().flatMap((s) => s.values)), 4));

  protected y(value: number): number {
    return this.pad.top + this.plotHeight() - (value / this.scale().max) * this.plotHeight();
  }

  protected readonly yTicks = computed(() => this.scale().ticks.map((tick) => ({ y: this.y(tick), label: this.axisFormat()(tick) })));

  protected readonly xTicks = computed(() => {
    const shown = sparseLabelIndexes(this.count(), this.plotWidth(), 44);
    return this.categories()
      .map((label, i) => ({ x: this.pad.left + this.slot() * (i + 0.5), label, show: shown.has(i) }))
      .filter((tick) => tick.show);
  });

  /** Geometry of every bar, grouped per category. */
  protected readonly bars = computed(() => {
    const k = Math.max(this.series().length, 1);
    const gap = 2;
    const barWidth = Math.max(2, Math.min(this.maxBarWidth(), (this.slot() * 0.72 - gap * (k - 1)) / k));
    const groupWidth = barWidth * k + gap * (k - 1);
    const highlight = this.highlightIndex();
    return this.categories().map((_, i) => {
      const groupX = this.pad.left + this.slot() * i + (this.slot() - groupWidth) / 2;
      return this.series().map((s, j) => {
        const value = s.values[i] ?? 0;
        const top = this.y(value);
        const x = groupX + j * (barWidth + gap);
        const emphasised = highlight !== null && j === 0;
        return {
          path: topRoundedBar(x, top, barWidth, this.baselineY() - top),
          color: emphasised && i !== highlight ? 'var(--viz-other)' : s.color,
          x,
          top,
          width: barWidth,
          value
        };
      });
    });
  });

  protected readonly peakLabel = computed(() => {
    const index = this.highlightIndex();
    if (index === null || !this.bars()[index]?.[0]) {
      return null;
    }
    const bar = this.bars()[index][0];
    return { x: bar.x + bar.width / 2, y: bar.top - 6, text: this.valueFormat()(bar.value) };
  });

  protected readonly renderKey = computed(() => this.series().map((s) => s.values.join(',')).join('|'));

  protected readonly summary = computed(() => `${this.ariaLabel()}. Use the arrow keys to read each column.`);

  protected readonly tooltip = computed(() => {
    const index = this.hoverIndex();
    if (index === null || index >= this.count()) {
      return null;
    }
    const left = this.pad.left + this.slot() * (index + 0.5);
    return {
      index,
      left,
      flip: left > this.width() * 0.6,
      title: (this.tooltipLabels() ?? this.categories())[index] ?? '',
      rows: this.series().map((s, j) => ({
        name: s.name,
        color: this.bars()[index]?.[j]?.color ?? s.color,
        value: s.values[index] ?? 0
      }))
    };
  });

  protected tableRows = computed(() =>
    this.categories().map((_, i) => ({
      label: (this.tooltipLabels() ?? this.categories())[i] ?? '',
      values: this.series().map((s) => s.values[i] ?? 0)
    }))
  );

  protected onPointerMove(event: PointerEvent): void {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect();
    const relative = event.clientX - rect.left - this.pad.left;
    if (this.count() === 0 || this.slot() === 0) {
      return;
    }
    this.hoverIndex.set(clampIndex(Math.floor(relative / this.slot()), this.count()));
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.count();
    const current = this.hoverIndex() ?? 0;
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
      this.hoverIndex.set(this.highlightIndex() ?? 0);
    }
  }

  protected clear(): void {
    this.hoverIndex.set(null);
  }
}
