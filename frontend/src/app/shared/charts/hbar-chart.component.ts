import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface HBarDatum {
  key: string;
  name: string;
  value: number;
  /** Secondary line under the bar, e.g. "12 payments · 42.0%". */
  detail?: string;
}

/**
 * Horizontal bars for nominal categories (payment methods). One series, so every bar wears the same
 * slot-1 hue (colour is not re-used to encode value), bars are 14px with a 4px rounded tip, and each row's
 * value sits on the label line - so the figures are on screen and the list is its own table twin. Rows stack
 * (label + value, bar, detail) so the bars keep the card's full width however narrow the card is.
 */
@Component({
  selector: 'app-hbar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="hbars" [attr.aria-label]="ariaLabel()">
      @for (row of rows(); track row.key) {
        <li>
          <div class="top">
            <span class="name">{{ row.name }}</span>
            <span class="value">{{ valueFormat()(row.value) }}</span>
          </div>
          <div class="track" aria-hidden="true">
            <div class="fill" [style.width.%]="row.width"></div>
          </div>
          @if (row.detail) {
            <span class="detail">{{ row.detail }}</span>
          }
        </li>
      }
    </ul>
  `,
  styles: [
    `
      :host { display: block; }
      .hbars { margin: 0; padding: 0; list-style: none; display: grid; gap: 16px; }
      li { display: grid; row-gap: 6px; }
      .top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
      .name { font-size: 13px; font-weight: 500; color: var(--viz-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .value { font-size: 14px; font-weight: 700; color: var(--viz-ink); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .track { height: 14px; border-radius: 4px; background: #f1f5f9; overflow: hidden; }
      .fill { height: 100%; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--viz-1); transform-origin: left; animation: grow-x 0.55s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
      .detail { font-size: 12px; color: var(--viz-ink-2); }
      @keyframes grow-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    `
  ]
})
export class HBarChartComponent {
  readonly data = input.required<HBarDatum[]>();
  readonly valueFormat = input<(value: number) => string>((value) => String(value));
  readonly ariaLabel = input('Breakdown');

  protected readonly rows = computed(() => {
    const max = Math.max(0, ...this.data().map((d) => d.value));
    return this.data().map((d) => ({ ...d, width: max > 0 ? Math.max((d.value / max) * 100, 1.5) : 0 }));
  });
}
