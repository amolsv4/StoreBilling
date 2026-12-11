import { Injectable, computed, signal } from '@angular/core';

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  icon: string;
  /** In-app route the notification links to. */
  link: string;
  severity: 'info' | 'warning' | 'danger';
}

/**
 * What the header bell shows. Entries are derived from real data (low stock, open bills) by whoever
 * loads it - the dashboard sets them - not from the backend's logging-only notification stub.
 * "Unread" is session-local: dismissing just clears the badge until the next refresh of the data.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly _items = signal<AppNotification[]>([]);
  private readonly _seen = signal<ReadonlySet<string>>(new Set());

  readonly items = this._items.asReadonly();
  readonly unreadCount = computed(() => this._items().filter((item) => !this._seen().has(item.id)).length);

  set(items: AppNotification[]): void {
    this._items.set(items);
  }

  markAllRead(): void {
    this._seen.set(new Set(this._items().map((item) => item.id)));
  }
}
