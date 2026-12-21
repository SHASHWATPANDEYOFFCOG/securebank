import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Directive, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, filter, forkJoin, switchMap } from 'rxjs';
import {
  AccountStatus, AdminAccount, AdminOverview, AdminTransaction, AdminUser, AuditLog, FraudStats, Page, TransactionStatus, TransactionType,
} from '../../core/models/api.models';
import { AdminService, FraudMonitoringService } from '../../core/services/admin.service';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage, isoDate } from '../../core/utils/api-utils';
import { confirmAction } from '../../shared/components/confirm-dialog.component';
import { EmptyStateComponent, MetricCardComponent, RiskBadgeComponent, SkeletonComponent, TxStatusComponent } from '../../shared/components/ui.components';
import { EnumLabelPipe, InrPipe, RelativeTimePipe, formatInr } from '../../shared/pipes/pipes';

/** Shared paging + debounced search for the admin list pages. */
@Directive()
abstract class AdminListPage<T> implements OnInit {
  protected readonly notify = inject(NotificationService);
  protected readonly page = signal<Page<T> | null>(null);
  protected readonly search = signal('');
  protected readonly search$ = new Subject<string>();
  protected pageIndex = 0;
  protected pageSize = 10;

  constructor() { this.search$.pipe(debounceTime(350)).subscribe(() => this.reset()); }
  ngOnInit(): void { this.load(); }
  protected reset(): void { this.pageIndex = 0; this.load(); }
  protected onPage(e: PageEvent): void { this.pageIndex = e.pageIndex; this.pageSize = e.pageSize; this.load(); }
  protected abstract load(): void;
  protected fail(err: unknown): void { this.notify.error(apiErrorMessage(err)); }
}

// ---------------------------------------------------------------- overview

