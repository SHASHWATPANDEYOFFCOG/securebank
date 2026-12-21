import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RiskLevel, TriggeredRule } from '../../core/models/api.models';

/**
 * 0-100 risk gauge. The arc is split into the three Scam Shield bands (LOW < 30, MEDIUM 30-69, HIGH ≥ 70)
 * and the needle animates to the score the backend returned.
 */
@Component({
  selector: 'app-risk-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="meter" [style.width.px]="size()" role="img"
            [attr.aria-label]="'Risk score ' + score() + ' out of 100, ' + levelLabel()">
      <svg [attr.viewBox]="'0 0 200 118'" aria-hidden="true">
        <path d="M 20 100 A 80 80 0 0 1 180 100" class="track" />
        <path [attr.d]="arc(0, medium())" class="band low" />
        <path [attr.d]="arc(medium(), high())" class="band medium" />
        <path [attr.d]="arc(high(), 100)" class="band high" />
        <path d="M 20 100 A 80 80 0 0 1 180 100" class="progress" [attr.stroke]="color()"
              pathLength="100" [attr.stroke-dasharray]="score() + ' 100'" />
      </svg>
      <figcaption>
        <span class="score num" [style.color]="color()">{{ score() }}</span>
        <span class="lvl">{{ levelLabel() }}</span>
      </figcaption>
    </figure>
  `,
  styles: [`
    .meter { position: relative; margin: 0; }
    svg { width: 100%; display: block; overflow: visible; }
    .track { fill: none; stroke: rgba(255,255,255,.06); stroke-width: 16; stroke-linecap: round; }
    .band { fill: none; stroke-width: 4; opacity: .55; }
    .band.low { stroke: var(--status-good); } .band.medium { stroke: var(--status-warning); } .band.high { stroke: var(--status-critical); }
    .progress { fill: none; stroke-width: 12; stroke-linecap: round; transform: translateY(0); transition: stroke-dasharray 900ms var(--ease); }
    figcaption { position: absolute; left: 0; right: 0; bottom: 4px; display: flex; flex-direction: column; align-items: center; }
    .score { font-size: 2.2rem; font-weight: 800; letter-spacing: -.04em; line-height: 1; }
    .lvl { font-size: .72rem; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); font-weight: 700; margin-top: 4px; }
  `],
})
export class RiskMeterComponent implements OnInit {
  readonly target = input.required<number>({ alias: 'score' });
  readonly level = input<RiskLevel>();
  readonly size = input(220);
  readonly medium = input(30);
  readonly high = input(70);

  private readonly animated = signal(0);
  protected readonly score = computed(() => Math.round(this.animated()));
  protected readonly resolvedLevel = computed<RiskLevel>(() => this.level()
    ?? (this.target() >= this.high() ? 'HIGH' : this.target() >= this.medium() ? 'MEDIUM' : 'LOW'));
  protected readonly color = computed(() => ({ LOW: 'var(--success)', MEDIUM: 'var(--warning)', HIGH: 'var(--danger)' })[this.resolvedLevel()]);
  protected readonly levelLabel = computed(() => ({ LOW: 'Low risk', MEDIUM: 'Medium risk', HIGH: 'High risk' })[this.resolvedLevel()]);

  ngOnInit(): void {
    // Defer one frame so the CSS transition animates from 0 to the real score.
    requestAnimationFrame(() => this.animated.set(Math.max(0, Math.min(100, this.target()))));
  }

  protected arc(from: number, to: number): string {
    const point = (v: number) => {
      const a = Math.PI - (v / 100) * Math.PI;
      return `${100 + 80 * Math.cos(a)} ${100 - 80 * Math.sin(a)}`;
    };
    return `M ${point(from)} A 80 80 0 0 1 ${point(to)}`;
  }
}

/** The fraud signals that fired, each with its contribution and plain-language reason. */
@Component({
  selector: 'app-risk-rules',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rules().length === 0) {
      <p class="muted small">No warning signs were found for this payment.</p>
    } @else {
      <ul class="rules">
        @for (rule of rules(); track rule.code) {
          <li>
            <span class="ic" [class.severe]="rule.score >= 35"><mat-icon>{{ iconFor(rule.code) }}</mat-icon></span>
            <div class="body">
              <div class="row">
                <strong>{{ rule.name }}</strong>
                <span class="pts num">+{{ rule.score }}</span>
              </div>
              <p>{{ rule.reason }}</p>
              <div class="bar"><span [style.width.%]="rule.score"></span></div>
            </div>
          </li>
        }
      </ul>
    }
  `,
  styles: [`
    .rules { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    li { display: flex; gap: 12px; padding: 12px 14px; border-radius: 14px; background: rgba(8,11,18,.5); border: 1px solid var(--border); animation: rise 380ms var(--ease) both; }
    li:nth-child(2) { animation-delay: 60ms; } li:nth-child(3) { animation-delay: 120ms; } li:nth-child(4) { animation-delay: 180ms; } li:nth-child(5) { animation-delay: 240ms; }
    .ic { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0; background: var(--warning-soft); color: var(--warning); }
    .ic.severe { background: var(--danger-soft); color: var(--danger); }
    .ic .mat-icon { width: 19px; height: 19px; font-size: 19px; }
    .body { flex: 1; min-width: 0; }
    .row { display: flex; justify-content: space-between; gap: 8px; }
    strong { font-size: .9rem; }
    .pts { font-size: .8rem; font-weight: 700; color: var(--warning); }
    p { color: var(--text-2); font-size: .88rem; margin-top: 2px; }
    .bar { height: 4px; border-radius: 4px; background: rgba(255,255,255,.06); margin-top: 8px; overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--warning), var(--danger)); }
  `],
})
export class RiskRulesComponent {
  readonly rules = input<TriggeredRule[]>([]);

