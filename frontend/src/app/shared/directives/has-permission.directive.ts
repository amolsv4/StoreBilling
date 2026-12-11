import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';

/**
 * Structural permission gate: `<button *appHasPermission="'SALES_CREATE'">` renders only while the
 * signed-in user holds that permission; pass an array to allow any of several
 * (`*appHasPermission="['DASHBOARD_SALES', 'DASHBOARD_VIEW']"`) or set `appHasPermissionMode="all"`
 * to require every code. Reacts to permission changes (e.g. the async load after a page refresh).
 *
 * This only hides UI - the backend still enforces every permission - so it is a usability layer,
 * never the security boundary.
 */
@Directive({
  selector: '[appHasPermission]',
  standalone: true
})
export class HasPermissionDirective {
  private readonly authService = inject(AuthService);
  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);

  readonly appHasPermission = input.required<string | readonly string[]>();
  readonly appHasPermissionMode = input<'any' | 'all'>('any');

  private rendered = false;

  constructor() {
    effect(() => {
      const required = this.appHasPermission();
      const codes = typeof required === 'string' ? [required] : required;
      const allowed =
        this.appHasPermissionMode() === 'all'
          ? codes.every((code) => this.authService.hasPermission(code))
          : codes.length === 0 || codes.some((code) => this.authService.hasPermission(code));

      if (allowed && !this.rendered) {
        this.viewContainer.createEmbeddedView(this.templateRef);
        this.rendered = true;
      } else if (!allowed && this.rendered) {
        this.viewContainer.clear();
        this.rendered = false;
      }
    });
  }
}
