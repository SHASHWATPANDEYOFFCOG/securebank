import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PreferencesService } from '../../core/services/ui.services';

@Component({
  selector: 'app-settings',
  imports: [DatePipe, RouterLink, MatIconModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <header class="page-head"><div><h1>Settings</h1><p>Your profile and display preferences.</p></div></header>

      @if (auth.user(); as u) {
        <section class="card profile">
          <span class="avatar">{{ initials() }}</span>
          <div class="grow">
            <h2>{{ u.fullName }}</h2>
            <span class="muted">{{ u.email }}</span>
            <div class="row wrap" style="margin-top:8px">
              <span class="chip" [class.violet]="u.role === 'ADMIN'" [class.accent]="u.role !== 'ADMIN'">{{ u.role === 'ADMIN' ? 'Administrator' : 'Customer' }}</span>
              <span class="chip">Member since {{ u.createdAt | date: 'MMM y' }}</span>
            </div>
          </div>
        </section>
      }

      <section class="card">
        <div class="card-head"><h2><mat-icon>tune</mat-icon>Preferences</h2></div>
        <div class="pref">
          <div><b>Hide balances by default</b><p class="muted small">Masks balances on screen, useful in public places. You can reveal them any time.</p></div>
          <mat-slide-toggle [checked]="prefs.hideBalances()" (change)="prefs.hideBalances.set($event.checked)" aria-label="Hide balances by default" />
        </div>
        <div class="pref">
          <div><b>Reduce motion</b><p class="muted small">Turns off animations. We also follow your device's reduced-motion setting.</p></div>
          <mat-slide-toggle [checked]="prefs.reduceMotion()" (change)="prefs.reduceMotion.set($event.checked)" aria-label="Reduce motion" />
        </div>
        <p class="faint tiny">Preferences are stored only in this browser. Passwords and account data never are.</p>
      </section>

      <section class="card">
        <div class="card-head"><h2><mat-icon>shield</mat-icon>Security</h2></div>
        <div class="row wrap">
          @if (!auth.isAdmin()) { <a class="btn" routerLink="/security"><mat-icon>verified_user</mat-icon>Security center</a> }
          <button type="button" class="btn btn-outline-danger" (click)="auth.logout()"><mat-icon>logout</mat-icon>Sign out</button>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .narrow { max-width: 760px; }
    .profile { display: flex; gap: 18px; align-items: center; }
    .avatar { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 20px; background: linear-gradient(135deg, #22D3EE, #3B82F6); color: #031014; font-weight: 800; font-size: 1.3rem; flex-shrink: 0; }
    .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .pref { display: flex; justify-content: space-between; align-items: center; gap: 18px; padding: 14px 0; border-top: 1px solid var(--border); }
    .pref:first-of-type { border-top: 0; }
  `],
})
export class SettingsComponent {
  protected readonly auth = inject(AuthService);
  protected readonly prefs = inject(PreferencesService);
  protected initials(): string {
    return (this.auth.user()?.fullName ?? '').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
  }
}
