import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Account, AccountSummary, HeldTransfer, ScamShieldSummary } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { AccountService, ScamShieldService, TransferService } from '../../core/services/banking.services';
import { NotificationService, PreferencesService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { ChartSeries, GroupedBarChartComponent } from '../../shared/charts/charts';
import { AccountCardComponent, TransactionListComponent } from '../../shared/components/banking.components';
import { PanicFreezeButtonComponent } from '../../shared/components/panic-freeze.components';
import { EmptyStateComponent, MetricCardComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { InrPipe, MaskAccountPipe } from '../../shared/pipes/pipes';
import { OpenAccountDialogComponent } from '../accounts/open-account-dialog.component';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MatIconModule, MatTooltipModule, DatePipe, InrPipe, MaskAccountPipe, AccountCardComponent, TransactionListComponent,
    MetricCardComponent, SkeletonComponent, EmptyStateComponent, GroupedBarChartComponent, PanicFreezeButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head rise">
        <div>
          <span class="eyebrow">{{ today | date: 'EEEE, d MMMM y' }}</span>
          <h1>{{ greeting() }}, {{ auth.firstName() }}</h1>
          <p>Here's where your money stands today.</p>
        </div>
        <div class="row wrap">
          <a class="btn" routerLink="/payees"><mat-icon>person_add</mat-icon>Add payee</a>
          <a class="btn btn-primary" routerLink="/transfers"><mat-icon>send</mat-icon>Send money</a>
        </div>
      </header>

      @for (hold of holds(); track hold.id) {
        <a class="hold-banner rise" [routerLink]="['/transfers', hold.referenceId]">
          <mat-icon class="filled">pause_circle</mat-icon>
          <div><strong>{{ hold.amount | inr }} to {{ hold.receiverName }} is paused by Scam Shield</strong>
            <span>Releases at {{ hold.holdUntil | date: 'h:mm a' }} unless you cancel. Tap to review.</span></div>
          <mat-icon>chevron_right</mat-icon>
        </a>
      }

      @if (loading()) {
        <div class="grid hero-grid"><div class="skeleton" style="height:230px;border-radius:24px"></div><div class="skeleton" style="height:230px;border-radius:24px"></div></div>
        <app-skeleton [count]="3" [height]="64" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span><button class="link-btn" (click)="load()">Retry</button></div>
      } @else {
        <section class="grid hero-grid">
          <div class="balance-hero rise">
            <div class="row">
              <span class="eyebrow">Total available balance</span>
              <span class="spacer"></span>
              <button type="button" class="icon-btn" (click)="prefs.toggleBalances()" [attr.aria-label]="prefs.hideBalances() ? 'Show balances' : 'Hide balances'"
                      [matTooltip]="prefs.hideBalances() ? 'Show balances' : 'Hide balances'">
                <mat-icon>{{ prefs.hideBalances() ? 'visibility' : 'visibility_off' }}</mat-icon>
              </button>
            </div>
            <div class="big num" [class.hidden]="prefs.hideBalances()" aria-live="polite">
              {{ prefs.hideBalances() ? '₹ ••••••••' : (summary()!.totalBalance | inr) }}
            </div>
            @if (summary()!.totalReserved > 0) {
              <span class="chip accent"><mat-icon>pause_circle</mat-icon>{{ prefs.hideBalances() ? '••••' : (summary()!.totalReserved | inr) }} reserved by Scam Shield holds</span>
            }
            <div class="hero-meta">
              @if (primary(); as p) {
                <div><span class="k">Primary account</span><span class="v mono">{{ p.accountNumber | maskAccount }}</span></div>
                <div><span class="k">Type</span><span class="v">{{ p.accountType === 'SAVINGS' ? 'Savings' : 'Current' }}</span></div>
              }
              <div><span class="k">Accounts</span><span class="v num">{{ summary()!.accountCount }}</span></div>
            </div>
            <div class="row wrap hero-actions">
              <a class="btn btn-primary" routerLink="/transfers"><mat-icon>send</mat-icon>Quick transfer</a>
              <button type="button" class="btn" (click)="openAccount()"><mat-icon>add_card</mat-icon>Add account</button>
            </div>
          </div>

          <div class="shield-panel rise">
            <div class="shield-top">
              <div class="shield-icon"><mat-icon class="filled">shield_lock</mat-icon></div>
              <div><span class="eyebrow success-text">Scam Shield · Active</span><h3>Every transfer checked before money leaves</h3></div>
            </div>
            @if (shield(); as s) {
              <div class="shield-stats">
                <div><span class="v num">{{ s.totalAssessed }}</span><span class="k">Transfers checked</span></div>
                <div><span class="v num">{{ s.scamsPrevented }}</span><span class="k">Risky payments stopped</span></div>
                <div><span class="v num">{{ s.amountProtected | inr: 'compact' }}</span><span class="k">Kept safe</span></div>
              </div>
            }
            <a class="link-btn" routerLink="/scam-shield">See how it protects you <mat-icon style="vertical-align:middle;font-size:18px;width:18px;height:18px">arrow_forward</mat-icon></a>
          </div>
        </section>

        <section class="grid grid-3 stagger" aria-label="Last 30 days">
          <app-metric-card label="Money in · 30 days" [value]="hide(summary()!.moneyIn30d)" icon="south_west" tone="success" hint="Credits to your accounts" />
          <app-metric-card label="Money out · 30 days" [value]="hide(summary()!.moneyOut30d)" icon="north_east" tone="danger" hint="Transfers you sent" />
          <app-metric-card label="Transactions · 30 days" [value]="summary()!.transactionCount30d" icon="receipt_long" tone="accent" hint="Completed transactions" />
        </section>

        <section aria-labelledby="accts-h">
          <div class="section-head"><h2 id="accts-h">Your accounts</h2><a routerLink="/accounts" class="small">Manage accounts</a></div>
          @if (accounts().length === 0) {
            <div class="card"><app-empty-state icon="account_balance_wallet" title="No accounts yet" message="Open a savings or current account to start banking.">
              <button class="btn btn-primary" (click)="openAccount()"><mat-icon>add_card</mat-icon>Open account</button></app-empty-state></div>
          } @else {
            <div class="grid acct-grid stagger">
              @for (a of accounts(); track a.id) { <app-account-card [account]="a" /> }
            </div>
          }
        </section>

        <section class="grid main-grid">
          <div class="card">
            <div class="card-head"><h2><mat-icon>bar_chart</mat-icon>Cash flow</h2><span class="muted small">Last 6 months</span></div>
            <app-grouped-bar-chart [labels]="flowLabels()" [series]="flowSeries()" format="inr" ariaLabel="Money in versus money out by month" />
          </div>
          <div class="card">
            <div class="card-head"><h2><mat-icon>bolt</mat-icon>Quick actions</h2></div>
            <div class="quick">
              <a routerLink="/transfers" class="qa"><mat-icon>send_money</mat-icon><span>Send money</span></a>
              <a routerLink="/payees" class="qa"><mat-icon>person_add</mat-icon><span>Add payee</span></a>
              <a routerLink="/transactions" class="qa"><mat-icon>receipt_long</mat-icon><span>Transactions</span></a>
              <a routerLink="/transactions" [queryParams]="{ statement: 1 }" class="qa"><mat-icon>picture_as_pdf</mat-icon><span>Statement</span></a>
              <a routerLink="/report-scam" class="qa"><mat-icon>report</mat-icon><span>Report scam</span></a>
              <a routerLink="/security" class="qa"><mat-icon>verified_user</mat-icon><span>Security</span></a>
            </div>
            <div style="margin-top:18px"><app-panic-freeze-button variant="card" /></div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2><mat-icon>history</mat-icon>Recent activity</h2><a routerLink="/transactions" class="small">View all</a></div>
          @if (summary()!.recentTransactions.length === 0) {
            <app-empty-state icon="receipt_long" title="No transactions yet" message="Your payments and deposits will appear here." />
          } @else {
            <app-transaction-list [transactions]="summary()!.recentTransactions" />
          }
        </section>
      }
    </div>
  `,
  styles: [`
    .hero-grid { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
    .main-grid { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); }
    .acct-grid { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
    @media (max-width: 1100px) { .hero-grid, .main-grid { grid-template-columns: 1fr; } }
    .section-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; }
    .balance-hero { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 14px; padding: 28px; border-radius: 26px; isolation: isolate;
      background: radial-gradient(90% 120% at 100% 0%, rgba(34,211,238,.25), transparent 55%), radial-gradient(80% 100% at 0% 100%, rgba(59,130,246,.2), transparent 60%), linear-gradient(160deg, #13203a, #0c1426);
      border: 1px solid rgba(34,211,238,.2); box-shadow: var(--shadow-2); }
    .balance-hero::after { content: ''; position: absolute; right: -60px; bottom: -80px; width: 260px; height: 260px; border-radius: 50%; border: 1px solid rgba(255,255,255,.06); z-index: -1; box-shadow: 0 0 0 40px rgba(255,255,255,.015), 0 0 0 80px rgba(255,255,255,.01); }
    .big { font-size: clamp(2.1rem, 1.4rem + 2.4vw, 3.2rem); font-weight: 800; letter-spacing: -.045em; line-height: 1.05; transition: filter var(--t-med), opacity var(--t-med); }
    .big.hidden { letter-spacing: .02em; opacity: .85; }
    .hero-meta { display: flex; gap: 28px; flex-wrap: wrap; }
    .hero-meta div { display: flex; flex-direction: column; }
    .k { font-size: .74rem; color: var(--muted); } .v { font-weight: 600; }
    .hero-actions { margin-top: 6px; }
    .shield-panel { display: flex; flex-direction: column; gap: 18px; padding: 24px; border-radius: 26px; background: var(--card); border: 1px solid var(--border);
      background-image: radial-gradient(100% 80% at 100% 0%, rgba(52,211,153,.1), transparent 60%); }
    .shield-top { display: flex; gap: 14px; align-items: center; }
    .shield-icon { position: relative; display: grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; background: var(--success-soft); color: var(--success); flex-shrink: 0; }
    .shield-icon::after { content: ''; position: absolute; inset: -5px; border-radius: 20px; border: 1px solid rgba(52,211,153,.35); animation: pulse 2.4s ease-in-out infinite; }
    .shield-icon .mat-icon { font-size: 28px; width: 28px; height: 28px; }
    .shield-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .shield-stats div { display: flex; flex-direction: column; padding: 12px; border-radius: 14px; background: rgba(8,11,18,.5); border: 1px solid var(--border); }
    .shield-stats .v { font-size: 1.3rem; font-weight: 750; letter-spacing: -.02em; }
    .shield-stats .k { font-size: .72rem; }
    .hold-banner { display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-radius: 16px; background: var(--accent-soft); border: 1px solid rgba(34,211,238,.3); color: var(--text); text-decoration: none !important; }
    .hold-banner > .mat-icon:first-child { color: var(--accent); }
    .hold-banner div { flex: 1; display: flex; flex-direction: column; font-size: .9rem; }
    .hold-banner span { color: var(--muted); font-size: .82rem; }
    .quick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .qa { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 8px; border-radius: 14px; background: var(--card-2); border: 1px solid var(--border);
      color: var(--text-2); font-size: .8rem; font-weight: 600; text-decoration: none !important; text-align: center; transition: border-color var(--t-fast), transform var(--t-fast), color var(--t-fast); }
    .qa:hover { border-color: rgba(34,211,238,.35); color: var(--text); transform: translateY(-2px); }
    .qa .mat-icon { color: var(--accent); }
    @media (max-width: 420px) { .shield-stats { grid-template-columns: 1fr 1fr 1fr; } .shield-stats .v { font-size: 1.05rem; } }
  `],
})
export class DashboardComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly prefs = inject(PreferencesService);
  private readonly accountService = inject(AccountService);
  private readonly scamShield = inject(ScamShieldService);
  private readonly transfers = inject(TransferService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);

  protected readonly today = new Date();
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly summary = signal<AccountSummary | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  protected readonly shield = signal<ScamShieldSummary | null>(null);
  protected readonly holds = signal<HeldTransfer[]>([]);

  protected readonly primary = computed(() => this.accounts().find(a => a.status === 'ACTIVE') ?? this.accounts()[0]);
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly flowLabels = computed(() => this.summary()?.monthlyFlow.map(m => m.label) ?? []);
  protected readonly flowSeries = computed<ChartSeries[]>(() => {
    const flow = this.summary()?.monthlyFlow ?? [];
    return [
      { name: 'Money in', color: 'var(--series-1)', values: flow.map(m => Number(m.moneyIn)) },
      { name: 'Money out', color: 'var(--series-2)', values: flow.map(m => Number(m.moneyOut)) },
    ];
  });

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      summary: this.accountService.summary(),
      accounts: this.accountService.list(),
      shield: this.scamShield.summary(),
      holds: this.transfers.activeHolds(),
    }).subscribe({
      next: r => {
        this.summary.set(r.summary);
        this.accounts.set(r.accounts);
        this.shield.set(r.shield);
        this.holds.set(r.holds);
        this.loading.set(false);
      },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected hide(value: number): string {
    if (this.prefs.hideBalances()) return '₹ ••••';
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
  }

  protected openAccount(): void {
    this.dialog.open(OpenAccountDialogComponent, { width: '520px', maxWidth: '94vw' }).afterClosed().subscribe(created => {
      if (created) {
        this.notify.success('Your new account is ready.');
        this.load();
      }
    });
  }
}
