import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" style="gap:24px">
      <div class="stack" style="gap:6px">
        <h1>Welcome back</h1>
        <p class="muted">Sign in to your SecureBank account.</p>
      </div>

      @if (expired()) {
        <div class="alert info" role="status"><mat-icon>schedule</mat-icon><span>Your session ended for your security. Please sign in again.</span></div>
      }
      @if (error()) {
        <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      }

      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field>
          <mat-label>Email address</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="username" />
          <mat-icon matPrefix class="pre">mail</mat-icon>
          @if (form.controls.email.touched && form.controls.email.hasError('required')) { <mat-error>Email is required</mat-error> }
          @if (form.controls.email.touched && form.controls.email.hasError('email')) { <mat-error>Enter a valid email address</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Password</mat-label>
          <input matInput [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" />
          <mat-icon matPrefix class="pre">lock</mat-icon>
          <button matSuffix type="button" class="icon-btn eye" (click)="showPassword.set(!showPassword())"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'" [attr.aria-pressed]="showPassword()">
            <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
          </button>
          @if (form.controls.password.touched && form.controls.password.hasError('required')) { <mat-error>Password is required</mat-error> }
        </mat-form-field>

        <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="loading()">
          @if (loading()) { <mat-spinner diameter="20" /> Signing in… } @else { Sign in <mat-icon>arrow_forward</mat-icon> }
        </button>
      </form>

      <div class="demo">
        <span class="eyebrow">Demo accounts</span>
        <div class="demo-btns">
          <button type="button" class="demo-btn" (click)="fill('priya@securebank.dev', 'Customer@123')">
            <mat-icon>person</mat-icon><span><b>Customer</b><small>priya&#64;securebank.dev</small></span>
          </button>
          <button type="button" class="demo-btn" (click)="fill('admin@securebank.dev', 'Admin@123')">
            <mat-icon>admin_panel_settings</mat-icon><span><b>Fraud admin</b><small>admin&#64;securebank.dev</small></span>
          </button>
        </div>
      </div>

      <p class="muted center">New to SecureBank? <a routerLink="/register">Open an account</a></p>
    </div>
  `,
  styles: [`
    .pre { color: var(--faint); margin: 0 6px 0 12px; }
    .eye { border: 0; margin-right: 6px; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
    .demo { display: flex; flex-direction: column; gap: 10px; padding: 16px; border-radius: 16px; background: var(--card); border: 1px dashed var(--border-strong); }
    .demo-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .demo-btn { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border); background: var(--card-2);
      color: var(--text); cursor: pointer; text-align: left; font: inherit; transition: border-color var(--t-fast), background var(--t-fast); }
    .demo-btn:hover { border-color: rgba(34,211,238,.4); background: var(--card-3); }
    .demo-btn .mat-icon { color: var(--accent); }
    .demo-btn span { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .demo-btn b { font-size: .86rem; }
    .demo-btn small { font-size: .72rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; }
    .center { text-align: center; }
    @media (max-width: 420px) { .demo-btns { grid-template-columns: 1fr; } }
  `],
})
export class LoginComponent {
  readonly returnUrl = input<string>();
  readonly expired = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected fill(email: string, password: string): void {
    this.form.setValue({ email, password });
    this.error.set(null);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: response => {
        this.notify.success(`Welcome back, ${response.user.fullName.split(' ')[0]}.`);
        const target = this.returnUrl() && !this.returnUrl()!.startsWith('/login') ? this.returnUrl()! : this.auth.homeRoute();
        void this.router.navigateByUrl(target);
      },
      error: err => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, 'Invalid email or password'));
      },
    });
  }
}
