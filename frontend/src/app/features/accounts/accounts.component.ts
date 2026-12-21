import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Account } from '../../core/models/api.models';
import { AccountService } from '../../core/services/banking.services';
import { NotificationService, PreferencesService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { AccountCardComponent } from '../../shared/components/banking.components';
import { EmptyStateComponent, MetricCardComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { formatInr } from '../../shared/pipes/pipes';
import { OpenAccountDialogComponent } from './open-account-dialog.component';

@Component({
  selector: 'app-accounts',
  imports: [MatIconModule, RouterLink, AccountCardComponent, EmptyStateComponent, SkeletonComponent, MetricCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>My accounts</h1><p>Balances, status and details for every account you hold.</p></div>
        <button type="button" class="btn btn-primary" (click)="open()"><mat-icon>add_card</mat-icon>Open new account</button>
      </header>

      @if (welcome()) {
        <div class="alert info rise"><mat-icon>celebration</mat-icon><span><strong>Welcome to SecureBank.</strong> Open your first account to start sending money. Scam Shield is already switched on for you.</span></div>
      }

      @if (loading()) {
        <app-skeleton [count]="2" [height]="180" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      } @else if (accounts().length === 0) {
        <div class="card"><app-empty-state icon="account_balance_wallet" title="You don't have an account yet" message="Open a savings or current account in seconds.">
          <button class="btn btn-primary" (click)="open()"><mat-icon>add_card</mat-icon>Open account</button></app-empty-state></div>
      } @else {
        <div class="grid grid-3 stagger">
          <app-metric-card label="Total available" [value]="total()" icon="account_balance" tone="accent" />
          <app-metric-card label="Active accounts" [value]="activeCount() + ' of ' + accounts().length" icon="check_circle" tone="success" />
          <app-metric-card label="On hold" [value]="reserved()" icon="pause_circle" tone="violet" hint="Reserved by Scam Shield cooling-off holds" />
        </div>
        @if (frozenCount() > 0) {
          <div class="alert warning"><mat-icon>ac_unit</mat-icon><span><strong>{{ frozenCount() }} account(s) frozen.</strong> No money can be sent from a frozen account. <a routerLink="/security">Open the security center</a> to review.</span></div>
        }
        <div class="grid cards stagger">
          @for (a of accounts(); track a.id) { <app-account-card [account]="a" /> }
          <button type="button" class="new-card" (click)="open()"><mat-icon>add</mat-icon><span>Open another account</span></button>
        </div>
      }
    </div>
  `,
  styles: [`
    .cards { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
    .new-card { min-height: 196px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border-radius: 22px;
      border: 1.5px dashed var(--border-strong); background: transparent; color: var(--muted); cursor: pointer; font: inherit; font-weight: 600; transition: border-color var(--t-fast), color var(--t-fast); }
    .new-card:hover { border-color: var(--accent); color: var(--accent); }
  `],
})
export class AccountsComponent implements OnInit {
  readonly welcome = input<string>();
  private readonly service = inject(AccountService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly prefs = inject(PreferencesService);

  protected readonly accounts = signal<Account[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly activeCount = computed(() => this.accounts().filter(a => a.status === 'ACTIVE').length);
  protected readonly frozenCount = computed(() => this.accounts().filter(a => a.status === 'FROZEN').length);
  protected readonly total = computed(() => this.mask(this.accounts().reduce((s, a) => s + Number(a.balance), 0)));
  protected readonly reserved = computed(() => this.mask(this.accounts().reduce((s, a) => s + Number(a.reservedBalance), 0)));

  ngOnInit(): void { this.load(); }

  private load(): void {
    this.service.list().subscribe({
      next: a => { this.accounts.set(a); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  private mask(v: number): string { return this.prefs.hideBalances() ? '₹ ••••' : formatInr(v); }

  protected open(): void {
    this.dialog.open(OpenAccountDialogComponent, { width: '520px', maxWidth: '94vw' }).afterClosed().subscribe((a?: Account) => {
      if (a) {
        this.notify.success(`${a.accountType === 'SAVINGS' ? 'Savings' : 'Current'} account ${a.maskedAccountNumber} opened.`);
        this.load();
      }
    });
  }
}
