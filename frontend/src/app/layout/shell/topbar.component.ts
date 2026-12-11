import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { LayoutService } from '../../core/services/layout.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { UserDisplayService } from '../../core/services/user-display.service';
import { HasPermissionDirective } from '../../shared/directives/has-permission.directive';
import { DateRangeSelectorComponent } from './date-range-selector.component';
import { NAV_GROUPS } from './nav-items';
import { StoreSelectorComponent } from './store-selector.component';
import { ChangePasswordDialogComponent } from './change-password-dialog.component';

/**
 * Top bar: breadcrumb (from the active route's `data.title`), global search, the date-range / store filters
 * (only on pages that use them, and loaded lazily), notifications, the quick "New Sale" action and the
 * account menu (go to POS, change own password, logout).
 */
@Component({
  selector: 'app-topbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatBadgeModule,
    HasPermissionDirective,
    DateRangeSelectorComponent,
    StoreSelectorComponent
  ],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.scss'
})
export class TopbarComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  protected readonly layout = inject(LayoutService);
  protected readonly notifications = inject(NotificationCenterService);
  protected readonly user = inject(UserDisplayService);

  /** Current URL and the data of the deepest active route, refreshed on every completed navigation. */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  private readonly routeData = computed(() => {
    this.url();
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (route?.firstChild) {
      route = route.firstChild;
    }
    return (route?.data ?? {}) as { title?: string; showFilters?: boolean };
  });

  protected readonly pageTitle = computed(() => this.routeData().title ?? '');
  /** Date-range + store pickers only appear on pages that are actually filtered by them. */
  protected readonly showFilters = computed(() => this.routeData().showFilters === true);

  /** Sidebar group the current URL belongs to, for the breadcrumb ("Home / Inventory / Stock Takes"). */
  protected readonly section = computed(() => {
    const url = this.url().split('?')[0];
    const group = NAV_GROUPS.find((g) => g.items.some((item) => url === item.path || url.startsWith(item.path + '/')));
    return group && group.label !== 'Overview' ? group.label : '';
  });

  protected readonly searchControl = new FormControl('', { nonNullable: true });

  protected toggleSidebar(): void {
    this.layout.toggleSidebar();
  }

  protected search(event: Event): void {
    event.preventDefault();
    const q = this.searchControl.value.trim();
    this.router.navigate(['/sales'], { queryParams: q ? { q } : {} });
  }

  protected changePassword(): void {
    this.dialog.open(ChangePasswordDialogComponent, { width: '440px', disableClose: true });
  }

  protected logout(): void {
    this.authService.logout();
  }
}
