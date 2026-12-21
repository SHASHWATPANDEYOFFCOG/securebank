import { Clipboard } from '@angular/cdk/clipboard';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Account, Transaction } from '../../core/models/api.models';
import { AccountService, TransactionService } from '../../core/services/banking.services';
import { NotificationService, PreferencesService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { TransactionListComponent } from '../../shared/components/banking.components';
import { EmptyStateComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { InrPipe, MaskAccountPipe } from '../../shared/pipes/pipes';

@Component({
  selector: 'app-account-detail',
  imports: [RouterLink, MatIconModule, MatTooltipModule, DatePipe, InrPipe, MaskAccountPipe, TransactionListComponent, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <a routerLink="/accounts" class="back"><mat-icon>arrow_back</mat-icon>All accounts</a>
      @if (loading()) {
        <app-skeleton [count]="1" [height]="200" /><app-skeleton [count]="4" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      } @else if (account(); as a) {
        <section class="detail-hero rise" [class.frozen]="a.status !== 'ACTIVE'">
          <div class="row wrap">
            <div class="stack" style="gap:4px">
              <span class="eyebrow">{{ a.accountType === 'SAVINGS' ? 'Savings account' : 'Current account' }}</span>
              <div class="row">
                <span class="mono acct-no">{{ a.accountNumber | maskAccount: reveal() }}</span>
                <button type="button" class="icon-btn" (click)="reveal.set(!reveal())" [attr.aria-label]="reveal() ? 'Hide account number' : 'Show full account number'"
                        [matTooltip]="reveal() ? 'Hide number' : 'Show full number'"><mat-icon>{{ reveal() ? 'visibility_off' : 'visibility' }}</mat-icon></button>
                <button type="button" class="icon-btn" (click)="copy(a.accountNumber)" aria-label="Copy account number" matTooltip="Copy number"><mat-icon>content_copy</mat-icon></button>
              </div>
            </div>
            <span class="spacer"></span>
            @if (a.status === 'ACTIVE') { <span class="chip success"><span class="dot"></span>Active</span> }
            @else { <span class="chip danger"><mat-icon>ac_unit</mat-icon>{{ a.status === 'FROZEN' ? 'Frozen' : 'Closed' }}</span> }
          </div>
          <div class="balances">
            <div><span class="k">Available balance</span><span class="v num">{{ prefs.hideBalances() ? '₹ ••••••' : (a.balance | inr) }}</span></div>
            <div><span class="k">Reserved by holds</span><span class="v small-v num">{{ prefs.hideBalances() ? '••••' : (a.reservedBalance | inr) }}</span></div>
            <div><span class="k">Opened</span><span class="v small-v">{{ a.createdAt | date: 'd MMM y' }}</span></div>
            <div><span class="k">Currency</span><span class="v small-v">{{ a.currency }}</span></div>
          </div>
          @if (a.status === 'FROZEN') {
            <div class="alert danger"><mat-icon>ac_unit</mat-icon><span>
              @if (a.freezeReason === 'PANIC') { <strong>Frozen by your Panic Freeze.</strong> You can lift it from the <a routerLink="/security">security center</a>. }
              @else { <strong>Frozen by SecureBank.</strong> Money can't be sent from this account. Contact support to restore it. }
            </span></div>
          }
          @if (a.status === 'CLOSED') { <div class="alert"><mat-icon>block</mat-icon><span>This account is closed and can no longer send or receive money.</span></div> }
          <div class="row wrap">
            <a class="btn btn-primary" routerLink="/transfers" [queryParams]="{ from: a.accountNumber }" [class.disabled]="a.status !== 'ACTIVE'"
               [attr.aria-disabled]="a.status !== 'ACTIVE'"><mat-icon>send</mat-icon>Send from this account</a>
            <a class="btn" routerLink="/transactions" [queryParams]="{ account: a.id }"><mat-icon>receipt_long</mat-icon>Full history</a>
            <a class="btn" routerLink="/transactions" [queryParams]="{ account: a.id, statement: 1 }"><mat-icon>picture_as_pdf</mat-icon>Statement</a>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2><mat-icon>history</mat-icon>Latest transactions</h2></div>
          @if (transactions().length === 0) {
            <app-empty-state icon="receipt_long" title="No transactions yet" />
          } @else {
            <app-transaction-list [transactions]="transactions()" />
          }
        </section>
      }
    </div>
  `,
  styles: [`
    .back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: .88rem; width: fit-content; }
    .back .mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .detail-hero { display: flex; flex-direction: column; gap: 22px; padding: 28px; border-radius: 26px; border: 1px solid rgba(34,211,238,.2);
      background: radial-gradient(90% 120% at 100% 0%, rgba(34,211,238,.18), transparent 55%), linear-gradient(160deg, #13203a, #0c1426); }
    .detail-hero.frozen { border-color: rgba(248,113,113,.3); background: linear-gradient(160deg, #1d2333, #121827); }
    .acct-no { font-size: 1.15rem; color: var(--text); }
    .balances { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 18px; }
    .balances div { display: flex; flex-direction: column; gap: 2px; }
    .k { font-size: .76rem; color: var(--muted); }
    .v { font-size: 2.2rem; font-weight: 800; letter-spacing: -.04em; }
    .small-v { font-size: 1.05rem; font-weight: 650; letter-spacing: -.01em; }
    a.disabled { pointer-events: none; opacity: .45; }
    @media (max-width: 760px) { .balances { grid-template-columns: 1fr 1fr; } .balances div:first-child { grid-column: 1 / -1; } }
  `],
})
export class AccountDetailComponent implements OnInit {
  readonly id = input.required<string>();
  private readonly accounts = inject(AccountService);
  private readonly transactionService = inject(TransactionService);
  private readonly clipboard = inject(Clipboard);
  private readonly notify = inject(NotificationService);
  protected readonly prefs = inject(PreferencesService);

  protected readonly account = signal<Account | null>(null);
  protected readonly transactions = signal<Transaction[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reveal = signal(false);

  ngOnInit(): void {
    const id = Number(this.id());
    forkJoin({
      account: this.accounts.get(id),
      history: this.transactionService.history(id, { page: 0, size: 10, sort: 'timestamp,desc' }),
    }).subscribe({
      next: r => { this.account.set(r.account); this.transactions.set(r.history.content); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err, 'This account could not be loaded.')); this.loading.set(false); },
    });
  }

  protected copy(value: string): void {
    this.clipboard.copy(value);
    this.notify.info('Account number copied.');
  }
}
