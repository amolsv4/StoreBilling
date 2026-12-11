import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

/**
 * The card every dashboard widget lives in: title, optional "Sample data" marker, optional table-view toggle
 * and a consistent set of states - skeleton on first load, previous content dimmed while refetching (no
 * layout jump), an error with retry, and an empty message.
 */
@Component({
  selector: 'app-widget-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './widget-card.component.html',
  styleUrl: './widget-card.component.scss'
})
export class WidgetCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  /** First load: show the skeleton. */
  readonly loading = input(false);
  /** Reload with previous data on screen: dim it instead of replacing it. */
  readonly refreshing = input(false);
  readonly error = input<string | null>(null);
  readonly empty = input(false);
  readonly emptyMessage = input('Nothing to show for this period.');
  /** Marks a widget fed by illustrative data because the real source does not exist yet. */
  readonly sample = input(false);
  readonly sampleHint = input('Illustrative data - this metric is not captured by the system yet.');
  /** Show the chart/table switch (the table is the accessible twin of the chart). */
  readonly tableToggle = input(false);
  readonly skeletonHeight = input(220);
  readonly tableView = model(false);
  readonly retry = output<void>();
}
