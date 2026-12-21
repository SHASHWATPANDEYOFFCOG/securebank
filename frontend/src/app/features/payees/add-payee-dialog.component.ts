import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Payee, PayeeLookup } from '../../core/models/api.models';
import { PayeeService } from '../../core/services/banking.services';
import { apiErrorMessage } from '../../core/utils/api-utils';

/**
 * Add a beneficiary in two steps: look up the account to see the bank-verified (masked) holder name,
 * then confirm it is the right person before saving.
 */
@Component({
  selector: 'app-add-payee-dialog',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatCheckboxModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog" aria-labelledby="ap-title">
      <div class="dialog-head">
        <span class="dialog-icon"><mat-icon>person_add</mat-icon></span>
        <div class="stack" style="gap:6px"><h2 id="ap-title">Add a payee</h2>
          <p class="muted">We'll show the name the bank has on record so you can be sure you're paying the right person.</p></div>
      </div>

      <form class="stack" (ngSubmit)="lookup()">
        <mat-form-field>
          <mat-label>Account number</mat-label>
          <input matInput name="acct" inputmode="numeric" maxlength="12" autocomplete="off" [ngModel]="accountNumber()"
                 (ngModelChange)="accountNumber.set(onlyDigits($event)); result.set(null); error.set(null)" placeholder="12-digit account number" />
          <mat-hint align="end">{{ accountNumber().length }}/12</mat-hint>
        </mat-form-field>
        @if (!result()) {
          <button type="submit" class="btn btn-primary" [disabled]="accountNumber().length !== 12 || busy()">
            @if (busy()) { <mat-spinner diameter="18" /> } <mat-icon>search</mat-icon> Verify account holder
          </button>
        }
      </form>

      @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }

      @if (result(); as r) {
        <div class="verified rise" [class.flagged]="r.flagged">
          <div class="vh"><mat-icon class="filled">{{ r.flagged ? 'report' : 'verified' }}</mat-icon><span class="eyebrow">{{ r.flagged ? 'Reported account' : 'Verified account holder' }}</span></div>
          <div class="name">{{ r.maskedName }}</div>
          <div class="muted small">{{ r.accountType === 'SAVINGS' ? 'Savings' : 'Current' }} account · <span class="mono">{{ r.maskedAccountNumber }}</span></div>
        </div>
        @if (r.flagged) {
          <div class="alert danger" role="alert"><mat-icon>gpp_maybe</mat-icon><span><strong>Warning:</strong> {{ r.warning }} If someone you don't know asked you to pay this account, stop here.</span></div>
        } @else if (r.warning) {
          <div class="alert warning"><mat-icon>info</mat-icon><span>{{ r.warning }}</span></div>
        }
        @if (r.ownAccount) {
          <div class="alert info"><mat-icon>info</mat-icon><span>This is one of your own accounts. You can transfer to it directly without adding a payee.</span></div>
        } @else if (r.alreadySaved) {
          <div class="alert info"><mat-icon>info</mat-icon><span>You've already saved this payee.</span></div>
        } @else {
          <form class="stack" (ngSubmit)="save()">
            <mat-form-field>
              <mat-label>Nickname</mat-label>
              <input matInput name="nick" maxlength="60" [ngModel]="nickname()" (ngModelChange)="nickname.set($event)" placeholder="e.g. Rahul (flatmate)" />
            </mat-form-field>
            <mat-checkbox name="confirm" [ngModel]="confirmed()" (ngModelChange)="confirmed.set($event)">
              <strong>{{ r.maskedName }}</strong> is the person I intend to pay.
            </mat-checkbox>
            <div class="dialog-actions">
              <button type="button" class="btn btn-ghost" (click)="ref.close()">Cancel</button>
              <button type="submit" class="btn btn-primary" [disabled]="!confirmed() || nickname().trim().length < 2 || busy()">
                @if (busy()) { <mat-spinner diameter="18" /> } Save payee
              </button>
            </div>
          </form>
        }
      }
      @if (!result() || result()!.ownAccount || result()!.alreadySaved) {
        <div class="dialog-actions"><button type="button" class="btn btn-ghost" (click)="ref.close()">Close</button></div>
      }
      <p class="faint tiny"><mat-icon style="font-size:14px;width:14px;height:14px;vertical-align:-2px">shield</mat-icon>
        Scam Shield treats new payees with extra care for their first payment and first 24 hours.</p>
    </div>
  `,
  styles: [`
    .verified { padding: 18px; border-radius: 16px; background: var(--success-soft); border: 1px solid rgba(52,211,153,.3); display: flex; flex-direction: column; gap: 4px; }
    .verified.flagged { background: var(--danger-soft); border-color: rgba(248,113,113,.35); }
    .vh { display: flex; align-items: center; gap: 8px; color: var(--success); }
    .flagged .vh { color: var(--danger); }
    .name { font-size: 1.5rem; font-weight: 750; letter-spacing: .02em; font-family: var(--mono); }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
  `],
})
export class AddPayeeDialogComponent {
  protected readonly ref = inject<MatDialogRef<AddPayeeDialogComponent, Payee>>(MatDialogRef);
  private readonly payees = inject(PayeeService);

  protected readonly accountNumber = signal('');
  protected readonly nickname = signal('');
  protected readonly confirmed = signal(false);
  protected readonly result = signal<PayeeLookup | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected onlyDigits(v: string): string { return (v ?? '').replace(/\D/g, '').slice(0, 12); }

  protected lookup(): void {
    if (this.accountNumber().length !== 12) return;
    this.busy.set(true);
    this.error.set(null);
    this.payees.lookup(this.accountNumber()).subscribe({
      next: r => { this.result.set(r); this.busy.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.busy.set(false); },
    });
  }

  protected save(): void {
    this.busy.set(true);
    this.error.set(null);
    this.payees.add(this.accountNumber(), this.nickname().trim()).subscribe({
      next: p => this.ref.close(p),
      error: err => { this.error.set(apiErrorMessage(err)); this.busy.set(false); },
    });
  }
}