  protected iconFor(code: string): string {
    return ({
      NEW_PAYEE: 'person_add', AMOUNT_SPIKE: 'trending_up', VELOCITY: 'speed', ODD_HOURS: 'bedtime',
      BALANCE_DRAIN: 'account_balance_wallet', RECENT_SECURITY_CHANGE: 'key', FLAGGED_RECEIVER: 'report',
      CONFIRMED_MULE: 'dangerous',
    } as Record<string, string>)[code] ?? 'flag';
  }
}

/** Live countdown ring to a deadline. Emits {@code expired} once when it reaches zero. */
@Component({
  selector: 'app-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ring" [style.width.px]="size()" [style.height.px]="size()" role="timer" aria-live="off"
         [attr.aria-label]="'Time remaining ' + label()">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" class="bg" />
        <circle cx="60" cy="60" r="52" class="fg" pathLength="100" [attr.stroke-dasharray]="(fraction() * 100) + ' 100'" />
      </svg>
      <div class="center">
        <span class="time num">{{ label() }}</span>
        <span class="cap">remaining</span>
      </div>
    </div>
  `,
  styles: [`
    .ring { position: relative; }
    svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    circle { fill: none; stroke-width: 7; }
    .bg { stroke: rgba(255,255,255,.07); }
    .fg { stroke: var(--accent); stroke-linecap: round; transition: stroke-dasharray 1s linear; filter: drop-shadow(0 0 6px var(--accent-glow)); }
    .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .time { font-size: 1.9rem; font-weight: 800; letter-spacing: -.03em; }
    .cap { font-size: .7rem; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
  `],
})
export class CountdownComponent implements OnInit {
  readonly until = input.required<string>();
  readonly totalMinutes = input(30);
  readonly size = input(180);
  readonly expired = output<void>();

  private readonly now = signal(Date.now());
  private fired = false;
  private readonly destroyRef = inject(DestroyRef);

  private readonly remainingMs = computed(() => Math.max(0, new Date(this.until()).getTime() - this.now()));
  protected readonly fraction = computed(() => Math.min(1, this.remainingMs() / (this.totalMinutes() * 60_000)));
  protected readonly label = computed(() => {
    const total = Math.ceil(this.remainingMs() / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  });

  ngOnInit(): void {
    const id = setInterval(() => {
      this.now.set(Date.now());
      if (this.remainingMs() === 0 && !this.fired) {
        this.fired = true;
        this.expired.emit();
      }
    }, 1000);
    this.destroyRef.onDestroy(() => clearInterval(id));
  }
}
