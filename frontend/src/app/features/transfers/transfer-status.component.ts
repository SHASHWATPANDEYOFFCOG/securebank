import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { TransferResponse } from '../../core/models/api.models';
import { TransferService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { CountdownComponent, RiskMeterComponent, RiskRulesComponent } from '../../shared/components/risk.components';
import { RiskBadgeComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { InrPipe } from '../../shared/pipes/pipes';
import { RiskWarningDialogComponent } from './risk-warning-dialog.component';

/** What happened to a payment, straight from the backend: completed, held, blocked, cancelled or waiting. */
@Component({
  selector: 'app-transfer-status',
  imports: [RouterLink, DatePipe, MatIconModule, MatProgressSpinnerModule, InrPipe, CountdownComponent, RiskMeterComponent, RiskRulesComponent,
    RiskBadgeComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page status-page">
      @if (loading()) {
        <app-skeleton [count]="1" [height]="320" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
        <a class="btn" routerLink="/transfers">Back to transfers</a>
      } @else if (t(); as t) {
        @switch (t.outcome) {

          @case ('HELD') {
            <section class="hold rise" aria-labelledby="hold-title">
              <div class="hold-glow" aria-hidden="true"></div>
              <span class="eyebrow accent">Scam Shield · Cooling-off hold</span>
              <h1 id="hold-title">We've paused this payment<br>to protect you.</h1>
              <p class="lead">Scammers create urgency. If anyone is pressuring you to pay right now, on the phone, by message or in person, <strong>cancel this payment</strong>. Genuine requests can wait {{ t.coolingOffMinutes }} minutes.</p>

              <div class="hold-grid">
                <div class="hold-card countdown-card">
                  <app-countdown [until]="t.holdUntil!" [totalMinutes]="t.coolingOffMinutes ?? 30" [size]="190" (expired)="refresh()" />
                  <p class="muted small center">Sends automatically at {{ t.holdUntil | date: 'h:mm a' }} unless you cancel.</p>
                  <button type="button" class="btn btn-danger btn-lg btn-block" (click)="cancel()" [disabled]="busy()">
                    @if (busy()) { <mat-spinner diameter="20" /> } @else { <mat-icon>block</mat-icon> } Cancel this payment
                  </button>
                  <p class="faint tiny center">Your money stays in your account while it's on hold.</p>
                </div>
                <div class="hold-card">
                  <div class="amount num">{{ t.amount | inr }}</div>
                  <dl>
                    <div><dt>To</dt><dd><span class="mono">{{ t.receiverName }}</span> · <span class="mono">{{ t.toAccount }}</span></dd></div>
                    <div><dt>From</dt><dd class="mono">{{ t.fromAccount }}</dd></div>
                    @if (t.description) { <div><dt>Note</dt><dd>{{ t.description }}</dd></div> }
                    <div><dt>Reference</dt><dd class="mono">{{ t.referenceId.slice(0, 8).toUpperCase() }}</dd></div>
                  </dl>
                  <div class="risk-row">
                    <app-risk-meter [score]="t.risk?.score ?? 0" [level]="t.risk?.level" [size]="170" />
                    <div class="stack grow"><h3>Why it was paused</h3><app-risk-rules [rules]="t.risk?.rules ?? []" /></div>
                  </div>
                </div>
              </div>

              <div class="advice">
                <div><mat-icon>call</mat-icon><span><strong>Hang up</strong> if someone is on the line telling you to pay. Real officials never do this.</span></div>
                <div><mat-icon>family_restroom</mat-icon><span><strong>Talk to someone you trust</strong> before the timer ends.</span></div>
                <div><mat-icon>support_agent</mat-icon><span>Lost money already? Call <strong>1930</strong> or report at <a href="https://cybercrime.gov.in" target="_blank" rel="noopener">cybercrime.gov.in</a>.</span></div>
              </div>
            </section>
          }

          @case ('BLOCKED') {
            <section class="result blocked rise">
              <span class="big-ic"><mat-icon class="filled">dangerous</mat-icon></span>
              <span class="eyebrow danger-text">Payment blocked</span>
              <h1>We stopped this payment.</h1>
              <p class="lead">SecureBank's fraud team has confirmed that <span class="mono">{{ t.toAccount }}</span> receives scam money. <strong>No money left your account.</strong></p>
              <div class="card inner"><app-risk-rules [rules]="t.risk?.rules ?? []" /></div>
              <div class="row wrap center-row">
                <a class="btn btn-primary" routerLink="/dashboard">Back to overview</a>
                <a class="btn" href="https://cybercrime.gov.in" target="_blank" rel="noopener"><mat-icon>open_in_new</mat-icon>Report at cybercrime.gov.in</a>
              </div>
              <p class="muted small">If someone asked you to make this payment, call the cyber fraud helpline <strong>1930</strong>.</p>
            </section>
          }

          @case ('CONFIRMATION_REQUIRED') {
            <section class="result warn rise">
              <span class="big-ic"><mat-icon class="filled">warning</mat-icon></span>
              <span class="eyebrow warning-text">Waiting for your confirmation</span>
              <h1>{{ t.amount | inr }} to {{ t.receiverName }}</h1>
              <p class="lead">Scam Shield found warning signs. Nothing has been sent. Review the reasons, then confirm or cancel.</p>
              <div class="row wrap center-row">
                <button type="button" class="btn btn-primary" (click)="review()"><mat-icon>fact_check</mat-icon>Review warning</button>
                <button type="button" class="btn" (click)="cancel()" [disabled]="busy()"><mat-icon>block</mat-icon>Cancel payment</button>
              </div>
            </section>
          }

          @case ('CANCELLED') {
            <section class="result cancelled rise">
              <span class="big-ic"><mat-icon class="filled">verified_user</mat-icon></span>
              <span class="eyebrow success-text">{{ protectedByShield() ? 'Scam prevented' : 'Payment cancelled' }}</span>
              <h1>Payment cancelled.<br>{{ t.amount | inr }} is safe in your account.</h1>
              <p class="lead">{{ t.message || 'No money was sent.' }}</p>
              @if (protectedByShield()) {
                <div class="alert info"><mat-icon>groups</mat-icon><span>If this was a scam, reporting the account warns other SecureBank customers before they pay it.</span></div>
              }
              <div class="row wrap center-row">
                <a class="btn btn-primary" routerLink="/dashboard">Back to overview</a>
                <a class="btn" routerLink="/report-scam"><mat-icon>report</mat-icon>Report this account</a>
              </div>
            </section>
          }

          @case ('COMPLETED') {
            <section class="result success rise">
              <span class="big-ic check"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg></span>
              <span class="eyebrow success-text">Payment sent</span>
              <h1>{{ t.amount | inr }} sent to {{ t.receiverName }}</h1>
              <p class="lead">Reference <span class="mono">{{ t.referenceId.slice(0, 8).toUpperCase() }}</span> · {{ t.timestamp | date: 'd MMM y, h:mm a' }}</p>
              <div class="checked"><mat-icon class="filled">shield</mat-icon><span>Checked by Scam Shield</span><app-risk-badge [level]="t.risk?.level" [score]="t.risk?.score" />
                @if (t.risk?.decision === 'CONFIRMED_BY_USER') { <span class="chip">Confirmed by you</span> }</div>
              <div class="row wrap center-row">
                <a class="btn btn-primary" routerLink="/transfers"><mat-icon>send</mat-icon>Send another</a>
                <a class="btn" routerLink="/transactions">View transactions</a>
              </div>
            </section>
          }

          @default {
            <section class="result rise">
              <span class="big-ic"><mat-icon>error</mat-icon></span>
              <h1>This payment didn't go through</h1>
              <p class="lead">{{ t.message || 'No money was moved.' }}</p>
              <a class="btn btn-primary" routerLink="/transfers">Try again</a>
            </section>
          }
        }
      }
    </div>
  `,
  styles: [`
    .status-page { max-width: 1040px; }
    .center { text-align: center; }
    .grow { flex: 1; min-width: 0; }
    .lead { color: var(--text-2); font-size: 1.04rem; max-width: 640px; }
    .hold { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 18px; padding: 36px; border-radius: 30px; isolation: isolate;
      background: linear-gradient(170deg, #0f1b30, #0a0f1c 70%); border: 1px solid rgba(34,211,238,.25); box-shadow: var(--shadow-3); }
    .hold-glow { position: absolute; z-index: -1; width: 560px; height: 560px; right: -180px; top: -260px; border-radius: 50%; background: radial-gradient(circle, rgba(34,211,238,.22), transparent 65%); animation: pulse 4s ease-in-out infinite; }
    .accent { color: var(--accent); }
    .hold h1 { font-size: clamp(1.8rem, 1.2rem + 2vw, 2.7rem); line-height: 1.1; letter-spacing: -.035em; }
    .hold-grid { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 18px; margin-top: 8px; }
    .hold-card { padding: 22px; border-radius: 22px; background: rgba(18,26,42,.8); border: 1px solid var(--border); backdrop-filter: blur(10px); display: flex; flex-direction: column; gap: 14px; }
    .countdown-card { align-items: center; }
    .amount { font-size: 2.3rem; font-weight: 800; letter-spacing: -.04em; }
    dl { margin: 0; } dl div { display: flex; justify-content: space-between; gap: 14px; padding: 9px 0; border-top: 1px solid var(--border); font-size: .9rem; }
    dt { color: var(--muted); } dd { margin: 0; text-align: right; }
    .risk-row { display: flex; gap: 18px; align-items: flex-start; flex-wrap: wrap; padding-top: 6px; }
    .advice { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .advice div { display: flex; gap: 10px; padding: 14px; border-radius: 16px; background: rgba(8,11,18,.55); border: 1px solid var(--border); font-size: .86rem; color: var(--text-2); }
    .advice .mat-icon { color: var(--accent); flex-shrink: 0; }
    .result { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px; padding: 44px 28px; border-radius: 30px; background: var(--card); border: 1px solid var(--border); }
    .result h1 { font-size: clamp(1.5rem, 1.1rem + 1.6vw, 2.2rem); line-height: 1.15; }
    .result .lead { margin: 0 auto; }
    .big-ic { display: grid; place-items: center; width: 84px; height: 84px; border-radius: 26px; background: var(--card-2); }
    .big-ic .mat-icon { font-size: 44px; width: 44px; height: 44px; }
    .blocked { border-color: rgba(248,113,113,.35); background: radial-gradient(80% 60% at 50% 0%, rgba(239,68,68,.14), transparent 70%), var(--card); }
    .blocked .big-ic { background: var(--danger-soft); color: var(--danger); }
    .warn .big-ic { background: var(--warning-soft); color: var(--warning); }
    .cancelled { border-color: rgba(52,211,153,.3); background: radial-gradient(80% 60% at 50% 0%, rgba(52,211,153,.12), transparent 70%), var(--card); }
    .cancelled .big-ic { background: var(--success-soft); color: var(--success); }
    .success .big-ic { background: var(--success-soft); }
    .check svg { width: 52px; height: 52px; }
    .check circle { fill: none; stroke: var(--success); stroke-width: 3; stroke-dasharray: 160; stroke-dashoffset: 160; animation: draw 600ms var(--ease) forwards; }
    .check path { fill: none; stroke: var(--success); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 40; stroke-dashoffset: 40; animation: draw 400ms 450ms var(--ease) forwards; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    .checked { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; color: var(--muted); font-size: .88rem; }
    .checked > .mat-icon { color: var(--success); }
    .inner { width: 100%; max-width: 560px; text-align: left; }
    .center-row { justify-content: center; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #fff; }
    @media (max-width: 900px) { .hold-grid, .advice { grid-template-columns: 1fr; } .hold { padding: 22px; border-radius: 22px; } }
  `],
})
export class TransferStatusComponent implements OnInit {
  readonly ref = input.required<string>();
  private readonly transfers = inject(TransferService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly t = signal<TransferResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly protectedByShield = computed(() => this.t()?.risk?.decision === 'CANCELLED_BY_USER');

  ngOnInit(): void {
    this.refresh();
    // A held payment is released by the server-side scheduler; poll so the screen updates on its own.
    const id = setInterval(() => { if (this.t()?.outcome === 'HELD') this.refresh(true); }, 15000);
    this.destroyRef.onDestroy(() => clearInterval(id));
  }

  protected refresh(silent = false): void {
    this.transfers.get(this.ref()).subscribe({
      next: r => {
        const wasHeld = this.t()?.outcome === 'HELD';
        this.t.set(r);
        this.loading.set(false);
        if (silent && wasHeld && r.outcome === 'COMPLETED') this.notify.info('The cooling-off period ended and your payment was sent.');
      },
      error: err => { if (!silent) { this.error.set(apiErrorMessage(err, 'This payment could not be found.')); this.loading.set(false); } },
    });
  }

  protected cancel(): void {
    this.busy.set(true);
    this.transfers.cancel(this.ref()).subscribe({
      next: r => { this.t.set(r); this.busy.set(false); this.notify.success('Payment cancelled. Your money is safe.'); },
      error: err => { this.busy.set(false); this.notify.error(apiErrorMessage(err)); this.refresh(true); },
    });
  }

  protected review(): void {
    const current = this.t();
    if (!current) return;
    this.dialog.open(RiskWarningDialogComponent, { data: current, width: '760px', maxWidth: '96vw', disableClose: true })
      .afterClosed().subscribe((r?: TransferResponse) => { if (r) this.t.set(r); else this.refresh(true); });
  }
}
