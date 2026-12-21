import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Account, Payee, TransferLimits, TransferResponse } from '../../core/models/api.models';
import { AccountService, PayeeService, TransferService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { EmptyStateComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { InrPipe, MaskAccountPipe } from '../../shared/pipes/pipes';
import { AddPayeeDialogComponent } from '../payees/add-payee-dialog.component';
import { RiskWarningDialogComponent } from './risk-warning-dialog.component';

type Recipient = { kind: 'payee'; payee: Payee } | { kind: 'own'; account: Account };

const STEPS = ['From', 'To', 'Amount', 'Review'];

@Component({
  selector: 'app-transfer',
  imports: [FormsModule, ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule,
    InrPipe, MaskAccountPipe, SkeletonComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <header class="page-head">
        <div><h1>Send money</h1><p>Scam Shield checks this payment before any money leaves your account.</p></div>
      </header>

      <ol class="stepper" aria-label="Transfer steps">
        @for (s of steps; track s; let i = $index) {
          <li [class.done]="i < step()" [class.current]="i === step()" [attr.aria-current]="i === step() ? 'step' : null">
            <button type="button" (click)="goTo(i)" [disabled]="i > maxReachable()">
              <span class="dot">@if (i < step()) { <mat-icon>check</mat-icon> } @else { {{ i + 1 }} }</span><span class="lbl">{{ s }}</span>
            </button>
          </li>
        }
      </ol>

      @if (loading()) {
        <app-skeleton [count]="3" [height]="72" />
      } @else if (loadError()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ loadError() }}</span></div>
      } @else if (activeAccounts().length === 0) {
        <div class="card"><app-empty-state icon="ac_unit" title="No account can send money right now"
          message="All your accounts are frozen or you haven't opened one yet."><a class="btn" routerLink="/security">Security center</a></app-empty-state></div>
      } @else {
        <section class="card step-card rise" [attr.aria-label]="steps[step()]">
          @switch (step()) {
            @case (0) {
              <h2>Which account are you sending from?</h2>
              <div class="options">
                @for (a of accounts(); track a.id) {
                  <button type="button" class="option" [class.selected]="from()?.id === a.id" [disabled]="a.status !== 'ACTIVE'" (click)="from.set(a)">
                    <span class="ic" [class.violet]="a.accountType === 'CURRENT'"><mat-icon>{{ a.accountType === 'SAVINGS' ? 'savings' : 'business_center' }}</mat-icon></span>
                    <span class="grow"><b>{{ a.accountType === 'SAVINGS' ? 'Savings' : 'Current' }} <span class="mono muted">{{ a.accountNumber | maskAccount }}</span></b>
                      <small>{{ a.status === 'ACTIVE' ? 'Available ' : 'Frozen · ' }}{{ a.balance | inr }}</small></span>
                    @if (from()?.id === a.id) { <mat-icon class="check">check_circle</mat-icon> }
                  </button>
                }
              </div>
            }
            @case (1) {
              <div class="row wrap"><h2>Who are you paying?</h2><span class="spacer"></span>
                <button type="button" class="btn btn-sm" (click)="addPayee()"><mat-icon>person_add</mat-icon>New payee</button></div>
              <mat-form-field subscriptSizing="dynamic">
                <mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
                <mat-label>Search payees</mat-label>
                <input matInput [ngModel]="search()" (ngModelChange)="search.set($event)" />
              </mat-form-field>
              @if (filteredPayees().length) {
                <span class="eyebrow">Saved payees</span>
                <div class="options">
                  @for (p of filteredPayees(); track p.id) {
                    <button type="button" class="option" [class.selected]="isSelectedPayee(p)" (click)="recipient.set({ kind: 'payee', payee: p })">
                      <span class="ic" [class.danger]="p.flagged">{{ p.nickname.charAt(0).toUpperCase() }}</span>
                      <span class="grow"><b>{{ p.nickname }}</b><small><span class="mono">{{ p.maskedName }}</span> · <span class="mono">{{ p.maskedAccountNumber }}</span></small></span>
                      @if (p.flagged) { <span class="chip danger"><mat-icon>report</mat-icon>Reported</span> }
                      @else if (p.newPayee) { <span class="chip warning">New</span> }
                      @if (isSelectedPayee(p)) { <mat-icon class="check">check_circle</mat-icon> }
                    </button>
                  }
                </div>
              } @else if (payees().length === 0) {
                <div class="alert info"><mat-icon>info</mat-icon><span>You haven't saved any payees yet. Add one to confirm the holder's name before paying.</span></div>
              }
              @if (ownTargets().length) {
                <span class="eyebrow">Between your accounts</span>
                <div class="options">
                  @for (a of ownTargets(); track a.id) {
                    <button type="button" class="option" [class.selected]="isSelectedOwn(a)" (click)="recipient.set({ kind: 'own', account: a })" [disabled]="a.status !== 'ACTIVE'">
                      <span class="ic"><mat-icon>sync_alt</mat-icon></span>
                      <span class="grow"><b>My {{ a.accountType === 'SAVINGS' ? 'savings' : 'current' }} account</b><small class="mono">{{ a.accountNumber | maskAccount }}</small></span>
                      @if (isSelectedOwn(a)) { <mat-icon class="check">check_circle</mat-icon> }
                    </button>
                  }
                </div>
              }
            }
            @case (2) {
              <h2>How much?</h2>
              <form [formGroup]="details" class="form">
                <mat-form-field class="amount-field">
                  <mat-label>Amount</mat-label>
                  <span matTextPrefix>₹&nbsp;</span>
                  <input matInput type="number" inputmode="decimal" min="1" step="0.01" formControlName="amount" autocomplete="off" />
                  <mat-hint>Available {{ from()?.balance | inr }}</mat-hint>
                  @if (details.controls.amount.touched && details.controls.amount.hasError('required')) { <mat-error>Enter an amount</mat-error> }
                  @if (details.controls.amount.hasError('min')) { <mat-error>Minimum ₹1</mat-error> }
                </mat-form-field>
                <div class="quick-amounts">
                  @for (q of [500, 1000, 5000, 10000]; track q) { <button type="button" class="chip" (click)="details.controls.amount.setValue(q)">{{ q | inr: 'whole' }}</button> }
                </div>
                @if (amountTooHigh()) { <div class="alert danger"><mat-icon>account_balance_wallet</mat-icon><span>That's more than the available balance of {{ from()?.balance | inr }}.</span></div> }
                @if (limits(); as l) {
                  <div class="limit">
                    <div class="row"><span class="muted small">Daily transfer limit</span><span class="spacer"></span><span class="small num">{{ l.usedToday | inr: 'whole' }} of {{ l.dailyLimit | inr: 'whole' }} used</span></div>
                    <div class="limit-bar"><span [style.width.%]="limitPct()"></span></div>
                    @if (overLimit()) { <span class="danger-text small">This exceeds what you can send today ({{ l.remainingToday | inr }} left).</span> }
                  </div>
                }
                <mat-form-field>
                  <mat-label>Description (optional)</mat-label>
                  <input matInput formControlName="description" maxlength="140" placeholder="What's it for?" />
                  <mat-hint align="end">{{ details.controls.description.value.length }}/140</mat-hint>
                </mat-form-field>
              </form>
            }
            @case (3) {
              <h2>Review your payment</h2>
              <div class="review">
                <div class="amount-big num">{{ details.controls.amount.value | inr }}</div>
                <dl>
                  <div><dt>From</dt><dd>{{ from()?.accountType === 'SAVINGS' ? 'Savings' : 'Current' }} <span class="mono">{{ from()?.accountNumber | maskAccount }}</span></dd></div>
                  <div><dt>To</dt><dd>{{ recipientLabel() }} <span class="mono muted">{{ recipientAccount() | maskAccount }}</span></dd></div>
                  @if (recipient()?.kind === 'payee') { <div><dt>Verified name</dt><dd class="mono">{{ recipientName() }}</dd></div> }
                  <div><dt>Description</dt><dd>{{ details.controls.description.value || '—' }}</dd></div>
                  <div><dt>Arrives</dt><dd>Instantly, unless Scam Shield needs to check with you</dd></div>
                </dl>
              </div>
              <div class="shield-note"><mat-icon class="filled">shield_lock</mat-icon>
                <span><strong>Scam Shield will check this payment</strong> against your usual activity and community scam reports before any money moves.</span></div>
              @if (submitError()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ submitError() }}</span></div> }
            }
          }

          <div class="nav-row">
            @if (step() > 0) { <button type="button" class="btn btn-ghost" (click)="back()" [disabled]="submitting()"><mat-icon>arrow_back</mat-icon>Back</button> }
            <span class="spacer"></span>
            @if (step() < 3) {
              <button type="button" class="btn btn-primary" (click)="next()" [disabled]="!canContinue()">Continue<mat-icon>arrow_forward</mat-icon></button>
            } @else {
              <button type="button" class="btn btn-primary btn-lg" (click)="submit()" [disabled]="submitting()">
                @if (submitting()) { <mat-spinner diameter="20" /> Checking with Scam Shield… } @else { <mat-icon>send</mat-icon> Send {{ details.controls.amount.value | inr }} }
              </button>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: [`
    .narrow { max-width: 760px; }
    .stepper { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .stepper li button { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--border);
      background: var(--card); color: var(--muted); cursor: pointer; font: inherit; font-weight: 600; font-size: .86rem; }
    .stepper li button:disabled { cursor: default; opacity: .6; }
    .stepper .dot { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--card-3); font-size: .78rem; flex-shrink: 0; }
    .stepper .dot .mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .stepper li.current button { border-color: rgba(34,211,238,.45); color: var(--text); background: var(--accent-soft); }
    .stepper li.current .dot { background: var(--accent); color: #03141A; }
    .stepper li.done .dot { background: var(--success-soft); color: var(--success); }
    .step-card { display: flex; flex-direction: column; gap: 16px; }
    .options { display: flex; flex-direction: column; gap: 8px; }
    .option { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 16px; border: 1px solid var(--border); background: var(--card-2);
      color: var(--text); text-align: left; font: inherit; cursor: pointer; transition: border-color var(--t-fast), background var(--t-fast); }
    .option:hover:not(:disabled) { border-color: var(--border-strong); }
    .option:disabled { opacity: .5; cursor: not-allowed; }
    .option.selected { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent) inset; }
    .option .ic { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 13px; background: var(--accent-soft); color: var(--accent); font-weight: 800; flex-shrink: 0; }
    .option .ic.violet { background: rgba(167,139,250,.12); color: var(--violet); }
    .option .ic.danger { background: var(--danger-soft); color: var(--danger); }
    .option .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .option small { color: var(--muted); font-size: .8rem; }
    .check { color: var(--accent); }
    .quick-amounts { display: flex; gap: 8px; flex-wrap: wrap; margin: -4px 0 14px; }
    .quick-amounts .chip { cursor: pointer; height: 32px; font-size: .82rem; }
    .quick-amounts .chip:hover { border-color: var(--accent); color: var(--text); }
    .limit { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 14px; background: rgba(8,11,18,.5); border: 1px solid var(--border); margin-bottom: 16px; }
    .limit-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.06); overflow: hidden; }
    .limit-bar span { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--accent), var(--accent-2)); transition: width var(--t-med); }
    .review { display: flex; flex-direction: column; gap: 16px; padding: 20px; border-radius: 18px; background: rgba(8,11,18,.5); border: 1px solid var(--border); }
    .amount-big { font-size: 2.4rem; font-weight: 800; letter-spacing: -.04em; }
    dl { margin: 0; display: flex; flex-direction: column; }
    dl div { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid var(--border); font-size: .92rem; }
    dt { color: var(--muted); } dd { margin: 0; text-align: right; }
    .shield-note { display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; border-radius: 14px; background: var(--success-soft); border: 1px solid rgba(52,211,153,.25); font-size: .9rem; color: var(--text-2); }
    .shield-note .mat-icon { color: var(--success); }
    .nav-row { display: flex; align-items: center; gap: 10px; padding-top: 6px; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
    @media (max-width: 560px) { .stepper .lbl { display: none; } .stepper li button { justify-content: center; } .nav-row .btn-lg { width: 100%; } }
  `],
})
export class TransferComponent implements OnInit {
  readonly fromParam = input<string>(undefined, { alias: 'from' });
  readonly toParam = input<string>(undefined, { alias: 'to' });

  private readonly accountService = inject(AccountService);
  private readonly payeeService = inject(PayeeService);
  private readonly transfers = inject(TransferService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly steps = STEPS;
  protected readonly step = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly accounts = signal<Account[]>([]);
  protected readonly payees = signal<Payee[]>([]);
  protected readonly limits = signal<TransferLimits | null>(null);
  protected readonly from = signal<Account | null>(null);
  protected readonly recipient = signal<Recipient | null>(null);
  protected readonly search = signal('');

  protected readonly details = this.fb.group({
    amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    description: ['', Validators.maxLength(140)],
  });
  private readonly amount = toSignal(this.details.controls.amount.valueChanges, { initialValue: null as number | null });

  protected readonly activeAccounts = computed(() => this.accounts().filter(a => a.status === 'ACTIVE'));
  protected readonly ownTargets = computed(() => this.accounts().filter(a => a.id !== this.from()?.id));
  protected readonly filteredPayees = computed(() => {
    const q = this.search().trim().toLowerCase();
    return q ? this.payees().filter(p => p.nickname.toLowerCase().includes(q) || p.accountNumber.includes(q)) : this.payees();
  });
  protected readonly amountTooHigh = computed(() => (this.amount() ?? 0) > Number(this.from()?.balance ?? 0));
  protected readonly overLimit = computed(() => (this.amount() ?? 0) > Number(this.limits()?.remainingToday ?? Infinity));
  protected readonly limitPct = computed(() => {
    const l = this.limits();
    return l ? Math.min(100, ((Number(l.usedToday) + (this.amount() ?? 0)) / Number(l.dailyLimit)) * 100) : 0;
  });
  protected readonly maxReachable = computed(() => (!this.from() ? 0 : !this.recipient() ? 1 : (this.amount() ?? 0) >= 1 && !this.amountTooHigh() ? 3 : 2));
  protected readonly canContinue = computed(() => {
    this.amount();
    switch (this.step()) {
      case 0: return !!this.from();
      case 1: return !!this.recipient();
      case 2: return (this.amount() ?? 0) >= 1 && !this.amountTooHigh();
      default: return true;
    }
  });
  protected readonly recipientLabel = computed(() => {
    const r = this.recipient();
    if (!r) return '';
    return r.kind === 'payee' ? r.payee.nickname : `My ${r.account.accountType === 'SAVINGS' ? 'savings' : 'current'} account`;
  });
  protected readonly recipientName = computed(() => { const r = this.recipient(); return r?.kind === 'payee' ? r.payee.maskedName : ''; });
  protected readonly recipientAccount = computed(() => {
    const r = this.recipient();
    return !r ? '' : r.kind === 'payee' ? r.payee.accountNumber : r.account.accountNumber;
  });

  ngOnInit(): void {
    forkJoin({ accounts: this.accountService.list(), payees: this.payeeService.list(), limits: this.transfers.limits() }).subscribe({
      next: ({ accounts, payees, limits }) => {
        this.accounts.set(accounts);
        this.payees.set(payees);
        this.limits.set(limits);
        const active = accounts.filter(a => a.status === 'ACTIVE');
        this.from.set(active.find(a => a.accountNumber === this.fromParam()) ?? active[0] ?? null);
        const target = payees.find(p => p.accountNumber === this.toParam());
        if (target) { this.recipient.set({ kind: 'payee', payee: target }); this.step.set(2); }
        this.loading.set(false);
      },
      error: err => { this.loadError.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected isSelectedPayee(p: Payee): boolean { const r = this.recipient(); return r?.kind === 'payee' && r.payee.id === p.id; }
  protected isSelectedOwn(a: Account): boolean { const r = this.recipient(); return r?.kind === 'own' && r.account.id === a.id; }

  protected goTo(i: number): void { if (i <= this.maxReachable()) this.step.set(i); }
  protected back(): void { this.step.update(s => Math.max(0, s - 1)); this.submitError.set(null); }
  protected next(): void {
    if (this.step() === 2) this.details.markAllAsTouched();
    if (this.canContinue()) this.step.update(s => Math.min(3, s + 1));
  }

  protected addPayee(): void {
    this.dialog.open(AddPayeeDialogComponent, { width: '520px', maxWidth: '94vw' }).afterClosed().subscribe((p?: Payee) => {
      if (!p) return;
      this.payees.update(list => [p, ...list]);
      this.recipient.set({ kind: 'payee', payee: p });
      this.notify.success(`${p.nickname} saved. Scam Shield will take extra care with this first payment.`);
    });
  }

  protected submit(): void {
    const from = this.from();
    const toAccount = this.recipientAccount();
    const amount = this.details.controls.amount.value;
    if (!from || !toAccount || !amount) return;
    this.submitting.set(true);
    this.submitError.set(null);
    this.transfers.send({ fromAccountNumber: from.accountNumber, toAccountNumber: toAccount, amount,
      description: this.details.controls.description.value || undefined }).subscribe({
      next: response => this.handle(response),
      error: err => { this.submitting.set(false); this.submitError.set(apiErrorMessage(err)); },
    });
  }

  /** The backend decides; the UI only routes to the matching experience. */
  private handle(response: TransferResponse): void {
    if (response.outcome === 'CONFIRMATION_REQUIRED') {
      this.dialog.open(RiskWarningDialogComponent, { data: response, width: '760px', maxWidth: '96vw', disableClose: true, autoFocus: 'dialog' })
        .afterClosed().subscribe((final?: TransferResponse) => {
          this.submitting.set(false);
          void this.router.navigate(['/transfers', (final ?? response).referenceId]);
        });
      return;
    }
    void this.router.navigate(['/transfers', response.referenceId]);
  }
}
