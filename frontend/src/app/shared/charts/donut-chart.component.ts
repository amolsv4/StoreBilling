import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DonutSegment, donutSegment } from './chart-utils';

export interface DonutDatum {
  key: string;
  name: string;
  value: number;
  /** Any CSS colour, normally a `var(--viz-n)` token (the neutral `--viz-other` for a folded "Other"). */
  color: string;
}

/**
 * Part-to-whole donut: a thin ring with 2px surface gaps, the total in the centre, and a legend that doubles
 * as the table twin (name, value and share for every segment, so nothing depends on colour or hover). Keep
 * it to about six segments - fold the tail into "Other" before calling.
 */
@Component({
  selector: 'app-donut-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './donut-chart.component.html',
  styleUrl: './donut-chart.component.scss'
})
export class DonutChartComponent {
  readonly data = input.required<DonutDatum[]>();
  readonly valueFormat = input<(value: number) => string>((value) => String(value));
  readonly centerValue = input('');
  readonly centerLabel = input('Total');
  readonly ariaLabel = input('Distribution');
  readonly tableView = input(false);

  protected readonly size = 176;
  private readonly outer = 82;
  private readonly inner = 60;
  protected readonly center = this.size / 2;

  protected readonly hoverKey = signal<string | null>(null);

  protected readonly total = computed(() => this.data().reduce((sum, d) => sum + Math.max(d.value, 0), 0));

  protected readonly rows = computed(() =>
    this.data().map((d) => ({ ...d, percent: this.total() > 0 ? (d.value / this.total()) * 100 : 0 }))
  );

  protected readonly arcs = computed(() => {
    const total = this.total();
    const visible = this.rows().filter((r) => r.value > 0);
    if (total <= 0) {
      return [];
    }
    if (visible.length === 1) {
      return [{ ...visible[0], full: true, shape: null as DonutSegment | null }];
    }
    let angle = 0;
    return visible.map((row) => {
      const sweep = (row.value / total) * Math.PI * 2;
      const shape = donutSegment(this.center, this.center, this.outer, this.inner, angle, angle + sweep, 2);
      angle += sweep;
      return { ...row, full: false, shape };
    });
  });

  protected readonly ringRadius = (this.outer + this.inner) / 2;
  protected readonly ringWidth = this.outer - this.inner;

  protected readonly active = computed(() => this.rows().find((r) => r.key === this.hoverKey()) ?? null);

  protected percentText(percent: number): string {
    return `${percent.toFixed(1)}%`;
  }

  protected lift(arc: { shape: DonutSegment | null; key: string }): string | null {
    return this.hoverKey() === arc.key && arc.shape ? `translate(${arc.shape.dx * 3}px, ${arc.shape.dy * 3}px)` : null;
  }

  protected set(key: string | null): void {
    this.hoverKey.set(key);
  }
}
