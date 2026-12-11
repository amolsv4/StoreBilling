import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from './auth.service';

/** Role codes are shown as words: `STORE_MANAGER` -> `Store Manager`. */
export function prettyRole(code: string): string {
  return code
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** How the signed-in user is presented in the shell: name, initials and role labels (one definition, used everywhere). */
@Injectable({ providedIn: 'root' })
export class UserDisplayService {
  private readonly authService = inject(AuthService);

  readonly name = computed(() => {
    const user = this.authService.currentUser();
    if (!user) {
      return '';
    }
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
    return fullName || user.username;
  });

  readonly initials = computed(() => {
    const name = this.name().trim();
    if (!name) {
      return '?';
    }
    const parts = name.split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : (parts[0]?.[1] ?? ''))).toUpperCase();
  });

  readonly roles = computed(() => (this.authService.currentUser()?.roles ?? []).map(prettyRole).join(', '));
}
