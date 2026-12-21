import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { LogoComponent } from '../shared/components/ui.components';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, MatIconModule, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="nf">
      <app-logo />
      <div class="code num">404</div>
      <h1>This page doesn't exist</h1>
      <p class="muted">The link may be broken or the page may have moved. Your money and accounts are not affected.</p>
      <a class="btn btn-primary" [routerLink]="auth.isAuthenticated() ? auth.homeRoute() : '/login'"><mat-icon>home</mat-icon>
        {{ auth.isAuthenticated() ? 'Back to SecureBank' : 'Go to sign in' }}</a>
    </main>
  `,
  styles: [`
    .nf { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 24px; text-align: center;
      background: radial-gradient(600px 400px at 50% 30%, rgba(34,211,238,.1), transparent 70%), var(--bg); }
    .code { font-size: clamp(5rem, 3rem + 8vw, 9rem); font-weight: 800; letter-spacing: -.06em; line-height: 1;
      background: linear-gradient(135deg, #22D3EE, #3B82F6); -webkit-background-clip: text; background-clip: text; color: transparent; }
    p { max-width: 420px; }
  `],
})
export class NotFoundComponent {
  protected readonly auth = inject(AuthService);
}