@Component({
  selector: 'app-admin-overview',
  imports: [RouterLink, MatIconModule, MetricCardComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><span class="eyebrow">Administration</span><h1>Bank overview</h1><p>Customers, accounts and today's activity at a glance.</p></div>
        <a class="btn btn-primary" routerLink="/admin/fraud"><mat-icon>monitoring</mat-icon>Open fraud monitoring</a></header>
      @if (error()) { <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }
      @if (data(); as d) {
        <section class="grid grid-4 stagger">
          <app-metric-card label="Customers" [value]="d.o.totalCustomers" icon="group" tone="accent" [hint]="d.o.totalUsers + ' users incl. staff'" />
          <app-metric-card label="Accounts" [value]="d.o.totalAccounts" icon="account_balance" tone="violet" [hint]="d.o.activeAccounts + ' active · ' + d.o.frozenAccounts + ' frozen'" />
          <app-metric-card label="Total deposits" [value]="money(d.o.totalDeposits)" icon="savings" tone="success" hint="Available + reserved balances" />
          <app-metric-card label="Transactions today" [value]="d.o.transactionsToday" icon="receipt_long" tone="neutral" />
        </section>
        <section class="grid grid-3 stagger">
          <a class="card link-card" routerLink="/admin/held-transfers"><mat-icon>pause_circle</mat-icon><div><b class="num">{{ d.o.heldNow }}</b><span>Transfers in cooling-off</span></div><mat-icon>chevron_right</mat-icon></a>
          <a class="card link-card" routerLink="/admin/fraud"><mat-icon>flag</mat-icon><div><b class="num">{{ d.o.openFlags }}</b><span>Flags awaiting review</span></div><mat-icon>chevron_right</mat-icon></a>
          <a class="card link-card" routerLink="/admin/fraud"><mat-icon>gpp_good</mat-icon><div><b class="num">{{ money(d.s.amountProtected) }}</b><span>Protected by Scam Shield</span></div><mat-icon>chevron_right</mat-icon></a>
        </section>
        <section class="grid grid-4">
          @for (l of links; track l.link) {
            <a class="card quick" [routerLink]="l.link"><mat-icon>{{ l.icon }}</mat-icon><b>{{ l.label }}</b><span class="muted small">{{ l.desc }}</span></a>
          }
        </section>
      } @else if (!error()) { <app-skeleton [count]="2" [height]="120" /> }
    </div>
  `,
  styles: [`
    .link-card { display: flex; align-items: center; gap: 16px; color: var(--text); text-decoration: none !important; transition: border-color var(--t-fast); }
    .link-card:hover { border-color: var(--border-strong); }
    .link-card > .mat-icon:first-child { color: var(--accent); }
    .link-card div { flex: 1; display: flex; flex-direction: column; } .link-card b { font-size: 1.5rem; } .link-card span { color: var(--muted); font-size: .84rem; }
    .quick { display: flex; flex-direction: column; gap: 6px; color: var(--text); text-decoration: none !important; transition: transform var(--t-fast), border-color var(--t-fast); }
    .quick:hover { transform: translateY(-2px); border-color: var(--border-strong); } .quick .mat-icon { color: var(--accent); }
  `],
})
export class AdminOverviewComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly fraud = inject(FraudMonitoringService);
  protected readonly data = signal<{ o: AdminOverview; s: FraudStats } | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly links = [
    { link: '/admin/users', icon: 'group', label: 'Users', desc: 'Search customers and staff' },
    { link: '/admin/accounts', icon: 'account_balance', label: 'Accounts', desc: 'Freeze or unfreeze accounts' },
    { link: '/admin/transactions', icon: 'receipt_long', label: 'Transactions', desc: 'Every transfer with its risk score' },
    { link: '/admin/audit-logs', icon: 'history', label: 'Audit logs', desc: 'Compliance trail of every action' },
  ];
  protected money(v: number): string { return formatInr(v, 'whole'); }
  ngOnInit(): void {
    forkJoin({ o: this.admin.overview(), s: this.fraud.stats() }).subscribe({ next: d => this.data.set(d), error: e => this.error.set(apiErrorMessage(e)) });
  }
}

// ---------------------------------------------------------------- users

@Component({
  selector: 'app-admin-users',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatIconModule, MatPaginatorModule, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Users</h1><p>Customers and staff with access to SecureBank.</p></div></header>
      <div class="card flush">
        <div class="toolbar"><mat-form-field subscriptSizing="dynamic" class="search">
          <mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon><mat-label>Search name or email</mat-label>
          <input matInput [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" /></mat-form-field></div>
        @if (!page()) { <div style="padding:20px"><app-skeleton [count]="5" /></div> }
        @else if (page()!.totalElements === 0) { <app-empty-state icon="person_search" title="No users found" /> }
        @else {
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th class="r">Accounts</th><th>Status</th><th>Joined</th></tr></thead>
            <tbody>@for (u of page()!.content; track u.id) {
              <tr><td><b>{{ u.fullName }}</b></td><td>{{ u.email }}</td>
                <td><span class="chip" [class.violet]="u.role === 'ADMIN'" [class.accent]="u.role === 'CUSTOMER'">{{ u.role === 'ADMIN' ? 'Admin' : 'Customer' }}</span></td>
                <td class="r num">{{ u.accountCount }}</td>
                <td>@if (u.panicFrozenAt) { <span class="chip danger"><mat-icon>ac_unit</mat-icon>Panic Freeze</span> } @else if (u.active) { <span class="chip success">Active</span> } @else { <span class="chip">Disabled</span> }</td>
                <td class="small">{{ u.createdAt | date: 'd MMM y' }}</td></tr>
            }</tbody></table></div>
          <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25, 50]" (page)="onPage($event)" />
        }
      </div>
    </div>
  `,
  styles: [`.toolbar { padding: 16px 20px; border-bottom: 1px solid var(--border); } .search { width: min(420px, 100%); }`],
})
export class AdminUsersComponent extends AdminListPage<AdminUser> {
  private readonly admin = inject(AdminService);
  protected load(): void {
    this.admin.users({ page: this.pageIndex, size: this.pageSize, search: this.search().trim() }).subscribe({ next: p => this.page.set(p), error: e => this.fail(e) });
  }
}

// ---------------------------------------------------------------- accounts

@Component({
  selector: 'app-admin-accounts',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, MatPaginatorModule, InrPipe, EnumLabelPipe, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Accounts</h1><p>Every account in the bank. Freezing blocks all outgoing money immediately.</p></div></header>
      <div class="card flush">
        <div class="toolbar">
          <mat-form-field subscriptSizing="dynamic" class="search"><mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
            <mat-label>Account number, owner or email</mat-label><input matInput [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" /></mat-form-field>
          <mat-form-field subscriptSizing="dynamic" style="width:180px"><mat-label>Status</mat-label>
            <mat-select [ngModel]="status()" (ngModelChange)="status.set($event); reset()">
              <mat-option value="">All</mat-option><mat-option value="ACTIVE">Active</mat-option><mat-option value="FROZEN">Frozen</mat-option><mat-option value="CLOSED">Closed</mat-option>
            </mat-select></mat-form-field>
        </div>
        @if (!page()) { <div style="padding:20px"><app-skeleton [count]="5" /></div> }
        @else if (page()!.totalElements === 0) { <app-empty-state icon="search_off" title="No accounts found" /> }
        @else {
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>Account</th><th>Owner</th><th>Type</th><th class="r">Balance</th><th class="r">On hold</th><th>Status</th><th>Opened</th><th></th></tr></thead>
            <tbody>@for (a of page()!.content; track a.id) {
              <tr><td class="mono">{{ a.accountNumber }}</td><td><b>{{ a.ownerName }}</b><br><span class="faint tiny">{{ a.ownerEmail }}</span></td>
                <td>{{ a.accountType | enumLabel }}</td><td class="r num">{{ a.balance | inr }}</td><td class="r num muted">{{ a.reservedBalance | inr }}</td>
                <td><span class="chip" [class.success]="a.status === 'ACTIVE'" [class.danger]="a.status === 'FROZEN'">{{ a.status | enumLabel }}</span>
                  @if (a.freezeReason) { <br><span class="faint tiny">{{ reason(a.freezeReason) }}</span> }</td>
                <td class="small">{{ a.createdAt | date: 'd MMM y' }}</td>
                <td class="r">
                  @if (a.status === 'ACTIVE') { <button type="button" class="btn btn-sm btn-outline-danger" (click)="toggle(a)"><mat-icon>ac_unit</mat-icon>Freeze</button> }
                  @else if (a.status === 'FROZEN') { <button type="button" class="btn btn-sm" (click)="toggle(a)"><mat-icon>lock_open</mat-icon>Unfreeze</button> }
                </td></tr>
            }</tbody></table></div>
          <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25, 50]" (page)="onPage($event)" />
        }
      </div>
    </div>
  `,
  styles: [`.toolbar { display: flex; gap: 12px; flex-wrap: wrap; padding: 16px 20px; border-bottom: 1px solid var(--border); } .search { width: min(420px, 100%); }`],
})
export class AdminAccountsComponent extends AdminListPage<AdminAccount> {
  private readonly admin = inject(AdminService);
  private readonly dialog = inject(MatDialog);
  protected readonly status = signal<AccountStatus | ''>('');

  protected load(): void {
    this.admin.accounts({ page: this.pageIndex, size: this.pageSize, search: this.search().trim(), status: this.status() })
      .subscribe({ next: p => this.page.set(p), error: e => this.fail(e) });
  }

  protected reason(r: string): string {
    return ({ PANIC: 'Panic Freeze by customer', ADMIN: 'Frozen by admin', FRAUD_CONFIRMED: 'Confirmed fraud' } as Record<string, string>)[r] ?? r;
  }

  protected toggle(a: AdminAccount): void {
    const freezing = a.status === 'ACTIVE';
    confirmAction(this.dialog, {
      title: freezing ? `Freeze account ${a.accountNumber}?` : `Unfreeze account ${a.accountNumber}?`,
      message: freezing ? `${a.ownerName} won't be able to send money from this account until it is unfrozen. The action is audit-logged.`
        : `${a.ownerName} will be able to send money from this account again. The action is audit-logged.`,
      confirmLabel: freezing ? 'Freeze account' : 'Unfreeze account', tone: freezing ? 'danger' : 'default', icon: freezing ? 'ac_unit' : 'lock_open',
    }).pipe(filter(Boolean), switchMap(() => (freezing ? this.admin.freeze(a.id) : this.admin.unfreeze(a.id)))).subscribe({
      next: () => { this.notify.success(freezing ? 'Account frozen.' : 'Account unfrozen.'); this.load(); },
      error: e => this.fail(e),
    });
  }
}

