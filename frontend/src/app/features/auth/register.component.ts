import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-utils';
import { PasswordStrengthComponent, strongPasswordValidator } from './password-strength';

function matchPassword(group: AbstractControl): ValidationErrors | null {
  const pw = group.get('password')?.value;
  const confirm = group.get('confirm')?.value;
  return confirm && pw !== confirm ? { mismatch: true } : null;
}

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatCheckboxModule, MatProgressSpinnerModule,
    RouterLink, PasswordStrengthComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" style="gap:22px">
      <div class="stack" style="gap:6px">
        <h1>Open your account</h1>
        <p class="muted">It takes a minute. Scam Shield protects you from your first payment.</p>
      </div>
      @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }

      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field>
          <mat-label>Full name</mat-label>
          <input matInput formControlName="fullName" autocomplete="name" />
          @if (form.controls.fullName.touched && form.controls.fullName.invalid) { <mat-error>Enter your full name (letters only)</mat-error> }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Email address</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" />
          @if (form.controls.email.touched && form.controls.email.invalid) { <mat-error>Enter a valid email address</mat-error> }
          @if (serverErrors()['email']) { <mat-hint class="danger-text">{{ serverErrors()['email'] }}</mat-hint> }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Password</mat-label>
          <input matInput [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" />
          <button matSuffix type="button" class="icon-btn eye" (click)="showPassword.set(!showPassword())"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"><mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon></button>
          @if (form.controls.password.touched && form.controls.password.hasError('weakPassword')) { <mat-error>Use a stronger password</mat-error> }
        </mat-form-field>
        <app-password-strength [value]="passwordValue()" />
        <mat-form-field>
          <mat-label>Confirm password</mat-label>
          <input matInput [type]="showPassword() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" />
          @if (form.hasError('mismatch') && form.controls.confirm.touched) { <mat-error>Passwords don't match</mat-error> }
        </mat-form-field>
        @if (form.hasError('mismatch') && form.controls.confirm.touched) { <p class="danger-text tiny" style="margin:-8px 0 8px 4px">Passwords don't match</p> }

        <mat-checkbox formControlName="terms">I agree to SecureBank's terms and privacy policy.</mat-checkbox>

        <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:14px" [disabled]="loading()">
          @if (loading()) { <mat-spinner diameter="20" /> Creating account… } @else { Create account <mat-icon>arrow_forward</mat-icon> }
        </button>
      </form>
      <p class="muted" style="text-align:center">Already bank with us? <a routerLink="/login">Sign in</a></p>
    </div>
  `,
  styles: [`.eye { border: 0; margin-right: 6px; } mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }`],
})
export class RegisterComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string>>({});
  protected readonly showPassword = signal(false);

  protected readonly form = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120), Validators.pattern(/^[\p{L} .'-]+$/u)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, strongPasswordValidator]],
    confirm: ['', Validators.required],
    terms: [false, Validators.requiredTrue],
  }, { validators: matchPassword });

  protected readonly passwordValue = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      if (this.form.controls.terms.invalid) this.error.set('Please accept the terms to continue.');
      return;
    }
    const { fullName, email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    this.auth.register({ fullName, email, password }).subscribe({
      next: r => {
        this.notify.success(`Welcome to SecureBank, ${r.user.fullName.split(' ')[0]}. Open your first account to get started.`);
        void this.router.navigate(['/accounts'], { queryParams: { welcome: 1 } });
      },
      error: err => {
        this.loading.set(false);
        this.serverErrors.set(apiFieldErrors(err));
        this.error.set(apiErrorMessage(err));
      },
    });
  }
}
