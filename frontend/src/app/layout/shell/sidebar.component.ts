import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LayoutService } from '../../core/services/layout.service';
import { UserDisplayService } from '../../core/services/user-display.service';
import { NAV_GROUPS, NavGroup } from './nav-items';

/**
 * Left navigation: brand, permission-filtered grouped links, and the signed-in user. Collapses to an icon
 * rail on desktop (remembered) and becomes an overlay drawer below the `md` breakpoint.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, MatIconModule, MatTooltipModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  host: {
    id: 'app-sidebar',
    '[class.is-rail]': 'layout.railMode()',
    '[class.is-open]': 'layout.mobileOpen()',
    '[attr.inert]': "layout.isMobile() && !layout.mobileOpen() ? '' : null"
  }
})
export class SidebarComponent {
  private readonly authService = inject(AuthService);
  protected readonly layout = inject(LayoutService);
  protected readonly user = inject(UserDisplayService);

  /** Nav groups reduced to what the signed-in user may see; empty groups disappear entirely. */
  protected readonly visibleGroups = computed<NavGroup[]>(() =>
    NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || this.authService.hasPermission(item.permission))
    })).filter((group) => group.items.length > 0)
  );
}