// ---------------------------------------------------------------- transactions

@Component({
  selector: 'app-admin-transactions',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, MatPaginatorModule, MatTooltipModule, InrPipe, EnumLabelPipe,
    TxStatusComponent, RiskBadgeComponent, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Transactions</h1><p>Every transaction across the bank, with its Scam Shield score.</p></div></header>
      <div class="card flush">
        <div class="toolbar">
          <mat-form-field subscriptSizing="dynamic" class="search"><mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
            <mat-label>Reference or description</mat-label><input matInput [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" /></mat-form-field>
          <mat-form-field subscriptSizing="dynamic" style="width:160px"><mat-label>Type</mat-label>
            <mat-select [ngModel]="type()" (ngModelChange)="type.set($event); reset()"><mat-option value="">All</mat-option>
              @for (t of types; track t) { <mat-option [value]="t">{{ t | enumLabel }}</mat-option> }</mat-select></mat-form-field>
          <mat-form-field subscriptSizing="dynamic" style="width:170px"><mat-label>Status</mat-label>
            <mat-select [ngModel]="status()" (ngModelChange)="status.set($event); reset()"><mat-option value="">All</mat-option>
              @for (s of statuses; track s) { <mat-option [value]="s">{{ s | enumLabel }}</mat-option> }</mat-select></mat-form-field>
        </div>
        @if (!page()) { <div style="padding:20px"><app-skeleton [count]="6" /></div> }
        @else if (page()!.totalElements === 0) { <app-empty-state icon="search_off" title="No transactions found" /> }
        @else {
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>Date</th><th>Reference</th><th>From</th><th>To</th><th>Type</th><th class="r">Amount</th><th>Status</th><th>Risk</th></tr></thead>
            <tbody>@for (t of page()!.content; track t.id) {
              <tr><td class="small nowrap">{{ t.timestamp | date: 'd MMM, h:mm a' }}</td>
                <td><span class="mono" [matTooltip]="t.referenceId">{{ t.referenceId.slice(0, 8).toUpperCase() }}</span></td>
                <td>@if (t.fromAccount) { <span class="mono small">{{ t.fromAccount }}</span><br><span class="faint tiny">{{ t.fromOwner }}</span> } @else { <span class="faint">Cash</span> }</td>
                <td>@if (t.toAccount) { <span class="mono small">{{ t.toAccount }}</span><br><span class="faint tiny">{{ t.toOwner }}</span> } @else { <span class="faint">Cash</span> }</td>
                <td>{{ t.type | enumLabel }}</td><td class="r num"><b>{{ t.amount | inr }}</b></td>
                <td><app-tx-status [status]="t.status" /></td><td>@if (t.riskLevel) { <app-risk-badge [level]="t.riskLevel" [score]="t.riskScore" /> }</td></tr>
            }</tbody></table></div>
          <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25, 50]" (page)="onPage($event)" />
        }
      </div>
    </div>
  `,
  styles: [`.toolbar { display: flex; gap: 12px; flex-wrap: wrap; padding: 16px 20px; border-bottom: 1px solid var(--border); } .search { width: min(360px, 100%); } .nowrap { white-space: nowrap; }`],
})
export class AdminTransactionsComponent extends AdminListPage<AdminTransaction> {
  private readonly admin = inject(AdminService);
  protected readonly types: TransactionType[] = ['TRANSFER', 'DEPOSIT', 'WITHDRAWAL'];
  protected readonly statuses: TransactionStatus[] = ['SUCCESS', 'HELD', 'PENDING', 'CANCELLED', 'FAILED'];
  protected readonly type = signal<TransactionType | ''>('');
  protected readonly status = signal<TransactionStatus | ''>('');
  protected load(): void {
    this.admin.transactions({ page: this.pageIndex, size: this.pageSize, search: this.search().trim(), type: this.type(), status: this.status() })
      .subscribe({ next: p => this.page.set(p), error: e => this.fail(e) });
  }
}

// ---------------------------------------------------------------- audit logs

const AUDIT_ACTIONS = ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'REGISTER', 'PASSWORD_CHANGED', 'ACCOUNT_OPENED', 'TRANSFER_COMPLETED', 'TRANSFER_FAILED',
  'TRANSFER_PENDING_CONFIRMATION', 'TRANSFER_CONFIRMED', 'TRANSFER_HELD', 'TRANSFER_CANCELLED', 'TRANSFER_BLOCKED', 'TRANSFER_EXPIRED', 'HOLD_RELEASED',
  'HOLD_REJECTED', 'ACCOUNT_FROZEN', 'ACCOUNT_UNFROZEN', 'PANIC_FREEZE', 'PANIC_UNFREEZE', 'PAYEE_ADDED', 'PAYEE_REMOVED', 'SCAM_REPORTED',
  'ACCOUNT_FLAGGED', 'FLAG_CONFIRMED', 'FLAG_DISMISSED', 'MULE_DETECTION_RUN', 'STATEMENT_DOWNLOADED', 'UNAUTHORIZED_ACCESS'];

@Component({
  selector: 'app-audit-logs',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatIconModule, MatPaginatorModule, EnumLabelPipe,
    RelativeTimePipe, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Audit logs</h1><p>An append-only record of sign-ins, money movement, freezes and admin decisions.</p></div></header>
      <div class="card flush">
        <div class="toolbar">
          <mat-form-field subscriptSizing="dynamic" class="search"><mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">person_search</mat-icon>
            <mat-label>User email</mat-label><input matInput [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" /></mat-form-field>
          <mat-form-field subscriptSizing="dynamic" style="width:240px"><mat-label>Action</mat-label>
            <mat-select [ngModel]="action()" (ngModelChange)="action.set($event); reset()"><mat-option value="">All actions</mat-option>
              @for (a of actions; track a) { <mat-option [value]="a">{{ a | enumLabel }}</mat-option> }</mat-select></mat-form-field>
          <mat-form-field subscriptSizing="dynamic" style="width:260px"><mat-label>Date range</mat-label>
            <mat-date-range-input [rangePicker]="picker">
              <input matStartDate placeholder="From" [ngModel]="from()" (ngModelChange)="from.set($event)" (dateChange)="reset()" />
              <input matEndDate placeholder="To" [ngModel]="to()" (ngModelChange)="to.set($event)" (dateChange)="reset()" />
            </mat-date-range-input>
            <mat-datepicker-toggle matIconSuffix [for]="picker" /><mat-date-range-picker #picker /></mat-form-field>
        </div>
        @if (!page()) { <div style="padding:20px"><app-skeleton [count]="8" [height]="44" /></div> }
        @else if (page()!.totalElements === 0) { <app-empty-state icon="history" title="No audit entries match" /> }
        @else {
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th><th>IP address</th></tr></thead>
            <tbody>@for (l of page()!.content; track l.id) {
              <tr><td class="nowrap small">{{ l.timestamp | date: 'd MMM y, HH:mm:ss' }}<br><span class="faint tiny">{{ l.timestamp | relativeTime }}</span></td>
                <td class="small">{{ l.userEmail }}</td>
                <td><span class="chip" [class.danger]="isAlert(l.action)" [class.success]="l.action === 'LOGIN_SUCCESS'">{{ l.action | enumLabel }}</span></td>
                <td class="small muted">{{ l.entityType }}@if (l.entityId) { <span class="mono"> #{{ l.entityId.length > 10 ? l.entityId.slice(0, 8) : l.entityId }}</span> }</td>
                <td class="reason small">{{ l.details }}</td><td class="mono small muted">{{ l.ipAddress }}</td></tr>
            }</tbody></table></div>
          <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[20, 50, 100]" (page)="onPage($event)" />
        }
      </div>
    </div>
  `,
  styles: [`.toolbar { display: flex; gap: 12px; flex-wrap: wrap; padding: 16px 20px; border-bottom: 1px solid var(--border); } .search { width: min(300px, 100%); } .nowrap { white-space: nowrap; }`],
})
export class AuditLogsComponent extends AdminListPage<AuditLog> {
  private readonly admin = inject(AdminService);
  protected readonly actions = AUDIT_ACTIONS;
  protected readonly action = signal('');
  protected readonly from = signal<Date | null>(null);
  protected readonly to = signal<Date | null>(null);

  constructor() { super(); this.pageSize = 20; }

  protected isAlert(a: string): boolean {
    return ['LOGIN_FAILED', 'TRANSFER_BLOCKED', 'PANIC_FREEZE', 'FLAG_CONFIRMED', 'ACCOUNT_FROZEN', 'HOLD_REJECTED', 'UNAUTHORIZED_ACCESS', 'ACCOUNT_FLAGGED'].includes(a);
  }

  protected load(): void {
    this.admin.auditLogs({ page: this.pageIndex, size: this.pageSize, userEmail: this.search().trim(), action: this.action(),
      from: isoDate(this.from()), to: isoDate(this.to()) }).subscribe({ next: p => this.page.set(p), error: e => this.fail(e) });
  }
}
