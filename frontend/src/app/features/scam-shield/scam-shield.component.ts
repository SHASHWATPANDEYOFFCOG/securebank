import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { HeldTransfer, RiskAssessmentSummary, RiskPolicy, ScamShieldSummary } from '../../core/models/api.models';
import { ScamShieldService, TransferService } from '../../core/services/banking.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { RiskDistributionComponent } from '../../shared/charts/charts';
import { PanicFreezeButtonComponent } from '../../shared/components/panic-freeze.components';
import { RiskRulesComponent } from '../../shared/components/risk.components';
import { EmptyStateComponent, MetricCardComponent, RiskBadgeComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { InrPipe } from '../../shared/pipes/pipes';

@Component({
  selector: 'app-scam-shield',
  imports: [RouterLink, DatePipe, MatIconModule, InrPipe, MetricCardComponent, RiskBadgeComponent, RiskRulesComponent,
    RiskDistributionComponent, PanicFreezeButtonComponent, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <section class="hero rise">
        <div class="hero-text">
          <span class="status"><span class="live"></span>Scam Shield is active on all your accounts</span>
          <h1>Protection that works<br><span class="grad">before the money leaves.</span></h1>
          <p>Every transfer is scored against your own habits and community scam reports in real time. Safe payments go straight through. Suspicious ones get a warning, a cooling-off pause, or are blocked outright.</p>
          <div class="row wrap"><a class="btn btn-primary" routerLink="/report-scam"><mat-icon>report</mat-icon>Report a scam account</a>
            <a class="btn" routerLink="/security"><mat-icon>verified_user</mat-icon>Security center</a></div>
        </div>
        <div class="shield-visual" aria-hidden="true">
          <div class="orbit o1"></div><div class="orbit o2"></div><div class="orbit o3"></div>
          <div class="core"><mat-icon class="filled">shield_lock</mat-icon></div>
          <span class="node n1"><mat-icon>person_add</mat-icon></span><span class="node n2"><mat-icon>trending_up</mat-icon></span>
          <span class="node n3"><mat-icon>bedtime</mat-icon></span><span class="node n4"><mat-icon>report</mat-icon></span>
        </div>
      </section>

      @if (loading()) {
        <app-skeleton [count]="2" [height]="120" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      } @else if (summary(); as s) {
        <section class="grid grid-4 stagger" aria-label="Your protection">
          <app-metric-card label="Transfers checked" [value]="s.totalAssessed" icon="fact_check" tone="accent" hint="Every transfer you've made" />
          <app-metric-card label="Holds active now" [value]="s.heldNow" icon="pause_circle" tone="violet" hint="Paused in cooling-off" />
          <app-metric-card label="Risky payments stopped" [value]="s.scamsPrevented" icon="gpp_good" tone="success" hint="Cancelled or blocked" />
          <app-metric-card label="Amount kept safe" [value]="(s.amountProtected | inr: 'whole')" icon="savings" tone="success" hint="Money that never left" />
        </section>

        @if (holds().length) {
          <section class="card held">
            <div class="card-head"><h2><mat-icon>pause_circle</mat-icon>Payments on hold</h2></div>
            @for (h of holds(); track h.id) {
              <a class="held-row" [routerLink]="['/transfers', h.referenceId]">
                <div class="grow"><strong>{{ h.amount | inr }} to <span class="mono">{{ h.receiverName }}</span></strong>
                  <span class="muted small">Releases at {{ h.holdUntil | date: 'h:mm a' }} · score {{ h.riskScore }}</span></div>
                <span class="btn btn-sm">Review<mat-icon>chevron_right</mat-icon></span>
              </a>
            }
          </section>
        }

        <section class="grid grid-2">
          <div class="card">
            <div class="card-head"><h2><mat-icon>donut_large</mat-icon>Your risk overview</h2><span class="muted small">{{ s.totalAssessed }} transfers</span></div>
            <app-risk-distribution [low]="s.lowCount" [medium]="s.mediumCount" [high]="s.highCount" />
            <div class="scale">
              <span class="eyebrow">How the score works</span>
              <div class="scale-bar"><span class="seg low" [style.flex]="policy()?.mediumThreshold ?? 30">0–{{ (policy()?.mediumThreshold ?? 30) - 1 }}</span>
                <span class="seg med" [style.flex]="(policy()?.highThreshold ?? 70) - (policy()?.mediumThreshold ?? 30)">{{ policy()?.mediumThreshold ?? 30 }}–{{ (policy()?.highThreshold ?? 70) - 1 }}</span>
                <span class="seg high" [style.flex]="100 - (policy()?.highThreshold ?? 70)">{{ policy()?.highThreshold ?? 70 }}+</span></div>
              <p class="muted small">Each warning sign adds points. Under {{ policy()?.mediumThreshold ?? 30 }} the payment goes through instantly; {{ policy()?.mediumThreshold ?? 30 }}–{{ (policy()?.highThreshold ?? 70) - 1 }} asks you to confirm;
                {{ policy()?.highThreshold ?? 70 }} or more pauses it for {{ policy()?.coolingOffMinutes ?? 30 }} minutes. Payments to confirmed scam accounts are blocked.</p>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h2><mat-icon>route</mat-icon>How Scam Shield works</h2></div>
            <ol class="how">
              <li><span class="n">1</span><div><b>Analyse your transfer</b><p>Who you're paying, how much, and when, compared with your last 90 days.</p></div></li>
              <li><span class="n">2</span><div><b>Evaluate fraud signals</b><p>Seven independent checks, including community reports and mule-account patterns.</p></div></li>
              <li><span class="n">3</span><div><b>Explain what looks unusual</b><p>Plain-language reasons, never a silent decline.</p></div></li>
              <li><span class="n">4</span><div><b>Allow, confirm, hold or block</b><p>Before a single rupee leaves your account.</p></div></li>
            </ol>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2><mat-icon>rule</mat-icon>The seven fraud signals</h2><span class="muted small">Points each signal adds to the score</span></div>
          <div class="rules-grid">
            @for (r of policy()?.rules ?? []; track r.code) {
              <div class="rule" [class.fired]="firedCodes().has(r.code)">
                <div class="rule-top"><span class="ric"><mat-icon>{{ iconFor(r.code) }}</mat-icon></span><span class="pts num">+{{ r.weight }}</span></div>
                <b>{{ r.name }}</b>
                <p>{{ r.description }}</p>
                <div class="wbar"><span [style.width.%]="r.weight"></span></div>
                <span class="code mono">{{ r.code }}</span>
                @if (firedCodes().has(r.code)) { <span class="chip warning fired-chip"><mat-icon>history</mat-icon>Fired on your recent transfers</span> }
              </div>
            }
          </div>
        </section>

        <section class="grid main-grid">
          <div class="card">
            <div class="card-head"><h2><mat-icon>history</mat-icon>Recent risk assessments</h2></div>
            @if (s.recentAssessments.length === 0) {
              <app-empty-state icon="shield" title="No transfers assessed yet" message="Your first payment will appear here with its Scam Shield score." />
            } @else {
              <ul class="assess">
                @for (a of s.recentAssessments; track a.referenceId) {
                  <li>
                    <button type="button" class="assess-row" (click)="toggle(a)" [attr.aria-expanded]="expanded() === a.referenceId">
                      <app-risk-badge [level]="a.level" [score]="a.score" />
                      <span class="grow"><b>{{ a.amount | inr }}</b> to <span class="mono">{{ a.receiverName }}</span>
                        <span class="faint small"> · {{ a.createdAt | date: 'd MMM, h:mm a' }}</span></span>
                      <span class="chip">{{ decisionLabel(a.decision) }}</span>
                      <mat-icon>{{ expanded() === a.referenceId ? 'expand_less' : 'expand_more' }}</mat-icon>
                    </button>
                    @if (expanded() === a.referenceId) { <div class="assess-body"><app-risk-rules [rules]="a.rules" /></div> }
                  </li>
                }
              </ul>
            }
          </div>
          <div class="stack" style="gap:18px">
            <app-panic-freeze-button variant="card" />
            <div class="card">
              <h3>Flagged accounts you've met</h3>
              <p class="big num">{{ s.flaggedReceiversEncountered }}</p>
              <p class="muted small">Payees whose accounts other customers had already reported when you tried to pay them.</p>
            </div>
          </div>
        </section>
      }
    </div>
  `,
  styles: [`
    .hero { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 24px; align-items: center; padding: 36px;
      border-radius: 30px; border: 1px solid rgba(52,211,153,.22); background: radial-gradient(70% 90% at 90% 20%, rgba(52,211,153,.16), transparent 60%), linear-gradient(160deg, #0f1c2c, #0a0f1c); }
    .hero-text { display: flex; flex-direction: column; gap: 16px; }
    .hero-text p { color: var(--text-2); max-width: 560px; }
    .status { display: inline-flex; align-items: center; gap: 10px; font-size: .82rem; font-weight: 600; color: var(--success); }
    .live { width: 9px; height: 9px; border-radius: 50%; background: var(--success); box-shadow: 0 0 0 0 rgba(52,211,153,.7); animation: live 1.8s infinite; }
    @keyframes live { 0% { box-shadow: 0 0 0 0 rgba(52,211,153,.6); } 100% { box-shadow: 0 0 0 12px rgba(52,211,153,0); } }
    .grad { background: linear-gradient(135deg, #34D399, #22D3EE); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .shield-visual { position: relative; height: 260px; display: grid; place-items: center; }
    .orbit { position: absolute; border-radius: 50%; border: 1px dashed rgba(52,211,153,.25); }
    .o1 { width: 120px; height: 120px; } .o2 { width: 190px; height: 190px; animation: spin 30s linear infinite; } .o3 { width: 260px; height: 260px; border-style: solid; border-color: rgba(34,211,238,.1); }
    .core { position: relative; display: grid; place-items: center; width: 92px; height: 92px; border-radius: 28px; background: linear-gradient(135deg, #34D399, #22D3EE); color: #032016; box-shadow: 0 0 60px rgba(52,211,153,.45); }
    .core .mat-icon { font-size: 46px; width: 46px; height: 46px; }
    .node { position: absolute; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--card-2); border: 1px solid var(--border-strong); color: var(--warning); }
    .node .mat-icon { width: 20px; height: 20px; font-size: 20px; }
    .n1 { top: 18px; left: 22%; } .n2 { top: 40%; right: 6%; } .n3 { bottom: 16px; left: 30%; } .n4 { top: 46%; left: 4%; color: var(--danger); }
    @keyframes spin { to { transform: rotate(360deg); } }
    .held-row { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--border); color: var(--text); text-decoration: none !important; }
    .held-row .grow { flex: 1; display: flex; flex-direction: column; }
    .scale { margin-top: 24px; display: flex; flex-direction: column; gap: 10px; }
    .scale-bar { display: flex; gap: 2px; border-radius: 10px; overflow: hidden; font-size: .74rem; font-weight: 700; }
    .seg { padding: 6px 8px; text-align: center; color: #0b1220; }
    .seg.low { background: var(--status-good); } .seg.med { background: var(--status-warning); } .seg.high { background: var(--status-critical); color: #fff; }
    .how { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .how li { display: flex; gap: 14px; padding: 12px 0; position: relative; }
    .how li:not(:last-child)::after { content: ''; position: absolute; left: 17px; top: 48px; bottom: -6px; width: 2px; background: linear-gradient(var(--accent), transparent); opacity: .35; }
    .n { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 12px; background: var(--accent-soft); color: var(--accent); font-weight: 800; flex-shrink: 0; }
    .how p { color: var(--muted); font-size: .86rem; }
    .rules-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
    .rule { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 16px; border-radius: 18px; background: var(--card-2); border: 1px solid var(--border); transition: border-color var(--t-fast), transform var(--t-fast); }
    .rule:hover { border-color: var(--border-strong); transform: translateY(-2px); }
    .rule.fired { border-color: rgba(251,191,36,.35); }
    .rule-top { display: flex; justify-content: space-between; align-items: center; }
    .ric { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; background: var(--warning-soft); color: var(--warning); }
    .pts { font-weight: 800; color: var(--warning); }
    .rule p { color: var(--muted); font-size: .84rem; flex: 1; }
    .wbar { height: 4px; border-radius: 2px; background: rgba(255,255,255,.06); overflow: hidden; }
    .wbar span { display: block; height: 100%; background: linear-gradient(90deg, var(--warning), var(--danger)); }
    .code { font-size: .7rem; color: var(--faint); }
    .fired-chip { align-self: flex-start; }
    .main-grid { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); }
    .assess { list-style: none; margin: 0; padding: 0; }
    .assess li { border-top: 1px solid var(--border); }
    .assess-row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 4px; background: none; border: 0; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .assess-row .grow { flex: 1; min-width: 0; }
    .assess-body { padding: 0 4px 14px; }
    .big { font-size: 2.2rem; font-weight: 800; letter-spacing: -.03em; margin: 6px 0; }
    @media (max-width: 1100px) { .main-grid { grid-template-columns: 1fr; } }
    @media (max-width: 860px) { .hero { grid-template-columns: 1fr; padding: 24px; } .shield-visual { display: none; } }
  `],
})
export class ScamShieldComponent implements OnInit {
  private readonly scamShield = inject(ScamShieldService);
  private readonly transfers = inject(TransferService);

  protected readonly summary = signal<ScamShieldSummary | null>(null);
  protected readonly policy = signal<RiskPolicy | null>(null);
  protected readonly holds = signal<HeldTransfer[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly expanded = signal<string | null>(null);
  protected readonly firedCodes = computed(() => new Set(this.summary()?.recentAssessments.flatMap(a => a.rules.map(r => r.code)) ?? []));

  ngOnInit(): void {
    forkJoin({ summary: this.scamShield.summary(), policy: this.scamShield.policy(), holds: this.transfers.activeHolds() }).subscribe({
      next: r => { this.summary.set(r.summary); this.policy.set(r.policy); this.holds.set(r.holds); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected toggle(a: RiskAssessmentSummary): void { this.expanded.set(this.expanded() === a.referenceId ? null : a.referenceId); }

  protected decisionLabel(d: string): string {
    return ({ ALLOWED: 'Sent', PENDING_CONFIRMATION: 'Awaiting you', CONFIRMED_BY_USER: 'Confirmed by you', HELD: 'Held', CANCELLED_BY_USER: 'Cancelled by you',
      BLOCKED: 'Blocked', EXPIRED: 'Expired' } as Record<string, string>)[d] ?? d;
  }

  protected iconFor(code: string): string {
    return ({ NEW_PAYEE: 'person_add', AMOUNT_SPIKE: 'trending_up', VELOCITY: 'speed', ODD_HOURS: 'bedtime', BALANCE_DRAIN: 'account_balance_wallet',
      RECENT_SECURITY_CHANGE: 'key', FLAGGED_RECEIVER: 'report' } as Record<string, string>)[code] ?? 'flag';
  }
}
