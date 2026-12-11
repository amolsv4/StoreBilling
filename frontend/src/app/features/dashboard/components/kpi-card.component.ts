import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { SparklineComponent } from '../../../shared/charts/sparkline.component';
import { CountUpDirective } from '../../../shared/directives/count-up.directive';

/**
 * One stat tile: label, headline number (counts up), a signed delta with arrow + text (never colour alone)
 * against a named period, a sparkline and an optional "go there" link. `goodWhenUp=false` flips the colour of
 * the delta for metrics where lower is better.
 */
@Component({
  selector: 'app-kpi-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, RouterLink, CountUpDirective, SparklineComponent],
  template: `
    <article class="kpi" [class.is-primary]="primary()" [class.is-attention]="attention()">
      <header>
        <span class="icon" aria-hidden="true"><mat-icon>{{ icon() }}</mat-icon></span>
        <h3>{{ label() }}</h3>
        @if (sample()) {
          <span class="sample" matTooltip="Illustrative data - cost price is not captured by the system yet." tabindex="0">Sample</span>
        }
      </header>

      <div class="value" role="group" [attr.aria-label]="label() + ': ' + format()(value())">
        <span [appCountUp]="value()" [countUpFormat]="format()">{{ format()(value()) }}</span>
      </div>

      <footer>
        <div class="meta">
          @if (change() !== null && change() !== undefined) {
            <span class="delta" [class.good]="tone() === 'good'" [class.bad]="tone() === 'bad'">
              <mat-icon aria-hidden="true">{{ arrow() }}</mat-icon>{{ deltaText() }}
            </span>
            <span class="vs">{{ comparison() }}</span>
          } @else if (note()) {
            <span class="vs note">{{ note() }}</span>
          } @else if (change() === null) {
            <span class="vs">No earlier data to compare</span>
          }
        </div>
        @if (trend() && trend()!.length > 1) {
          <app-sparkline class="spark" [values]="trend()!" />
        }
      </footer>

      @if (link()) {
        <a class="link" [routerLink]="link()">{{ linkLabel() }}<mat-icon aria-hidden="true">arrow_forward</mat-icon></a>
      }
    </article>
  `,
  styleUrl: './kpi-card.component.scss'
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly icon = input.required<string>();
  readonly value = input.required<number>();
  readonly format = input<(value: number) => string>((value) => String(value));
  /** Percent change; `undefined` = no delta row, `null` = nothing to compare with. */
  readonly change = input<number | null | undefined>(undefined);
  readonly goodWhenUp = input(true);
  readonly comparison = input('vs previous period');
  readonly trend = input<number[] | null>(null);
  readonly note = input('');
  readonly link = input<string | null>(null);
  readonly linkLabel = input('View details');
  readonly primary = input(false);
  readonly attention = input(false);
  readonly sample = input(false);

  protected readonly tone = computed<'good' | 'bad' | 'flat'>(() => {
    const change = this.change();
    if (!change) {
      return 'flat';
    }
    return change > 0 === this.goodWhenUp() ? 'good' : 'bad';
  });

  protected readonly arrow = computed(() => {
    const change = this.change() ?? 0;
    return change > 0 ? 'arrow_upward' : change < 0 ? 'arrow_downward' : 'remove';
  });

  protected readonly deltaText = computed(() => {
    const change = this.change() ?? 0;
    const sign = change > 0 ? '+' : '';
    return `${sign}${change.toFixed(1)}%`;
  });
}
