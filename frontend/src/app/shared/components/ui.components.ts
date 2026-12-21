import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RiskLevel, TransactionStatus } from '../../core/models/api.models';

/** The SecureBank mark: a shield with a check, plus the wordmark. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="logo" [class.compact]="compact()">
      <svg viewBox="0 0 32 32" aria-hidden="true" [attr.width]="size()" [attr.height]="size()">
        <defs><linearGradient id="sbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#3B82F6"/></linearGradient></defs>
        <path d="M16 2 4 7v8c0 7.7 5.1 13.4 12 15 6.9-1.6 12-7.3 12-15V7L16 2Z" fill="url(#sbg)"/>
        <path d="m11 16 3.5 3.5L21.5 12" fill="none" stroke="#080B12" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      @if (!compact()) { <span class="word">Secure<b>Bank</b></span> }
    </span>
  `,
  styles: [`
    .logo { display: inline-flex; align-items: center; gap: 10px; }
    .word { font-weight: 700; font-size: 1.12rem; letter-spacing: -0.03em; color: var(--text); }
    .word b { font-weight: 800; background: linear-gradient(135deg, #22D3EE, #3B82F6); -webkit-background-clip: text; background-clip: text; color: transparent; }
  `],
})
export class LogoComponent {
  readonly compact = input(false);
  readonly size = input(30);
}

/** LOW / MEDIUM / HIGH with icon + label, so risk is never communicated by colour alone. */
@Component({
  selector: 'app-risk-badge',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (level(); as l) {
      <span class="chip" [class.success]="l === 'LOW'" [class.warning]="l === 'MEDIUM'" [class.danger]="l === 'HIGH'">
        <mat-icon class="filled">{{ icon() }}</mat-icon>
        {{ label() }}@if (score() !== null && score() !== undefined) { <span class="num">· {{ score() }}</span> }
      </span>
    }
  `,
})
export class RiskBadgeComponent {
  readonly level = input<RiskLevel | null | undefined>();
  readonly score = input<number | null | undefined>();
  protected readonly icon = computed(() => ({ LOW: 'verified_user', MEDIUM: 'warning', HIGH: 'gpp_maybe' })[this.level() ?? 'LOW']);
  protected readonly label = computed(() => ({ LOW: 'Low risk', MEDIUM: 'Medium risk', HIGH: 'High risk' })[this.level() ?? 'LOW']);
}

@Component({
  selector: 'app-tx-status',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="chip" [class]="'chip ' + tone()"><mat-icon>{{ icon() }}</mat-icon>{{ label() }}</span>
  `,
})
export class TxStatusComponent {
  readonly status = input.required<TransactionStatus>();
  private readonly meta = computed(() => ({
    SUCCESS: ['success', 'check_circle', 'Completed'],
    PENDING: ['warning', 'hourglass_top', 'Awaiting confirmation'],
    HELD: ['accent', 'pause_circle', 'On hold'],
    CANCELLED: ['', 'block', 'Cancelled'],
    FAILED: ['danger', 'error', 'Failed'],
  } as Record<TransactionStatus, [string, string, string]>)[this.status()]);
  protected readonly tone = computed(() => this.meta()[0]);
  protected readonly icon = computed(() => this.meta()[1]);
  protected readonly label = computed(() => this.meta()[2]);
}

/** A KPI tile: label, headline value, optional hint and icon. */
@Component({
  selector: 'app-metric-card',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="metric" [class]="'metric tone-' + tone()">
      <div class="top">
        <span class="label">{{ label() }}</span>
        @if (icon()) { <span class="ic"><mat-icon>{{ icon() }}</mat-icon></span> }
      </div>
      <div class="value num">{{ value() }}</div>
      @if (hint()) { <div class="hint">{{ hint() }}</div> }
    </div>
  `,
  styles: [`
    .metric { background: var(--card); border: 1px solid var(--border); border-radius: var(--r-xl); padding: 20px; height: 100%;
      display: flex; flex-direction: column; gap: 8px; position: relative; overflow: hidden; transition: border-color var(--t-med), transform var(--t-med) var(--ease); }
    .metric:hover { border-color: var(--border-strong); transform: translateY(-2px); }
    .metric::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 2px; background: var(--tone); opacity: .8; }
    .top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .label { font-size: .8rem; color: var(--muted); font-weight: 600; }
    .ic { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: color-mix(in srgb, var(--tone) 14%, transparent); color: var(--tone); }
    .ic .mat-icon { width: 20px; height: 20px; font-size: 20px; }
    .value { font-size: clamp(1.35rem, 1.1rem + .8vw, 1.75rem); font-weight: 750; letter-spacing: -.03em; }
    .hint { font-size: .78rem; color: var(--faint); }
    .tone-accent { --tone: var(--accent); } .tone-success { --tone: var(--success); } .tone-warning { --tone: var(--warning); }
    .tone-danger { --tone: var(--danger); } .tone-violet { --tone: var(--violet); } .tone-neutral { --tone: var(--muted); }
  `],
})
export class MetricCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>();
  readonly icon = input<string>();
  readonly tone = input<'accent' | 'success' | 'warning' | 'danger' | 'violet' | 'neutral'>('accent');
}

@Component({
  selector: 'app-empty-state',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty">
      <span class="ic"><mat-icon>{{ icon() }}</mat-icon></span>
      <h3>{{ title() }}</h3>
      @if (message()) { <p>{{ message() }}</p> }
      <ng-content />
    </div>
  `,
  styles: [`
    .empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 40px 16px; }
    .ic { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 18px; background: var(--card-2); color: var(--muted); border: 1px solid var(--border); }
    p { color: var(--muted); max-width: 420px; font-size: .92rem; }
  `],
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly message = input<string>();
}

@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" aria-hidden="true">
      @for (r of rows(); track $index) { <div class="skeleton" [style.height.px]="height()"></div> }
    </div>
    <span class="sr-only" role="status">Loading…</span>
  `,
})
export class SkeletonComponent {
  readonly count = input(3);
  readonly height = input(56);
  protected readonly rows = computed(() => Array.from({ length: this.count() }));
}
