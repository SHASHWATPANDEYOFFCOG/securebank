import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { formatInr } from '../pipes/pipes';

export interface ChartSeries { name: string; color: string; values: number[]; }
type ValueFormat = 'inr' | 'count';

function fmt(value: number, format: ValueFormat, compact = false): string {
  return format === 'inr' ? formatInr(value, compact ? 'compact' : 'whole') : value.toLocaleString('en-IN');
}

/** "Nice" axis maximum and ticks (1, 2, 2.5, 5 × 10ⁿ). */
function niceTicks(max: number, count = 4, integer = false): number[] {
  if (max <= 0) return [0, 1];
  const raw = integer ? Math.max(1, max / count) : max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const steps = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = steps.map(m => m * mag).find(s => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/**
 * Grouped vertical bars on one axis (e.g. money in vs money out per month).
 * Thin bars with rounded data-ends, a 2px gap inside each group, a recessive grid, a legend above,
 * a hover tooltip per group, and a table view for screen readers and anyone who prefers numbers.
 */
@Component({
  selector: 'app-grouped-bar-chart',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart">
      <div class="chart-top">
        <ul class="legend" aria-label="Legend">
          @for (s of series(); track s.name) { <li><span class="sw" [style.background]="s.color"></span>{{ s.name }}</li> }
        </ul>
        <button type="button" class="btn btn-ghost btn-sm" (click)="showTable.set(!showTable())" [attr.aria-pressed]="showTable()">
          <mat-icon>{{ showTable() ? 'bar_chart' : 'table_rows' }}</mat-icon>{{ showTable() ? 'Chart' : 'Table' }}
        </button>
      </div>

      @if (!showTable()) {
        <div class="plot" (mouseleave)="hover.set(null)">
          <svg [attr.viewBox]="'0 0 ' + width() + ' ' + height()" preserveAspectRatio="xMidYMid meet" role="img" [attr.aria-label]="ariaLabel()">
            @for (t of ticks(); track t) {
              <line class="grid" [attr.x1]="padL" [attr.x2]="width() - padR" [attr.y1]="y(t)" [attr.y2]="y(t)" />
              <text class="axis" [attr.x]="padL - 8" [attr.y]="y(t) + 4" text-anchor="end">{{ fmtAxis(t) }}</text>
            }
            @for (label of labels(); track $index; let i = $index) {
              <g>
                @if (hover() === i) { <rect class="hl" [attr.x]="groupX(i)" [attr.y]="padT" [attr.width]="groupW()" [attr.height]="plotH()" rx="8" /> }
                @for (s of series(); track s.name; let j = $index) {
                  <path [attr.d]="barPath(i, j, s.values[i])" [attr.fill]="s.color" class="bar" [class.dim]="hover() !== null && hover() !== i" />
                }
                <text class="axis x" [attr.x]="groupX(i) + groupW() / 2" [attr.y]="height() - 6" text-anchor="middle">{{ label }}</text>
                <rect class="hit" [attr.x]="groupX(i)" [attr.y]="padT" [attr.width]="groupW()" [attr.height]="plotH()"
                      (mouseenter)="hover.set(i)" (focus)="hover.set(i)" (blur)="hover.set(null)" tabindex="0"
                      [attr.aria-label]="tooltipText(i)" />
              </g>
            }
          </svg>
          @if (hover() !== null) {
            <div class="tip" [style.left.px]="tipX()" role="status">
              <strong>{{ labels()[hover()!] }}</strong>
              @for (s of series(); track s.name) {
                <div class="tip-row"><span class="sw" [style.background]="s.color"></span><span>{{ s.name }}</span><b class="num">{{ fmtFull(s.values[hover()!]) }}</b></div>
              }
            </div>
          }
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th scope="col">Period</th>@for (s of series(); track s.name) { <th scope="col" class="r">{{ s.name }}</th> }</tr></thead>
            <tbody>
              @for (label of labels(); track $index; let i = $index) {
                <tr><th scope="row">{{ label }}</th>@for (s of series(); track s.name) { <td class="r num">{{ fmtFull(s.values[i]) }}</td> }</tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .chart-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
    .legend { display: flex; gap: 16px; list-style: none; margin: 0; padding: 0; font-size: .82rem; color: var(--text-2); }
    .legend li { display: inline-flex; align-items: center; gap: 8px; }
    .sw { width: 10px; height: 10px; border-radius: 3px; display: inline-block; flex-shrink: 0; }
    .plot { position: relative; }
    svg { display: block; width: 100%; height: auto; overflow: visible; }
    .grid { stroke: rgba(255,255,255,.06); }
    .axis { fill: var(--faint); font-size: 11px; font-family: var(--font); }
    .bar { transition: opacity var(--t-fast); }
    .bar.dim { opacity: .45; }
    .hl { fill: rgba(255,255,255,.035); }
    .hit { fill: transparent; cursor: pointer; outline: none; }
    .tip { position: absolute; top: 0; transform: translateX(-50%); pointer-events: none; min-width: 170px; padding: 10px 12px; border-radius: 12px;
      background: var(--card-3); border: 1px solid var(--border-strong); box-shadow: var(--shadow-2); font-size: .8rem; display: flex; flex-direction: column; gap: 6px; z-index: 2; }
    .tip-row { display: flex; align-items: center; gap: 8px; color: var(--text-2); }
    .tip-row b { margin-left: auto; color: var(--text); }
    .data-table { width: 100%; border-collapse: collapse; font-size: .86rem; }
    .data-table th, .data-table td { padding: 8px 10px; border-bottom: 1px solid var(--border); text-align: left; }
    .data-table thead th { color: var(--muted); font-size: .72rem; text-transform: uppercase; letter-spacing: .08em; }
    .data-table .r { text-align: right; }
  `],
})
export class GroupedBarChartComponent implements OnInit {
  readonly labels = input.required<string[]>();
  readonly series = input.required<ChartSeries[]>();
  readonly format = input<ValueFormat>('inr');
  readonly height = input(260);
  readonly ariaLabel = input('Bar chart');

  protected readonly padL = 64;
  protected readonly padR = 8;
  protected readonly padT = 12;
  private readonly padB = 28;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly width = signal(600);
  protected readonly hover = signal<number | null>(null);
  protected readonly showTable = signal(false);

  private readonly max = computed(() => Math.max(0, ...this.series().flatMap(s => s.values)));
  protected readonly ticks = computed(() => niceTicks(this.max(), 4, this.format() === 'count'));
  private readonly top = computed(() => this.ticks()[this.ticks().length - 1] || 1);
  protected readonly plotH = computed(() => this.height() - this.padT - this.padB);
  protected readonly groupW = computed(() => (this.width() - this.padL - this.padR) / Math.max(1, this.labels().length));
  protected readonly tipX = computed(() => {
    const i = this.hover() ?? 0;
    const x = this.groupX(i) + this.groupW() / 2;
    return Math.min(Math.max(x, 95), this.width() - 95);
  });

  ngOnInit(): void {
    const el = this.host.nativeElement;
    const observer = new ResizeObserver(entries => {
      const w = Math.floor(entries[0].contentRect.width);
      if (w > 0 && Math.abs(w - this.width()) > 1) this.width.set(w);
    });
    observer.observe(el);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  protected y(value: number): number {
    return this.padT + this.plotH() - (value / this.top()) * this.plotH();
  }

  protected groupX(i: number): number {
    return this.padL + i * this.groupW();
  }

  /** A bar anchored to the baseline with only its top corners rounded (4px). */
  protected barPath(i: number, j: number, value: number): string {
    const n = this.series().length;
    const inner = Math.min(this.groupW() * 0.62, n * 26);
    const gap = 2;
    const barW = (inner - gap * (n - 1)) / n;
    const x = this.groupX(i) + (this.groupW() - inner) / 2 + j * (barW + gap);
    const base = this.y(0);
    const h = Math.max(value > 0 ? 2 : 0, base - this.y(value));
    const r = Math.min(4, barW / 2, h);
    const top = base - h;
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${base} Z`;
  }

  protected fmtAxis(v: number): string { return fmt(v, this.format(), true); }
  protected fmtFull(v: number): string { return fmt(v, this.format()); }
  protected tooltipText(i: number): string {
    return `${this.labels()[i]}: ` + this.series().map(s => `${s.name} ${this.fmtFull(s.values[i])}`).join(', ');
  }
}

export interface HBarItem { label: string; value: number; hint?: string; }

/** Ranked horizontal bars with direct value labels: one series, so no legend. */
@Component({
  selector: 'app-hbar-chart',
  imports: [MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length === 0) {
      <p class="muted small">{{ emptyText() }}</p>
    } @else {
      <ul class="hbars" [attr.aria-label]="ariaLabel()">
        @for (item of items(); track item.label) {
          <li [matTooltip]="item.hint ?? ''" [matTooltipDisabled]="!item.hint">
            <div class="row"><span class="lbl ellipsis">{{ item.label }}</span><span class="val num">{{ item.value.toLocaleString('en-IN') }}</span></div>
            <div class="track"><span class="fill" [style.width.%]="(item.value / max()) * 100" [style.background]="color()"></span></div>
          </li>
        }
      </ul>
    }
  `,
  styles: [`
    .hbars { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
    .row { display: flex; justify-content: space-between; gap: 12px; font-size: .86rem; margin-bottom: 6px; }
    .lbl { color: var(--text-2); }
    .val { font-weight: 700; color: var(--text); }
    .track { height: 8px; border-radius: 4px; background: rgba(255,255,255,.05); overflow: hidden; }
    .fill { display: block; height: 100%; border-radius: 0 4px 4px 0; transition: width 700ms var(--ease); }
  `],
})
export class HBarChartComponent {
  readonly items = input.required<HBarItem[]>();
  readonly color = input('var(--series-1)');
  readonly ariaLabel = input('Bar chart');
  readonly emptyText = input('No data yet.');
  protected readonly max = computed(() => Math.max(1, ...this.items().map(i => i.value)));
}

/** LOW / MEDIUM / HIGH share of assessments as one segmented bar, labelled with icon + text + count. */
@Component({
  selector: 'app-risk-distribution',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dist">
      <div class="bar" role="img" [attr.aria-label]="aria()">
        @for (seg of segments(); track seg.key) {
          @if (seg.count > 0) { <span [style.flex-grow]="seg.count" [style.background]="seg.color" [title]="seg.label + ': ' + seg.count"></span> }
        }
        @if (total() === 0) { <span class="empty"></span> }
      </div>
      <ul class="keys">
        @for (seg of segments(); track seg.key) {
          <li>
            <mat-icon [style.color]="seg.color" class="filled">{{ seg.icon }}</mat-icon>
            <div><span class="k">{{ seg.label }}</span><span class="v num">{{ seg.count }}<em>{{ pct(seg.count) }}</em></span><span class="d">{{ seg.desc }}</span></div>
          </li>
        }
      </ul>
    </div>
  `,
  styles: [`
    .bar { display: flex; gap: 2px; height: 14px; border-radius: 7px; overflow: hidden; background: rgba(255,255,255,.05); }
    .bar span { min-width: 4px; transition: flex-grow 700ms var(--ease); }
    .bar span:first-child { border-radius: 7px 0 0 7px; } .bar span:last-child { border-radius: 0 7px 7px 0; }
    .bar .empty { flex: 1; background: transparent; }
    .keys { list-style: none; margin: 18px 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px; }
    .keys li { display: flex; gap: 10px; align-items: flex-start; }
    .keys div { display: flex; flex-direction: column; min-width: 0; }
    .k { font-size: .78rem; color: var(--muted); font-weight: 600; }
    .v { font-size: 1.3rem; font-weight: 750; letter-spacing: -.02em; }
    .v em { font-style: normal; font-size: .78rem; color: var(--faint); margin-left: 6px; font-weight: 600; }
    .d { font-size: .76rem; color: var(--faint); }
    @media (max-width: 560px) { .keys { grid-template-columns: 1fr; } }
  `],
})
export class RiskDistributionComponent {
  readonly low = input(0);
  readonly medium = input(0);
  readonly high = input(0);

  protected readonly total = computed(() => this.low() + this.medium() + this.high());
  protected readonly segments = computed(() => [
    { key: 'LOW', label: 'Low risk', count: this.low(), color: 'var(--status-good)', icon: 'verified_user', desc: 'Sent instantly' },
    { key: 'MEDIUM', label: 'Medium risk', count: this.medium(), color: 'var(--status-warning)', icon: 'warning', desc: 'Warned & confirmed' },
    { key: 'HIGH', label: 'High risk', count: this.high(), color: 'var(--status-critical)', icon: 'gpp_maybe', desc: 'Held or blocked' },
  ]);
  protected readonly aria = computed(() =>
    `Risk distribution: ${this.low()} low, ${this.medium()} medium, ${this.high()} high`);

  protected pct(count: number): string {
    return this.total() === 0 ? '' : `${Math.round((count / this.total()) * 100)}%`;
  }
}
