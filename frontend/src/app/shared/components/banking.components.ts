import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Account, Transaction } from '../../core/models/api.models';
import { PreferencesService } from '../../core/services/ui.services';
import { EnumLabelPipe, InrPipe, MaskAccountPipe } from '../pipes/pipes';
import { RiskBadgeComponent, TxStatusComponent } from './ui.components';

/** A bank card style tile for one account. Balances respect the hide-balances preference. */
@Component({
  selector: 'app-account-card',
  imports: [MatIconModule, InrPipe, MaskAccountPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="acct" [routerLink]="['/accounts', account().id]" [class.frozen]="account().status !== 'ACTIVE'"
       [class.current]="account().accountType === 'CURRENT'" [attr.aria-label]="ariaLabel()">
      <div class="top">
        <span class="type">
          <mat-icon>{{ account().accountType === 'SAVINGS' ? 'savings' : 'business_center' }}</mat-icon>
          {{ account().accountType === 'SAVINGS' ? 'Savings' : 'Current' }}
        </span>
        @if (account().status === 'ACTIVE') {
          <span class="chip success"><span class="dot"></span>Active</span>
        } @else {
          <span class="chip danger"><mat-icon>ac_unit</mat-icon>{{ account().status === 'FROZEN' ? 'Frozen' : 'Closed' }}</span>
        }
      </div>
      <div class="bal">
        <span class="eyebrow">Available</span>
        <span class="amount num">{{ prefs.hideBalances() ? '₹ ••••••' : (account().balance | inr) }}</span>
        @if (account().reservedBalance > 0) {
          <span class="reserved"><mat-icon>pause_circle</mat-icon>{{ prefs.hideBalances() ? '••••' : (account().reservedBalance | inr) }} on hold</span>
        }
      </div>
      <div class="bottom">
        <span class="mono">{{ account().accountNumber | maskAccount }}</span>
        <svg class="chipicon" viewBox="0 0 40 28" aria-hidden="true"><rect x="1" y="1" width="38" height="26" rx="6" fill="none" stroke="currentColor" stroke-opacity=".35"/><path d="M1 10h12M1 18h12M27 10h12M27 18h12M13 1v26M27 1v26" stroke="currentColor" stroke-opacity=".25"/></svg>
      </div>
    </a>
  `,
  styles: [`
    .acct { position: relative; display: flex; flex-direction: column; gap: 18px; padding: 22px; border-radius: 22px; min-height: 196px;
      color: var(--text); text-decoration: none !important; overflow: hidden; isolation: isolate;
      background: radial-gradient(120% 140% at 100% 0%, rgba(34,211,238,.22), transparent 55%), linear-gradient(160deg, #15233b, #0f1828 70%);
      border: 1px solid rgba(34,211,238,.18); transition: transform var(--t-med) var(--ease), box-shadow var(--t-med), border-color var(--t-med); }
    .acct.current { background: radial-gradient(120% 140% at 100% 0%, rgba(167,139,250,.22), transparent 55%), linear-gradient(160deg, #1a1b38, #11142a 70%); border-color: rgba(167,139,250,.2); }
    .acct.frozen { background: linear-gradient(160deg, #1d2333, #141a27); border-color: rgba(248,113,113,.28); }
    .acct.frozen .amount { color: var(--muted); }
    .acct::after { content: ''; position: absolute; inset: auto -30% -60% auto; width: 240px; height: 240px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,255,255,.06), transparent 65%); z-index: -1; }
    .acct:hover { transform: translateY(-3px); box-shadow: var(--shadow-2); border-color: rgba(34,211,238,.35); }
    .top { display: flex; justify-content: space-between; align-items: center; }
    .type { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: .9rem; color: var(--text-2); }
    .type .mat-icon { width: 20px; height: 20px; font-size: 20px; color: var(--accent); }
    .acct.current .type .mat-icon { color: var(--violet); }
    .bal { display: flex; flex-direction: column; gap: 4px; }
    .amount { font-size: 1.75rem; font-weight: 750; letter-spacing: -.035em; }
    .reserved { display: inline-flex; align-items: center; gap: 4px; font-size: .78rem; color: var(--accent); }
    .reserved .mat-icon { width: 15px; height: 15px; font-size: 15px; }
    .bottom { margin-top: auto; display: flex; justify-content: space-between; align-items: center; color: var(--muted); }
    .chipicon { width: 36px; color: var(--text-2); }
  `],
})
export class AccountCardComponent {
  readonly account = input.required<Account>();
  protected readonly prefs = inject(PreferencesService);
  protected readonly ariaLabel = computed(() =>
    `${this.account().accountType.toLowerCase()} account ending ${this.account().accountNumber.slice(-4)}, ${this.account().status.toLowerCase()}`);
}

/** Transaction rows with direction icon, counterparty, amount, status and Scam Shield risk. */
@Component({
  selector: 'app-transaction-list',
  imports: [MatIconModule, MatTooltipModule, DatePipe, InrPipe, EnumLabelPipe, TxStatusComponent, RiskBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="txs">
      @for (tx of transactions(); track tx.id) {
        <li class="tx" [class.muted-row]="tx.status === 'FAILED' || tx.status === 'CANCELLED'">
          <span class="dir" [class.in]="tx.direction === 'CREDIT'" [class.internal]="tx.direction === 'INTERNAL'">
            <mat-icon>{{ tx.direction === 'CREDIT' ? 'south_west' : tx.direction === 'INTERNAL' ? 'sync_alt' : 'north_east' }}</mat-icon>
          </span>
          <div class="who">
            <span class="name ellipsis">{{ tx.counterpartyName || 'SecureBank' }}</span>
            <span class="meta ellipsis">
              {{ tx.description || (tx.type | enumLabel) }}
              <span class="sep">·</span>
              <span class="mono" [matTooltip]="tx.referenceId">{{ tx.referenceId.slice(0, 8).toUpperCase() }}</span>
            </span>
          </div>
          <div class="right">
            <span class="amt num" [class.in]="tx.direction === 'CREDIT'">
              {{ tx.direction === 'CREDIT' ? '+' : tx.direction === 'INTERNAL' ? '' : '−' }}{{ tx.amount | inr }}
            </span>
            <span class="when">{{ tx.timestamp | date: 'd MMM, h:mm a' }}</span>
          </div>
          @if (!compact()) {
            <div class="tags">
              @if (tx.status !== 'SUCCESS') { <app-tx-status [status]="tx.status" /> }
              @if (tx.riskLevel && tx.riskLevel !== 'LOW') { <app-risk-badge [level]="tx.riskLevel" [score]="tx.riskScore" /> }
            </div>
          }
        </li>
      }
    </ul>
  `,
  styles: [`
    .txs { list-style: none; margin: 0; padding: 0; }
    .tx { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; grid-template-areas: "dir who right" ". tags tags";
      align-items: center; column-gap: 14px; padding: 13px 4px; border-bottom: 1px solid var(--border); transition: background var(--t-fast); border-radius: 10px; }
    .tx:last-child { border-bottom: 0; }
    .tx:hover { background: rgba(255,255,255,.02); }
    .muted-row .name, .muted-row .amt { opacity: .6; }
    .dir { grid-area: dir; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: rgba(248,113,113,.1); color: #fca5a5; }
    .dir.in { background: var(--success-soft); color: var(--success); }
    .dir.internal { background: var(--accent-soft); color: var(--accent); }
    .dir .mat-icon { width: 20px; height: 20px; font-size: 20px; }
    .who { grid-area: who; display: flex; flex-direction: column; min-width: 0; }
    .name { font-weight: 600; font-size: .94rem; }
    .meta { color: var(--muted); font-size: .8rem; }
    .sep { margin: 0 4px; opacity: .5; }
    .right { grid-area: right; display: flex; flex-direction: column; align-items: flex-end; }
    .amt { font-weight: 700; font-size: .96rem; }
    .amt.in { color: var(--success); }
    .when { color: var(--faint); font-size: .76rem; white-space: nowrap; }
    .tags { grid-area: tags; display: flex; gap: 6px; flex-wrap: wrap; }
    .tags:empty { display: none; }
  `],
})
export class TransactionListComponent {
  readonly transactions = input.required<Transaction[]>();
  readonly compact = input(false);
}
