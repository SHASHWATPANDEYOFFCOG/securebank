import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { FraudStats } from '../../core/models/api.models';
import { FraudMonitoringService } from '../../core/services/admin.service';
import { SCAM_CATEGORY_LABELS, apiErrorMessage } from '../../core/utils/api-utils';
import { ChartSeries, GroupedBarChartComponent, HBarChartComponent, HBarItem, RiskDistributionComponent } from '../../shared/charts/charts';
import { MetricCardComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { formatInr } from '../../shared/pipes/pipes';
import { FlagsTableComponent, HeldTransfersTableComponent } from './fraud-tables';

@Component({
  selector: 'app-fraud-dashboard',
  imports: [RouterLink, MatIconModule, MetricCardComponent, SkeletonComponent, RiskDistributionComponent, HBarChartComponent, GroupedBarChartComponent,
    HeldTransfersTableComponent, FlagsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><span class="eyebrow live"><span class="dot"></span>Fraud command center</span><h1>Fraud monitoring</h1>
          <p>Scam Shield decisions across every customer, and the queues that need a human.</p></div>
        <button type="button" class="btn" (click)="reload()"><mat-icon>refresh</mat-icon>Refresh</button>
      </header>

      @if (error()) { <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }
      @if (!stats() && !error()) { <app-skeleton [count]="2" [height]="120" /> }

      @if (stats(); as s) {
        <section class="protected rise">
          <div><span class="eyebrow">Amount protected by Scam Shield</span><div class="amt num">{{ protectedAmount() }}</div>
            <p class="muted">Money that never left customers' accounts: payments they cancelled during a warning or hold, and payments the bank blocked.</p></div>
          <div class="pstats">
            <div><span class="v num">{{ s.scamsPrevented }}</span><span class="k">Scams prevented</span></div>
            <div><span class="v num">{{ s.scamsPreventedToday }}</span><span class="k">Prevented today</span></div>
            <div><span class="v num">{{ s.assessedLast30Days }}</span><span class="k">Assessed · 30d</span></div>
          </div>
        </section>

        <section class="grid grid-5 stagger">
          <app-metric-card label="Transfers held today" [value]="s.heldToday" icon="pause_circle" tone="accent" [hint]="s.heldNow + ' in cooling-off now'" />
          <app-metric-card label="Scams prevented" [value]="s.scamsPrevented" icon="gpp_good" tone="success" hint="Cancelled by customers or blocked" />
          <app-metric-card label="Amount protected" [value]="protectedAmount()" icon="savings" tone="success" />
          <app-metric-card label="Open fraud flags" [value]="s.openFlags" icon="flag" tone="warning" [hint]="s.communityFlags + ' community · ' + s.suspectedMules + ' mule'" />
          <app-metric-card label="Suspected mules" [value]="s.suspectedMules" icon="hub" tone="violet" hint="Fan-in / fast-out pattern" />
        </section>

        <section class="grid grid-2">
          <div class="card">
            <div class="card-head"><h2><mat-icon>donut_large</mat-icon>Risk distribution</h2><span class="muted small">Last 30 days</span></div>
            <app-risk-distribution [low]="s.riskDistribution['LOW']" [medium]="s.riskDistribution['MEDIUM']" [high]="s.riskDistribution['HIGH']" />
          </div>
          <div class="card">
            <div class="card-head"><h2><mat-icon>leaderboard</mat-icon>Top triggered rules</h2><span class="muted small">Last 30 days</span></div>
            <app-hbar-chart [items]="ruleItems()" ariaLabel="Most frequently triggered fraud rules" emptyText="No rules have fired yet." />
          </div>
          <div class="card">
            <div class="card-head"><h2><mat-icon>bar_chart</mat-icon>Held transfer trend</h2><span class="muted small">Last 7 days</span></div>
            <app-grouped-bar-chart [labels]="trendLabels()" [series]="trendSeries()" format="count" [height]="230" ariaLabel="Held and cancelled transfers per day" />
          </div>
          <div class="card">
            <div class="card-head"><h2><mat-icon>groups</mat-icon>Community scam reports</h2><span class="muted small">By category</span></div>
            <app-hbar-chart [items]="categoryItems()" color="var(--series-2)" ariaLabel="Scam reports by category" emptyText="No reports yet." />
          </div>
        </section>
      }

      <section class="card flush">
        <div class="card-head pad"><h2><mat-icon>pause_circle</mat-icon>Held transfers</h2><a routerLink="/admin/held-transfers" class="small">All held transfers</a></div>
        <app-held-transfers-table status="HELD" [size]="5" (changed)="reload()" />
      </section>

      <section class="card flush">
        <div class="card-head pad"><h2><mat-icon>flag</mat-icon>Flagged accounts awaiting review</h2><a routerLink="/admin/mule-detection" class="small">Mule detection</a></div>
        <app-flags-table status="OPEN" [size]="5" (changed)="reload()" />
      </section>
    </div>
  `,
  styles: [`
    .live { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); }
    .live .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: pulse 1.6s infinite; }
    .protected { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 20px; align-items: center; padding: 28px; border-radius: 26px;
      border: 1px solid rgba(52,211,153,.25); background: radial-gradient(70% 120% at 0% 0%, rgba(52,211,153,.16), transparent 60%), linear-gradient(160deg, #0f1c2c, #0a0f1c); }
    .amt { font-size: clamp(2.2rem, 1.4rem + 2.6vw, 3.4rem); font-weight: 800; letter-spacing: -.045em; color: var(--success); line-height: 1.1; margin: 4px 0 8px; }
    .pstats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .pstats div { display: flex; flex-direction: column; padding: 14px; border-radius: 16px; background: rgba(8,11,18,.55); border: 1px solid var(--border); }
    .v { font-size: 1.5rem; font-weight: 800; } .k { font-size: .74rem; color: var(--muted); }
    .pad { padding: 22px 24px 0; }
    @media (max-width: 900px) { .protected { grid-template-columns: 1fr; } }
  `],
})
export class FraudDashboardComponent implements OnInit {
  private readonly fraud = inject(FraudMonitoringService);
  private readonly heldTable = viewChild(HeldTransfersTableComponent);
  private readonly flagsTable = viewChild(FlagsTableComponent);

  protected readonly stats = signal<FraudStats | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly protectedAmount = computed(() => formatInr(this.stats()?.amountProtected ?? 0, 'whole'));
  protected readonly ruleItems = computed<HBarItem[]>(() => (this.stats()?.topRules ?? []).map(r => ({ label: r.name, value: r.count, hint: r.code })));
  protected readonly categoryItems = computed<HBarItem[]>(() =>
    (this.stats()?.reportsByCategory ?? []).map(c => ({ label: SCAM_CATEGORY_LABELS[c.category] ?? c.category, value: c.count })).sort((a, b) => b.value - a.value));
  protected readonly trendLabels = computed(() => (this.stats()?.holdTrend ?? []).map(d => d.label));
  protected readonly trendSeries = computed<ChartSeries[]>(() => {
    const t = this.stats()?.holdTrend ?? [];
    return [
      { name: 'Held', color: 'var(--series-1)', values: t.map(d => d.held) },
      { name: 'Cancelled / rejected', color: 'var(--series-2)', values: t.map(d => d.cancelled) },
    ];
  });

  ngOnInit(): void { this.loadStats(); }

  protected reload(): void {
    this.loadStats();
    this.heldTable()?.load();
    this.flagsTable()?.load();
  }

  private loadStats(): void {
    this.fraud.stats().subscribe({ next: s => this.stats.set(s), error: err => this.error.set(apiErrorMessage(err)) });
  }
}
