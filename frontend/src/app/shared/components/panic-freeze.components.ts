import { ChangeDetectionStrategy, Component, Injectable, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { PanicFreezeResponse, UnfreezeResponse } from '../../core/models/api.models';
import { SecurityService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';

/** Keeps the last Panic Freeze result so the "accounts frozen" screen can show exactly what happened. */
@Injectable({ providedIn: 'root' })
export class PanicFreezeState {
  readonly lastResult = signal<PanicFreezeResponse | null>(null);
}

@Component({
  selector: 'app-panic-freeze-dialog',
  imports: [FormsModule, MatCheckboxModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog panic" role="alertdialog" aria-labelledby="pf-title" aria-describedby="pf-desc">
      <div class="dialog-head">
        <span class="dialog-icon danger"><mat-icon class="filled">emergency_home</mat-icon></span>
        <div class="stack" style="gap:6px">
          <h2 id="pf-title">Freeze all my accounts now?</h2>
          <p id="pf-desc" class="muted">Use this if you think you are being scammed or someone has access to your account.</p>
        </div>
      </div>
      <ul class="effects">
        <li><mat-icon>ac_unit</mat-icon><span><strong>Every account is frozen.</strong> No money can be sent from them until you lift the freeze.</span></li>
        <li><mat-icon>undo</mat-icon><span><strong>Payments on hold are cancelled</strong> and the money is returned to your account.</span></li>
        <li><mat-icon>hourglass_disabled</mat-icon><span><strong>Payments waiting for your confirmation are cancelled.</strong></span></li>
        <li><mat-icon>lock_open</mat-icon><span>To unfreeze later you will need to re-enter your password.</span></li>
      </ul>
      <mat-checkbox [ngModel]="understood()" (ngModelChange)="understood.set($event)">
        I understand that all my accounts will be frozen immediately.
      </mat-checkbox>
      @if (error()) {
        <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      }
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" (click)="ref.close()" [disabled]="busy()">Not now</button>
        <button type="button" class="btn btn-danger" (click)="freeze()" [disabled]="!understood() || busy()">
          @if (busy()) { <mat-spinner diameter="18" /> Freezing… } @else { <mat-icon>ac_unit</mat-icon> Freeze everything }
        </button>
      </div>
    </div>
  `,
  styles: [`
    .effects { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .effects li { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: rgba(8,11,18,.5); border: 1px solid var(--border); color: var(--text-2); font-size: .9rem; }
    .effects .mat-icon { color: var(--danger); flex-shrink: 0; }
    .effects strong { color: var(--text); }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #fff; }
  `],
})
export class PanicFreezeDialogComponent {
  protected readonly ref = inject<MatDialogRef<PanicFreezeDialogComponent, PanicFreezeResponse>>(MatDialogRef);
  private readonly security = inject(SecurityService);
  protected readonly understood = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected freeze(): void {
    this.busy.set(true);
    this.error.set(null);
    this.security.panicFreeze().subscribe({
      next: result => this.ref.close(result),
      error: err => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'We could not freeze your accounts. Call 1930 or your bank immediately.'));
      },
    });
  }
}

@Component({
  selector: 'app-unfreeze-dialog',
  imports: [FormsModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="dialog" (ngSubmit)="submit()" aria-labelledby="uf-title">
      <div class="dialog-head">
        <span class="dialog-icon"><mat-icon>lock_open</mat-icon></span>
        <div class="stack" style="gap:6px">
          <h2 id="uf-title">Lift Panic Freeze</h2>
          <p class="muted">Confirm it's really you. Only do this once you are sure you're no longer talking to the suspected scammer.</p>
        </div>
      </div>
      <mat-form-field>
        <mat-label>Your password</mat-label>
        <input matInput [type]="show() ? 'text' : 'password'" name="password" autocomplete="current-password" required
               [ngModel]="password()" (ngModelChange)="password.set($event)" />
        <button matSuffix type="button" class="icon-btn" style="border:0;margin-right:6px" (click)="show.set(!show())"
                [attr.aria-label]="show() ? 'Hide password' : 'Show password'">
          <mat-icon>{{ show() ? 'visibility_off' : 'visibility' }}</mat-icon>
        </button>
      </mat-form-field>
      <mat-checkbox name="confirm" [ngModel]="confirmed()" (ngModelChange)="confirmed.set($event)">
        I am no longer in contact with anyone pressuring me to move money.
      </mat-checkbox>
      @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" (click)="ref.close()" [disabled]="busy()">Keep frozen</button>
        <button type="submit" class="btn btn-primary" [disabled]="!password() || !confirmed() || busy()">
          @if (busy()) { <mat-spinner diameter="18" /> } Unfreeze accounts
        </button>
      </div>
    </form>
  `,
})
export class UnfreezeDialogComponent {
  protected readonly ref = inject<MatDialogRef<UnfreezeDialogComponent, UnfreezeResponse>>(MatDialogRef);
  private readonly security = inject(SecurityService);
  protected readonly password = signal('');
  protected readonly confirmed = signal(false);
  protected readonly show = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (!this.password() || !this.confirmed()) return;
    this.busy.set(true);
    this.error.set(null);
    this.security.unfreeze(this.password()).subscribe({
      next: r => this.ref.close(r),
      error: err => { this.busy.set(false); this.error.set(apiErrorMessage(err)); },
    });
  }
}

/** The always-available emergency control. */
@Component({
  selector: 'app-panic-freeze-button',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'card') {
      <div class="panic-card">
        <div class="txt">
          <span class="eyebrow danger-text">Emergency</span>
          <h3>Being pressured to pay?</h3>
          <p>One tap freezes every account and cancels payments on hold.</p>
        </div>
        <button type="button" class="panic-btn" (click)="open()" aria-haspopup="dialog">
          <span class="pulse" aria-hidden="true"></span>
          <mat-icon class="filled">emergency_home</mat-icon>
          <span>Panic Freeze</span>
        </button>
      </div>
    } @else {
      <button type="button" class="btn btn-outline-danger" [class.btn-sm]="variant() === 'compact'" (click)="open()" aria-haspopup="dialog">
        <mat-icon class="filled">emergency_home</mat-icon> Panic Freeze
      </button>
    }
  `,
  styles: [`
    .panic-card { display: flex; align-items: center; gap: 18px; justify-content: space-between; flex-wrap: wrap; padding: 20px; border-radius: 20px;
      background: radial-gradient(120% 160% at 0% 0%, rgba(239,68,68,.18), transparent 60%), var(--card); border: 1px solid rgba(248,113,113,.28); }
    .txt { display: flex; flex-direction: column; gap: 4px; min-width: 200px; flex: 1; }
    .txt p { color: var(--muted); font-size: .88rem; }
    .panic-btn { position: relative; display: inline-flex; align-items: center; gap: 10px; height: 54px; padding: 0 22px; border-radius: 16px; border: 0;
      background: linear-gradient(135deg, #EF4444, #B91C1C); color: #fff; font: 700 1rem var(--font); cursor: pointer;
      box-shadow: 0 10px 30px -10px rgba(239,68,68,.7), inset 0 1px 0 rgba(255,255,255,.2); transition: transform var(--t-fast), filter var(--t-fast); }
    .panic-btn:hover { filter: brightness(1.08); }
    .panic-btn:active { transform: scale(.98); }
    .panic-btn:focus-visible { outline: 3px solid #fecaca; outline-offset: 3px; }
    .pulse { position: absolute; inset: -4px; border-radius: 20px; border: 2px solid rgba(248,113,113,.55); animation: ring 2.2s ease-out infinite; pointer-events: none; }
    @keyframes ring { 0% { opacity: .9; transform: scale(.96); } 100% { opacity: 0; transform: scale(1.12); } }
    @media (max-width: 560px) { .panic-btn { width: 100%; justify-content: center; } }
  `],
})
export class PanicFreezeButtonComponent {
  readonly variant = input<'card' | 'button' | 'compact'>('button');
  readonly frozen = output<PanicFreezeResponse>();
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly state = inject(PanicFreezeState);
  private readonly notify = inject(NotificationService);

  protected open(): void {
    this.dialog.open(PanicFreezeDialogComponent, { width: '520px', maxWidth: '94vw', autoFocus: 'dialog' })
      .afterClosed()
      .subscribe((result?: PanicFreezeResponse) => {
        if (!result) return;
        this.state.lastResult.set(result);
        this.notify.success(`Panic Freeze on: ${result.frozenAccounts} account(s) frozen.`);
        this.frozen.emit(result);
        void this.router.navigate(['/security/frozen']);
      });
  }
}
