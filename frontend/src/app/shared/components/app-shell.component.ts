import { BreakpointObserver } from '@angular/cdk/layout';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SecurityService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { LogoComponent } from './ui.components';

interface NavItem { label: string; icon: string; link: string; exact?: boolean; }
interface NavGroup { title: string; items: NavItem[]; }

const CUSTOMER_NAV: NavGroup[] = [
  { title: 'Banking', items: [
    { label: 'Overview', icon: 'space_dashboard', link: '/dashboard' },
    { label: 'My Accounts', icon: 'account_balance_wallet', link: '/accounts' },
    { label: 'Transfers', icon: 'send_money', link: '/transfers' },
    { label: 'Payees', icon: 'group', link: '/payees' },
    { label: 'Transaction History', icon: 'receipt_long', link: '/transactions' },
  ] },
  { title: 'Protection', items: [
    { label: 'Scam Shield', icon: 'shield_lock', link: '/scam-shield' },
    { label: 'Report a Scam', icon: 'report', link: '/report-scam' },
    { label: 'Security Center', icon: 'verified_user', link: '/security', exact: true },
  ] },
  { title: 'Account', items: [{ label: 'Settings', icon: 'settings', link: '/settings' }] },
];

const ADMIN_NAV: NavGroup[] = [
  { title: 'Operations', items: [
    { label: 'Overview', icon: 'space_dashboard', link: '/admin', exact: true },
    { label: 'Users', icon: 'group', link: '/admin/users' },
    { label: 'Accounts', icon: 'account_balance', link: '/admin/accounts' },
    { label: 'Transactions', icon: 'receipt_long', link: '/admin/transactions' },
  ] },
  { title: 'Fraud', items: [
    { label: 'Fraud Monitoring', icon: 'monitoring', link: '/admin/fraud' },
    { label: 'Held Transfers', icon: 'pause_circle', link: '/admin/held-transfers' },
    { label: 'Scam Reports', icon: 'report', link: '/admin/reports' },
    { label: 'Mule Detection', icon: 'hub', link: '/admin/mule-detection' },
    { label: 'Audit Logs', icon: 'history', link: '/admin/audit-logs' },
  ] },
  { title: 'Account', items: [{ label: 'Settings', icon: 'settings', link: '/settings' }] },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, MatMenuModule, MatTooltipModule, DatePipe, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="shell" [class.mobile]="isMobile()">
      @if (isMobile() && drawerOpen()) { <div class="scrim" (click)="drawerOpen.set(false)" aria-hidden="true"></div> }

      <aside class="sidebar" [class.open]="drawerOpen()" [attr.aria-hidden]="isMobile() && !drawerOpen() ? 'true' : null">
        <div class="brand">
          <app-logo />
          @if (isMobile()) {
            <button type="button" class="icon-btn" (click)="drawerOpen.set(false)" aria-label="Close menu"><mat-icon>close</mat-icon></button>
          }
        </div>
        @if (auth.isAdmin()) { <div class="role-pill"><mat-icon>admin_panel_settings</mat-icon> Fraud operations</div> }
        <nav aria-label="Main">
          @for (group of nav(); track group.title) {
            <div class="group">
              <span class="group-title">{{ group.title }}</span>
              @for (item of group.items; track item.link) {
                <a class="nav-link" [routerLink]="item.link" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!item.exact }"
                   (click)="drawerOpen.set(false)" ariaCurrentWhenActive="page">
                  <mat-icon>{{ item.icon }}</mat-icon><span>{{ item.label }}</span>
                </a>
              }
            </div>
          }
        </nav>
        <div class="side-foot">
          @if (!auth.isAdmin()) {
            <div class="shield-status" [class.frozen]="frozen()">
              <mat-icon class="filled">{{ frozen() ? 'ac_unit' : 'shield' }}</mat-icon>
              <div>
                <strong>{{ frozen() ? 'Accounts frozen' : 'Scam Shield active' }}</strong>
                <span>{{ frozen() ? 'Panic Freeze is on' : 'Every transfer is checked' }}</span>
              </div>
            </div>
          }
          <div class="helpline"><mat-icon>call</mat-icon> Cyber fraud helpline <b>1930</b></div>
        </div>
      </aside>

      <div class="main-col">
        <header class="topbar">
          @if (isMobile()) {
            <button type="button" class="icon-btn" (click)="drawerOpen.set(true)" aria-label="Open menu"><mat-icon>menu</mat-icon></button>
            <app-logo [compact]="true" [size]="28" />
          }
          <div class="crumbs">
            <span class="hello">{{ pageTitle() }}</span>
            <span class="date">{{ today | date: 'EEEE, d MMMM' }}</span>
          </div>
          <span class="spacer"></span>

          @if (!auth.isAdmin() && !isMobile()) {
            <span class="chip" [class.success]="!frozen()" [class.danger]="frozen()" [matTooltip]="frozen() ? 'Your accounts are frozen' : 'Scam Shield is checking every transfer'">
              <mat-icon class="filled">{{ frozen() ? 'ac_unit' : 'verified_user' }}</mat-icon>{{ frozen() ? 'Frozen' : 'Protected' }}
            </span>
          }

          <button type="button" class="icon-btn bell" [matMenuTriggerFor]="notifMenu" (menuOpened)="notify.markAllRead()"
                  [attr.aria-label]="'Notifications, ' + notify.unread() + ' unread'">
            <mat-icon>notifications</mat-icon>
            @if (notify.unread() > 0) { <span class="badge num">{{ notify.unread() }}</span> }
          </button>
          <mat-menu #notifMenu="matMenu" xPosition="before" class="notif-menu">
            <div class="notif" (click)="$event.stopPropagation()">
              <div class="notif-head"><strong>Notifications</strong>
                @if (notify.items().length) { <button type="button" class="link-btn small" (click)="notify.clear()">Clear</button> }
              </div>
              @for (n of notify.items(); track n.id) {
                <div class="notif-item">
                  <mat-icon [class]="n.kind">{{ n.kind === 'success' ? 'check_circle' : n.kind === 'error' ? 'error' : 'info' }}</mat-icon>
                  <div><p>{{ n.message }}</p><span>{{ n.at | date: 'h:mm a' }}</span></div>
                </div>
              } @empty {
                <p class="muted small notif-empty">You're all caught up. Updates from this session appear here.</p>
              }
            </div>
          </mat-menu>

          <button type="button" class="profile" [matMenuTriggerFor]="profileMenu" aria-label="Account menu">
            <span class="avatar">{{ initials() }}</span>
            @if (!isMobile()) {
              <span class="who"><b>{{ auth.user()?.fullName }}</b><small>{{ auth.isAdmin() ? 'Administrator' : 'Personal banking' }}</small></span>
              <mat-icon>expand_more</mat-icon>
            }
          </button>
          <mat-menu #profileMenu="matMenu" xPosition="before">
            <div class="menu-user"><b>{{ auth.user()?.fullName }}</b><span>{{ auth.user()?.email }}</span></div>
            @if (!auth.isAdmin()) {
              <button mat-menu-item routerLink="/security"><mat-icon>verified_user</mat-icon>Security center</button>
            }
            <button mat-menu-item routerLink="/settings"><mat-icon>settings</mat-icon>Settings</button>
            <button mat-menu-item (click)="auth.logout()"><mat-icon>logout</mat-icon>Sign out</button>
          </mat-menu>
        </header>

        <main id="main" class="content" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [`
    .skip { position: absolute; left: -999px; top: 8px; z-index: 2000; padding: 8px 14px; background: var(--accent); color: #031014; border-radius: 8px; font-weight: 700; }
    .skip:focus { left: 8px; }
    .shell { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr); min-height: 100vh;
      background: radial-gradient(900px 500px at 85% -10%, rgba(34,211,238,.07), transparent 60%), radial-gradient(700px 400px at -10% 110%, rgba(59,130,246,.06), transparent 60%), var(--bg); }
    .shell.mobile { grid-template-columns: minmax(0, 1fr); }
    .sidebar { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 14px; padding: 20px 14px; background: rgba(13,18,32,.85);
      border-right: 1px solid var(--border); backdrop-filter: blur(14px); overflow-y: auto; z-index: 50; }
    .mobile .sidebar { position: fixed; left: 0; top: 0; width: min(300px, 86vw); transform: translateX(-105%); transition: transform var(--t-med) var(--ease); box-shadow: var(--shadow-3); }
    .mobile .sidebar.open { transform: none; }
    .scrim { position: fixed; inset: 0; background: rgba(3,6,12,.65); z-index: 40; animation: fade 200ms both; }
    .brand { display: flex; align-items: center; justify-content: space-between; padding: 4px 10px 8px; }
    .role-pill { display: flex; align-items: center; gap: 8px; margin: 0 8px; padding: 8px 12px; border-radius: 12px; background: rgba(167,139,250,.1); color: var(--violet); font-size: .8rem; font-weight: 600; }
    .role-pill .mat-icon { width: 18px; height: 18px; font-size: 18px; }
    nav { display: flex; flex-direction: column; gap: 18px; }
    .group { display: flex; flex-direction: column; gap: 2px; }
    .group-title { font-size: .68rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--faint); padding: 0 12px 6px; }
    .nav-link { position: relative; display: flex; align-items: center; gap: 12px; height: 42px; padding: 0 12px; border-radius: 12px; color: var(--muted);
      font-weight: 550; font-size: .92rem; text-decoration: none !important; transition: background var(--t-fast), color var(--t-fast); }
    .nav-link .mat-icon { width: 21px; height: 21px; font-size: 21px; }
    .nav-link:hover { background: rgba(255,255,255,.04); color: var(--text); }
    .nav-link.active { background: linear-gradient(90deg, rgba(34,211,238,.14), rgba(34,211,238,.03)); color: var(--text); }
    .nav-link.active .mat-icon { color: var(--accent); font-variation-settings: 'FILL' 1; }
    .nav-link.active::before { content: ''; position: absolute; left: -14px; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0; background: var(--accent); box-shadow: 0 0 12px var(--accent-glow); }
    .side-foot { margin-top: auto; display: flex; flex-direction: column; gap: 10px; }
    .shield-status { display: flex; gap: 10px; align-items: center; padding: 12px; border-radius: 14px; background: var(--success-soft); border: 1px solid rgba(52,211,153,.22); }
    .shield-status .mat-icon { color: var(--success); }
    .shield-status div { display: flex; flex-direction: column; font-size: .8rem; }
    .shield-status span { color: var(--muted); font-size: .74rem; }
    .shield-status.frozen { background: var(--danger-soft); border-color: rgba(248,113,113,.28); }
    .shield-status.frozen .mat-icon { color: var(--danger); }
    .helpline { display: flex; align-items: center; gap: 8px; padding: 0 12px; font-size: .78rem; color: var(--faint); }
    .helpline .mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .helpline b { color: var(--text-2); }
    .main-col { display: flex; flex-direction: column; min-width: 0; }
    .topbar { position: sticky; top: 0; z-index: 30; height: var(--topbar-h); display: flex; align-items: center; gap: 12px; padding: 0 32px;
      background: rgba(8,11,18,.72); backdrop-filter: blur(14px); border-bottom: 1px solid var(--border); }
    .mobile .topbar { padding: 0 14px; height: 64px; }
    .crumbs { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
    .hello { font-weight: 700; font-size: 1rem; letter-spacing: -.01em; }
    .date { font-size: .76rem; color: var(--muted); }
    .mobile .crumbs { display: none; }
    .bell { position: relative; }
    .badge { position: absolute; top: 4px; right: 4px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--danger-strong); color: #fff; font-size: .62rem; font-weight: 700; display: grid; place-items: center; }
    .profile { display: flex; align-items: center; gap: 10px; padding: 4px 8px 4px 4px; border-radius: 14px; border: 1px solid var(--border); background: transparent; color: var(--text); cursor: pointer; font: inherit; }
    .profile:hover { background: rgba(255,255,255,.04); }
    .avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; background: linear-gradient(135deg, #22D3EE, #3B82F6); color: #031014; font-weight: 800; font-size: .82rem; }
    .who { display: flex; flex-direction: column; text-align: left; line-height: 1.2; }
    .who b { font-size: .86rem; } .who small { font-size: .72rem; color: var(--muted); }
    .content { padding: 32px; outline: none; }
    .mobile .content { padding: 18px 14px 40px; }
    .menu-user { display: flex; flex-direction: column; padding: 12px 16px; border-bottom: 1px solid var(--border); margin-bottom: 4px; }
    .menu-user span { font-size: .8rem; color: var(--muted); }
    .notif { width: min(340px, 88vw); padding: 6px 4px; }
    .notif-head { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; }
    .notif-item { display: flex; gap: 10px; padding: 10px 14px; border-top: 1px solid var(--border); }
    .notif-item p { font-size: .84rem; color: var(--text-2); }
    .notif-item span { font-size: .72rem; color: var(--faint); }
    .notif-item .success { color: var(--success); } .notif-item .error { color: var(--danger); } .notif-item .info { color: var(--accent); }
    .notif-empty { padding: 8px 14px 14px; }
  `],
})
export class AppShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly notify = inject(NotificationService);
  private readonly security = inject(SecurityService);
  private readonly router = inject(Router);
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly today = new Date();
  protected readonly drawerOpen = signal(false);
  protected readonly frozen = signal(false);
  protected readonly isMobile = toSignal(this.breakpoints.observe('(max-width: 1024px)').pipe(map(r => r.matches)), { initialValue: false });
  protected readonly nav = computed(() => (this.auth.isAdmin() ? ADMIN_NAV : CUSTOMER_NAV));
  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase());

  private readonly url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  protected readonly pageTitle = computed(() => {
    const url = this.url();
    const all = this.nav().flatMap(g => g.items).sort((a, b) => b.link.length - a.link.length);
    const match = all.find(i => url === i.link || url.startsWith(i.link + '/') || url.startsWith(i.link + '?'));
    if (url.startsWith('/security/frozen')) return 'Accounts frozen';
    return match?.label ?? (this.auth.isAdmin() ? 'Fraud operations' : `Hello, ${this.auth.firstName()}`);
  });

  constructor() {
    // Re-check freeze state on every navigation so the sidebar and top bar always tell the truth.
    effect(() => {
      this.url();
      if (!this.auth.isAuthenticated() || this.auth.isAdmin()) return;
      this.security.status().subscribe({ next: s => this.frozen.set(s.panicFrozen), error: () => undefined });
    });
  }
}
