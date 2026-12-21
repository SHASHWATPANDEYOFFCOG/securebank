import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { SecurityStatus, UnfreezeResponse } from '../../core/models/api.models';
import { SecurityService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { PanicFreezeState, UnfreezeDialogComponent } from '../../shared/components/panic-freeze.components';
import { SkeletonComponent } from '../../shared/components/ui.components';
import { MaskAccountPipe } from '../../shared/pipes/pipes';

/** Shown after Panic Freeze. Everything on it comes from the freeze response or the live security status. */
@Component({
  selector: 'app-frozen',
  imports: [RouterLink, DatePipe, MatIconModule, MaskAccountPipe, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page frozen-page">
      @if (loading()) {
        <app-skeleton [count]="1" [height]="360" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      } @else if (status(); as s) {
        @if (s.panicFrozen) {
          <section class="frozen rise" aria-labelledby="fz-title">
            <div class="ice" aria-hidden="true"><mat-icon class="filled">ac_unit</mat-icon></div>
            <span class="eyebrow">Panic Freeze active</span>
            <h1 id="fz-title">YOUR ACCOUNTS ARE FROZEN.</h1>
            <p class="lead">No money can leave your accounts. You're safe to hang up on anyone pressuring you.</p>

            <div class="facts">
              <div><span class="k">Activated</span><span class="v">{{ s.panicFrozenAt | date: 'd MMM y, h:mm:ss a' }}</span></div>
              <div><span class="k">Accounts frozen</span><span class="v num">{{ s.frozenAccounts }} of {{ s.totalAccounts }}</span></div>
              @if (state.lastResult(); as r) {
                <div><span class="k">Holds cancelled</span><span class="v num">{{ r.cancelledHolds }}</span></div>
                <div><span class="k">Pending cancelled</span><span class="v num">{{ r.cancelledPending }}</span></div>
              }
            </div>

            <ul class="accts">
              @for (a of s.accounts; track a.id) {
                <li><mat-icon>{{ a.status === 'ACTIVE' ? 'lock_open' : 'ac_unit' }}</mat-icon><span class="mono">{{ a.accountNumber | maskAccount }}</span>
                  <span class="muted">{{ a.accountType === 'SAVINGS' ? 'Savings' : 'Current' }}</span><span class="spacer"></span>
                  <span class="chip" [class.danger]="a.status !== 'ACTIVE'">{{ a.status === 'ACTIVE' ? 'Active' : 'Frozen' }}</span></li>
              }
            </ul>

            <div class="help">
              <a class="helpline" href="tel:1930"><mat-icon class="filled">call</mat-icon><span><small>National Cyber Crime Helpline</small><b>1930</b></span></a>
              <a class="helpline" href="https://cybercrime.gov.in" target="_blank" rel="noopener"><mat-icon>open_in_new</mat-icon><span><small>Report online</small><b>cybercrime.gov.in</b></span></a>
            </div>
            <ol class="next">
              <li>If you've already sent money, <strong>call 1930 now</strong>. The first hours matter most.</li>
              <li><a routerLink="/report-scam">Report the scammer's account</a> to warn other customers.</li>
              <li>When you're safe, lift the freeze with your password.</li>
            </ol>
            <div class="row wrap center">
              <button type="button" class="btn" (click)="unfreeze()"><mat-icon>lock_open</mat-icon>Lift Panic Freeze</button>
              <a class="btn btn-ghost" routerLink="/security">Security center</a>
            </div>
          </section>
        } @else {
          <section class="frozen rise">
            <div class="ice ok" aria-hidden="true"><mat-icon class="filled">lock_open</mat-icon></div>
            <h1>Your accounts are not frozen</h1>
            <p class="lead">Panic Freeze isn't active. Use it from the dashboard or security center if you ever feel pressured to pay.</p>
            <a class="btn btn-primary" routerLink="/dashboard">Back to overview</a>
          </section>
        }
      }
    </div>
  `,
  styles: [`
    .frozen-page { max-width: 820px; }
    .frozen { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 18px; padding: 44px 32px; border-radius: 30px;
      background: radial-gradient(80% 60% at 50% 0%, rgba(147,197,253,.18), transparent 70%), linear-gradient(170deg, #111c33, #0a0f1c); border: 1px solid rgba(147,197,253,.3); }
    .ice { display: grid; place-items: center; width: 96px; height: 96px; border-radius: 30px; background: rgba(147,197,253,.14); color: #bfdbfe; box-shadow: 0 0 60px rgba(147,197,253,.3); }
    .ice.ok { background: var(--success-soft); color: var(--success); box-shadow: none; }
    .ice .mat-icon { font-size: 52px; width: 52px; height: 52px; animation: spin 14s linear infinite; }
    .ice.ok .mat-icon { animation: none; }
    @keyframes spin { to { transform: rotate(360deg); } }
    h1 { font-size: clamp(1.7rem, 1.1rem + 2.4vw, 2.8rem); letter-spacing: -.02em; }
    .lead { color: var(--text-2); font-size: 1.05rem; max-width: 560px; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; width: 100%; }
    .facts div { display: flex; flex-direction: column; padding: 14px; border-radius: 16px; background: rgba(8,11,18,.55); border: 1px solid var(--border); }
    .k { font-size: .74rem; color: var(--muted); } .v { font-weight: 700; }
    .accts { list-style: none; margin: 0; padding: 0; width: 100%; text-align: left; }
    .accts li { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-top: 1px solid var(--border); }
    .accts .mat-icon { color: #93c5fd; }
    .help { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; }
    .helpline { display: flex; align-items: center; gap: 14px; padding: 16px 18px; border-radius: 18px; background: var(--danger-soft); border: 1px solid rgba(248,113,113,.35); color: var(--text); text-decoration: none !important; text-align: left; }
    .helpline .mat-icon { color: var(--danger); }
    .helpline span { display: flex; flex-direction: column; }
    .helpline small { color: var(--muted); font-size: .74rem; }
    .helpline b { font-size: 1.35rem; letter-spacing: -.01em; }
    .next { text-align: left; color: var(--text-2); display: flex; flex-direction: column; gap: 6px; margin: 0; padding-left: 20px; width: 100%; }
    .center { justify-content: center; }
    @media (max-width: 560px) { .help { grid-template-columns: 1fr; } .frozen { padding: 28px 18px; } }
  `],
})
export class FrozenComponent implements OnInit {
  protected readonly state = inject(PanicFreezeState);
  private readonly security = inject(SecurityService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly status = signal<SecurityStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.security.status().subscribe({
      next: s => { this.status.set(s); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected unfreeze(): void {
    this.dialog.open(UnfreezeDialogComponent, { width: '480px', maxWidth: '94vw' }).afterClosed().subscribe((r?: UnfreezeResponse) => {
      if (!r) return;
      this.state.lastResult.set(null);
      this.notify.success(r.message);
      void this.router.navigate(['/security']);
    });
  }
}
