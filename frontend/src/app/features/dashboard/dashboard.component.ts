import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';
import { DashboardFilterService } from '../../core/services/dashboard-filter.service';
import { DASHBOARD_WIDGETS, packWidgets } from './dashboard-widgets.config';

/**
 * The dashboard page. It owns no data: it renders whichever widgets the signed-in user's permissions allow
 * (see `DASHBOARD_WIDGETS`), and every widget reads the shared date range / store from the header filters.
 * Open to any signed-in user (a permission-gated landing page would redirect-loop); a user with no dashboard
 * permission just sees an explanation.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, MatIconModule],
  template: `
    <header class="head">
      <h1>{{ greeting() }}</h1>
      <p>Here's how things look for <strong>{{ filter.label().toLowerCase() }}</strong>.</p>
    </header>

    @if (widgets().length > 0) {
      <div class="grid">
        @for (widget of widgets(); track widget.id) {
          <div class="cell" [attr.data-widget]="widget.id" [style.--span]="widget.placedSpan">
            <ng-container *ngComponentOutlet="widget.component" />
          </div>
        }
      </div>
    } @else {
      <div class="none">
        <mat-icon aria-hidden="true">lock_person</mat-icon>
        <h2>No dashboard widgets are enabled for your role</h2>
        <p>Ask an administrator to grant your role a dashboard permission. You can still use the menu on the left.</p>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; max-width: 1680px; margin: 0 auto; }
      .head { margin-bottom: 20px; }
      h1 { margin: 0; font-size: 26px; font-weight: 700; color: var(--app-text); letter-spacing: -0.01em; }
      .head p { margin: 4px 0 0; font-size: 14px; color: var(--app-text-muted); }
      .head strong { color: var(--app-text); font-weight: 600; }
      .grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 20px; align-items: stretch; }
      .cell { grid-column: span var(--span, 12); min-width: 0; }
      .none { display: flex; flex-direction: column; align-items: center; gap: 6px; max-width: 460px; margin: 64px auto; text-align: center; color: var(--app-text-muted); }
      .none mat-icon { width: 48px; height: 48px; font-size: 48px; color: var(--app-border-strong); }
      .none h2 { margin: 6px 0 0; font-size: 18px; color: var(--app-text); }
      .none p { margin: 0; font-size: 14px; }
      @media (max-width: 1279.98px) { .cell { grid-column: 1 / -1; } }
      @media (max-width: 600px) { h1 { font-size: 22px; } .grid { gap: 14px; } }
    `
  ]
})
export class DashboardComponent {
  private readonly authService = inject(AuthService);
  protected readonly filter = inject(DashboardFilterService);

  protected readonly widgets = computed(() =>
    packWidgets(DASHBOARD_WIDGETS.filter((widget) => widget.requires.some((permission) => this.authService.hasPermission(permission))))
  );

  protected readonly greeting = computed(() => {
    const user = this.authService.currentUser();
    const name = user ? [user.firstName, user.lastName].filter(Boolean)[0] || user.username : '';
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return name ? `${part}, ${name}` : part;
  });
}
