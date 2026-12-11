import { BreakpointObserver } from '@angular/cdk/layout';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

const COLLAPSED_KEY = 'sb.sidebar.collapsed';
/** Matches `$bp-md` in styles/_tokens.scss: below this the sidebar becomes an overlay drawer. */
const MOBILE_QUERY = '(max-width: 959.98px)';

/** Sidebar state for the app shell: desktop expanded/collapsed (remembered) and the mobile drawer. */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly breakpoints = inject(BreakpointObserver);

  readonly isMobile = toSignal(this.breakpoints.observe(MOBILE_QUERY).pipe(map((state) => state.matches)), {
    initialValue: this.breakpoints.isMatched(MOBILE_QUERY)
  });

  private readonly _collapsed = signal(this.readCollapsed());
  /** The user's desktop preference; ignored on mobile where the sidebar is a drawer. */
  readonly collapsed = this._collapsed.asReadonly();
  /** True only when the narrow icon-rail layout is actually in effect. */
  readonly railMode = computed(() => this._collapsed() && !this.isMobile());

  private readonly _mobileOpen = signal(false);
  readonly mobileOpen = this._mobileOpen.asReadonly();

  toggleSidebar(): void {
    if (this.isMobile()) {
      this._mobileOpen.update((open) => !open);
      return;
    }
    const next = !this._collapsed();
    this._collapsed.set(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(next));
    } catch {
      // Storage can be unavailable (private mode); the preference just won't persist.
    }
  }

  closeMobile(): void {
    this._mobileOpen.set(false);
  }

  private readCollapsed(): boolean {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
