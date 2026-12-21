import { BreakpointObserver } from '@angular/cdk/layout';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, debounceTime, map } from 'rxjs';
import { Account, Page, Transaction, TransactionStatus, TransactionType } from '../../core/models/api.models';
import { AccountService, TransactionService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage, isoDate, saveBlob } from '../../core/utils/api-utils';
import { TransactionListComponent } from '../../shared/components/banking.components';
import { EmptyStateComponent, RiskBadgeComponent, SkeletonComponent, TxStatusComponent } from '../../shared/components/ui.components';
import { EnumLabelPipe, InrPipe, MaskAccountPipe } from '../../shared/pipes/pipes';

@Component({
  selector: 'app-transactions',
  imports: [FormsModule, DatePipe, MatTableModule, MatSortModule, MatPaginatorModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatDatepickerModule, MatIconModule, MatTooltipModule, MatProgressSpinnerModule, InrPipe, MaskAccountPipe, EnumLabelPipe,
    TxStatusComponent, RiskBadgeComponent, EmptyStateComponent, SkeletonComponent, TransactionListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Transaction history</h1><p>Every payment, deposit and Scam Shield decision on your accounts.</p></div>
        <div class="row wrap">
          <button type="button" class="btn" (click)="downloadStatement()" [disabled]="!accountId() || downloading()">
            @if (downloading()) { <mat-spinner diameter="18" /> } @else { <mat-icon>picture_as_pdf</mat-icon> } Download PDF statement
          </button>
        </div>
      </header>

      @if (statementHint()) {
        <div class="alert info"><mat-icon>picture_as_pdf</mat-icon><span>Pick a date range below (or leave it empty for the last 30 days), then choose <strong>Download PDF statement</strong>.</span></div>
      }

      <section class="card filters" aria-label="Filters">
        <mat-form-field>
          <mat-label>Account</mat-label>
          <mat-select [ngModel]="accountId()" (ngModelChange)="accountId.set($event); reset()">
            @for (a of accounts(); track a.id) { <mat-option [value]="a.id">{{ a.accountType === 'SAVINGS' ? 'Savings' : 'Current' }} {{ a.accountNumber | maskAccount }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field class="wide">
          <mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
          <mat-label>Search reference or description</mat-label>
          <input matInput [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Date range</mat-label>
          <mat-date-range-input [rangePicker]="picker">
            <input matStartDate placeholder="From" [ngModel]="from()" (ngModelChange)="from.set($event)" (dateChange)="reset()" />
            <input matEndDate placeholder="To" [ngModel]="to()" (ngModelChange)="to.set($event)" (dateChange)="reset()" />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-date-range-picker #picker />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Type</mat-label>
          <mat-select [ngModel]="type()" (ngModelChange)="type.set($event); reset()">
            <mat-option value="">All types</mat-option>
            @for (t of types; track t) { <mat-option [value]="t">{{ t | enumLabel }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Status</mat-label>
          <mat-select [ngModel]="status()" (ngModelChange)="status.set($event); reset()">
            <mat-option value="">All statuses</mat-option>
            @for (s of statuses; track s) { <mat-option [value]="s">{{ s | enumLabel }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Min ₹</mat-label>
          <input matInput type="number" min="0" [ngModel]="minAmount()" (ngModelChange)="minAmount.set($event); search$.next('')" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Max ₹</mat-label>
          <input matInput type="number" min="0" [ngModel]="maxAmount()" (ngModelChange)="maxAmount.set($event); search$.next('')" />
        </mat-form-field>
        <button type="button" class="btn btn-ghost btn-sm clear" (click)="clear()"><mat-icon>filter_alt_off</mat-icon>Clear</button>
      </section>

      <section class="card flush" aria-live="polite">
        @if (error()) {
          <div style="padding:20px"><div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div></div>
        } @else if (!page() && loading()) {
          <div style="padding:20px"><app-skeleton [count]="6" [height]="48" /></div>
        } @else if (page()?.totalElements === 0) {
          <app-empty-state icon="search_off" title="No transactions found" message="Try a different date range or clear the filters." />
        } @else if (page(); as p) {
          @if (isMobile()) {
            <div style="padding:4px 16px"><app-transaction-list [transactions]="p.content" /></div>
          } @else {
            <div class="table-wrap" [class.dim]="loading()">
              <table mat-table [dataSource]="p.content" matSort [matSortActive]="sortField()" [matSortDirection]="sortDir()" (matSortChange)="sortChange($event)" matSortDisableClear>
                <ng-container matColumnDef="timestamp">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header>Date</th>
                  <td mat-cell *matCellDef="let t"><span class="nowrap">{{ t.timestamp | date: 'd MMM y' }}</span><br><span class="faint tiny">{{ t.timestamp | date: 'h:mm a' }}</span></td>
                </ng-container>
                <ng-container matColumnDef="reference">
                  <th mat-header-cell *matHeaderCellDef>Reference</th>
                  <td mat-cell *matCellDef="let t"><span class="mono" [matTooltip]="t.referenceId">{{ t.referenceId.slice(0, 8).toUpperCase() }}</span></td>
                </ng-container>
                <ng-container matColumnDef="parties">
                  <th mat-header-cell *matHeaderCellDef>Sender → Receiver</th>
                  <td mat-cell *matCellDef="let t">
                    <div class="parties"><span class="mono">{{ t.fromAccount || 'Cash' }}</span><mat-icon>arrow_forward</mat-icon><span class="mono">{{ t.toAccount || 'Cash' }}</span></div>
                    <span class="faint tiny">{{ t.counterpartyName }}{{ t.description ? ' · ' + t.description : '' }}</span>
                  </td>
                </ng-container>
                <ng-container matColumnDef="type">
                  <th mat-header-cell *matHeaderCellDef>Type</th>
                  <td mat-cell *matCellDef="let t">{{ t.type | enumLabel }}</td>
                </ng-container>
                <ng-container matColumnDef="status">
                  <th mat-header-cell *matHeaderCellDef>Status</th>
                  <td mat-cell *matCellDef="let t"><div class="row" style="gap:6px;flex-wrap:wrap"><app-tx-status [status]="t.status" />
                    @if (t.riskLevel && t.riskLevel !== 'LOW') { <app-risk-badge [level]="t.riskLevel" [score]="t.riskScore" /> }</div></td>
                </ng-container>
                <ng-container matColumnDef="amount">
                  <th mat-header-cell *matHeaderCellDef mat-sort-header arrowPosition="before" class="r">Amount</th>
                  <td mat-cell *matCellDef="let t" class="r"><b class="num" [class.success-text]="t.direction === 'CREDIT'">{{ t.direction === 'CREDIT' ? '+' : '−' }}{{ t.amount | inr }}</b></td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="columns"></tr>
                <tr mat-row *matRowDef="let row; columns: columns"></tr>
              </table>
            </div>
          }
          <mat-paginator [length]="p.totalElements" [pageIndex]="p.page" [pageSize]="p.size" [pageSizeOptions]="[10, 25, 50]" (page)="pageChange($event)" aria-label="Pages" />
        }
      </section>
    </div>
  `,
  styles: [`
    .filters { display: grid; grid-template-columns: 1.1fr 1.6fr 1.4fr .9fr .9fr .6fr .6fr auto; gap: 10px; align-items: center; padding: 16px 18px; }
    .clear { justify-self: end; }
    @media (max-width: 1400px) { .filters { grid-template-columns: repeat(4, minmax(0, 1fr)); } .wide { grid-column: span 2; } }
    @media (max-width: 700px) { .filters { grid-template-columns: 1fr 1fr; } .wide { grid-column: 1 / -1; } }
    .parties { display: flex; align-items: center; gap: 6px; }
    .parties .mat-icon { width: 14px; height: 14px; font-size: 14px; color: var(--faint); }
    .r { text-align: right !important; justify-content: flex-end; }
    .nowrap { white-space: nowrap; }
    .dim { opacity: .55; transition: opacity var(--t-fast); }
    td.mat-mdc-cell { padding-top: 10px !important; padding-bottom: 10px !important; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: currentColor; }
  `],
})
export class TransactionsComponent implements OnInit {
  readonly accountParam = input<string>(undefined, { alias: 'account' });
  readonly statementParam = input<string>(undefined, { alias: 'statement' });

  private readonly accountService = inject(AccountService);
  private readonly transactionService = inject(TransactionService);
  private readonly notify = inject(NotificationService);
  protected readonly isMobile = toSignal(inject(BreakpointObserver).observe('(max-width: 860px)').pipe(map(r => r.matches)), { initialValue: false });

  protected readonly types: TransactionType[] = ['TRANSFER', 'DEPOSIT', 'WITHDRAWAL'];
  protected readonly statuses: TransactionStatus[] = ['SUCCESS', 'HELD', 'PENDING', 'CANCELLED', 'FAILED'];
  protected readonly columns = ['timestamp', 'reference', 'parties', 'type', 'status', 'amount'];

  protected readonly accounts = signal<Account[]>([]);
  protected readonly accountId = signal<number | null>(null);
  protected readonly page = signal<Page<Transaction> | null>(null);
  protected readonly loading = signal(false);
  protected readonly downloading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly statementHint = signal(false);

  protected readonly search = signal('');
  protected readonly from = signal<Date | null>(null);
  protected readonly to = signal<Date | null>(null);
  protected readonly type = signal<TransactionType | ''>('');
  protected readonly status = signal<TransactionStatus | ''>('');
  protected readonly minAmount = signal<number | null>(null);
  protected readonly maxAmount = signal<number | null>(null);
  protected readonly sortField = signal('timestamp');
  protected readonly sortDir = signal<'asc' | 'desc'>('desc');
  private pageIndex = 0;
  private pageSize = 10;
  protected readonly search$ = new Subject<string>();

  constructor() {
    this.search$.pipe(debounceTime(350)).subscribe(() => this.reset());
  }

  ngOnInit(): void {
    this.statementHint.set(!!this.statementParam());
    this.accountService.list().subscribe({
      next: accounts => {
        this.accounts.set(accounts);
        const wanted = Number(this.accountParam());
        this.accountId.set(accounts.find(a => a.id === wanted)?.id ?? accounts[0]?.id ?? null);
        this.load();
      },
      error: err => this.error.set(apiErrorMessage(err)),
    });
  }

  protected reset(): void { this.pageIndex = 0; this.load(); }

  protected clear(): void {
    this.search.set(''); this.from.set(null); this.to.set(null); this.type.set(''); this.status.set('');
    this.minAmount.set(null); this.maxAmount.set(null);
    this.reset();
  }

  protected sortChange(sort: Sort): void {
    this.sortField.set(sort.active);
    this.sortDir.set((sort.direction || 'desc') as 'asc' | 'desc');
    this.reset();
  }

  protected pageChange(e: PageEvent): void { this.pageIndex = e.pageIndex; this.pageSize = e.pageSize; this.load(); }

  private load(): void {
    const id = this.accountId();
    if (!id) return;
    this.loading.set(true);
    this.error.set(null);
    this.transactionService.history(id, {
      page: this.pageIndex, size: this.pageSize, sort: `${this.sortField()},${this.sortDir()}`,
      from: isoDate(this.from()), to: isoDate(this.to()), type: this.type(), status: this.status(),
      minAmount: this.minAmount(), maxAmount: this.maxAmount(), search: this.search().trim(),
    }).subscribe({
      next: p => { this.page.set(p); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected downloadStatement(): void {
    const id = this.accountId();
    if (!id) return;
    const to = this.to() ?? new Date();
    const from = this.from() ?? new Date(to.getTime() - 30 * 86_400_000);
    this.downloading.set(true);
    this.transactionService.statement(id, isoDate(from)!, isoDate(to)!).subscribe({
      next: blob => {
        saveBlob(blob, `securebank-statement-${isoDate(from)}-to-${isoDate(to)}.pdf`);
        this.downloading.set(false);
        this.notify.success('Statement downloaded.');
      },
      error: async err => {
        this.downloading.set(false);
        // Blob responses carry the JSON error as a blob; read it for the real message.
        let message = apiErrorMessage(err);
        try { if (err?.error instanceof Blob) message = JSON.parse(await err.error.text()).message ?? message; } catch { /* keep default */ }
        this.notify.error(message);
      },
    });
  }
}
