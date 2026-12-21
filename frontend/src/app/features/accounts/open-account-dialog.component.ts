import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Account, AccountType } from '../../core/models/api.models';
import { AccountService } from '../../core/services/banking.services';
import { apiErrorMessage } from '../../core/utils/api-utils';

@Component({
  selector: 'app-open-account-dialog',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="dialog" [formGroup]="form" (ngSubmit)="submit()" aria-labelledby="oa-title">
      <div class="dialog-head">
        <span class="dialog-icon"><mat-icon>add_card</mat-icon></span>
        <div class="stack" style="gap:6px"><h2 id="oa-title">Open a new account</h2><p class="muted">Your account number is generated instantly.</p></div>
      </div>
      <div class="types" role="radiogroup" aria-label="Account type">
        @for (t of types; track t.value) {
          <button type="button" class="type" role="radio" [attr.aria-checked]="form.controls.accountType.value === t.value"
                  [class.selected]="form.controls.accountType.value === t.value" (click)="form.controls.accountType.setValue(t.value)">
            <mat-icon>{{ t.icon }}</mat-icon><b>{{ t.label }}</b><span>{{ t.desc }}</span>
          </button>
        }
      </div>
      <mat-form-field class="amount-field">
        <mat-label>Opening deposit (optional)</mat-label>
        <span matTextPrefix>₹&nbsp;</span>
        <input matInput type="number" min="0" max="100000" step="0.01" formControlName="initialDeposit" inputmode="decimal" />
        <mat-hint>Up to ₹1,00,000</mat-hint>
        @if (form.controls.initialDeposit.invalid) { <mat-error>Enter an amount between ₹0 and ₹1,00,000</mat-error> }
      </mat-form-field>
      @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" (click)="ref.close()">Cancel</button>
        <button type="submit" class="btn btn-primary" [disabled]="busy()">@if (busy()) { <mat-spinner diameter="18" /> } Open account</button>
      </div>
    </form>
  `,
  styles: [`
    .types { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .type { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 16px; border-radius: 16px; border: 1px solid var(--border-strong);
      background: var(--card-2); color: var(--text); text-align: left; cursor: pointer; font: inherit; transition: border-color var(--t-fast), background var(--t-fast); }
    .type .mat-icon { color: var(--accent); }
    .type span { font-size: .8rem; color: var(--muted); }
    .type.selected { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent) inset; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
    @media (max-width: 420px) { .types { grid-template-columns: 1fr; } }
  `],
})
export class OpenAccountDialogComponent {
  protected readonly ref = inject<MatDialogRef<OpenAccountDialogComponent, Account>>(MatDialogRef);
  private readonly accounts = inject(AccountService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly types: { value: AccountType; label: string; icon: string; desc: string }[] = [
    { value: 'SAVINGS', label: 'Savings', icon: 'savings', desc: 'For everyday saving and personal payments' },
    { value: 'CURRENT', label: 'Current', icon: 'business_center', desc: 'For frequent transactions and business use' },
  ];
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = this.fb.group({
    accountType: this.fb.control<AccountType>('SAVINGS', Validators.required),
    initialDeposit: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100000)]),
  });

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.busy.set(true);
    this.error.set(null);
    this.accounts.open(this.form.getRawValue()).subscribe({
      next: a => this.ref.close(a),
      error: err => { this.busy.set(false); this.error.set(apiErrorMessage(err)); },
    });
  }
}
