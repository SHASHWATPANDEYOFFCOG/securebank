import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

export interface AppNotification {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
  at: Date;
  read: boolean;
}

/**
 * Snackbars plus an in-session notification feed for the top-bar bell.
 * The feed only holds events from this browser session; it is never invented.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);
  private counter = 0;
  private readonly feed = signal<AppNotification[]>([]);

  readonly items = this.feed.asReadonly();
  readonly unread = computed(() => this.feed().filter(n => !n.read).length);

  success(message: string): void { this.show('success', message); }
  error(message: string): void { this.show('error', message, 6000); }
  info(message: string): void { this.show('info', message); }

  markAllRead(): void { this.feed.update(list => list.map(n => ({ ...n, read: true }))); }
  clear(): void { this.feed.set([]); }

  private show(kind: AppNotification['kind'], message: string, duration = 4000): void {
    this.snackBar.open(message, 'Dismiss', {
      duration,
      panelClass: [`snack-${kind}`],
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      politeness: kind === 'error' ? 'assertive' : 'polite',
    });
    this.feed.update(list => [{ id: ++this.counter, kind, message, at: new Date(), read: false }, ...list].slice(0, 20));
  }
}

/** Counts in-flight HTTP requests to drive the global progress bar. */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly pending = signal(0);
  readonly busy = computed(() => this.pending() > 0);

  start(): void { this.pending.update(n => n + 1); }
  stop(): void { this.pending.update(n => Math.max(0, n - 1)); }
}

/** Viewer conveniences only (never sensitive data), remembered in localStorage. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  readonly hideBalances = signal(this.read('sb.hideBalances') === '1');
  readonly reduceMotion = signal(this.read('sb.reduceMotion') === '1');

  constructor() {
    effect(() => this.write('sb.hideBalances', this.hideBalances() ? '1' : '0'));
    effect(() => {
      const reduce = this.reduceMotion();
      this.write('sb.reduceMotion', reduce ? '1' : '0');
      document.documentElement.classList.toggle('reduce-motion', reduce);
    });
  }

  toggleBalances(): void { this.hideBalances.update(v => !v); }

  private read(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  private write(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
  }
}
