import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Subject, debounceTime } from 'rxjs';
import { FlagStatus, HoldStatus, MuleDetectionResult, Page, ScamReport } from '../../core/models/api.models';
import { FraudMonitoringService } from '../../core/services/admin.service';
import { NotificationService } from '../../core/services/ui.services';
import { SCAM_CATEGORY_LABELS, apiErrorMessage } from '../../core/utils/api-utils';
import { EmptyStateComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { FlagsTableComponent, HeldTransfersTableComponent } from './fraud-tables';

@Component({
  selector: 'app-held-transfers',
  imports: [FormsModule, MatFormFieldModule, MatSelectModule, MatIconModule, HeldTransfersTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Held transfers</h1><p>High-risk transfers in their cooling-off window, and how earlier holds were resolved.</p></div>
        <mat-form-field subscriptSizing="dynamic" style="width:220px">
          <mat-label>Status</mat-label>
          <mat-select [ngModel]="status()" (ngModelChange)="status.set($event)">
            <mat-option value="HELD">On hold now</mat-option><mat-option value="RELEASED">Released</mat-option>
            <mat-option value="CANCELLED">Cancelled by customer</mat-option><mat-option value="REJECTED_BY_ADMIN">Rejected by bank</mat-option>
            <mat-option value="">All</mat-option>
          </mat-select>
        </mat-form-field>
      </header>
      <div class="card flush">
        @for (s of [status()]; track s) { <app-held-transfers-table [status]="s" /> }
      </div>
    </div>
  `,
})
export class HeldTransfersComponent {
  protected readonly status = signal<HoldStatus | ''>('HELD');
}

@Component({
  selector: 'app-mule-detection',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatSelectModule, MatIconModule, MatProgressSpinnerModule, FlagsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Mule detection</h1><p>Accounts that collect money from many people and pass it on fast: the classic money-mule pattern.</p></div>
        <button type="button" class="btn btn-primary" (click)="run()" [disabled]="running()">
          @if (running()) { <mat-spinner diameter="18" /> } @else { <mat-icon>radar</mat-icon> } Run detection now
        </button>
      </header>

      <section class="grid grid-3 stagger">
        <div class="card rule"><mat-icon>call_merge</mat-icon><b>Fan-in</b><p class="muted small">Money arrives from <strong>5 or more different senders</strong> within 24 hours.</p></div>
        <div class="card rule"><mat-icon>bolt</mat-icon><b>Fast-out</b><p class="muted small"><strong>80% or more</strong> of it is sent onward within 2 hours of the last deposit.</p></div>
        <div class="card rule"><mat-icon>schedule</mat-icon><b>Always on</b><p class="muted small">The detection job runs automatically every 15 minutes. Confirmed mules are frozen and blocked.</p></div>
      </section>

      @if (result(); as r) {
        <div class="alert" [class.warning]="r.newFlags > 0" [class.success]="r.newFlags === 0" role="status">
          <mat-icon>{{ r.newFlags > 0 ? 'flag' : 'task_alt' }}</mat-icon>
          <span>Ran at {{ r.ranAt | date: 'h:mm:ss a' }}: checked {{ r.candidatesChecked }} fan-in candidate(s), raised <strong>{{ r.newFlags }}</strong> new flag(s).</span>
        </div>
      }

      <div class="card flush">
        <div class="row pad">
          <h2>Suspected mule accounts</h2><span class="spacer"></span>
          <mat-form-field subscriptSizing="dynamic" style="width:200px">
            <mat-label>Review status</mat-label>
            <mat-select [ngModel]="status()" (ngModelChange)="status.set($event)">
              <mat-option value="OPEN">Open</mat-option><mat-option value="CONFIRMED">Confirmed</mat-option>
              <mat-option value="DISMISSED">Dismissed</mat-option><mat-option value="">All</mat-option>
            </mat-select>
          </mat-form-field>
        </div>
        @for (k of [status() + version()]; track k) { <app-flags-table [status]="status()" type="SUSPECTED_MULE" /> }
      </div>
    </div>
  `,
  styles: [`
    .rule { display: flex; flex-direction: column; gap: 6px; } .rule .mat-icon { color: var(--violet); }
    .pad { padding: 18px 24px 8px; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
  `],
})
export class MuleDetectionComponent {
  private readonly fraud = inject(FraudMonitoringService);
  private readonly notify = inject(NotificationService);
  protected readonly status = signal<FlagStatus | ''>('OPEN');
  protected readonly running = signal(false);
  protected readonly result = signal<MuleDetectionResult | null>(null);
  protected readonly version = signal(0);

  protected run(): void {
    this.running.set(true);
    this.fraud.runMuleDetection().subscribe({
      next: r => { this.result.set(r); this.running.set(false); this.version.update(v => v + 1); },
      error: err => { this.running.set(false); this.notify.error(apiErrorMessage(err)); },
    });
  }
}

@Component({
  selector: 'app-scam-reports',
  imports: [FormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatIconModule, MatPaginatorModule, EmptyStateComponent, SkeletonComponent, FlagsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Scam reports</h1><p>Reports submitted by customers. Three reports from different customers flag an account automatically.</p></div></header>

      <div class="card flush">
        <div class="card-head pad"><h2><mat-icon>groups</mat-icon>Community-reported accounts</h2></div>
        <app-flags-table status="" type="COMMUNITY_REPORTED" [size]="5" />
      </div>

      <div class="card flush">
        <div class="row pad">
          <h2>All reports</h2><span class="spacer"></span>
          <mat-form-field subscriptSizing="dynamic" style="width:260px">
            <mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
            <mat-label>Search account number</mat-label>
            <input matInput inputmode="numeric" [ngModel]="search()" (ngModelChange)="search.set($event); search$.next($event)" />
          </mat-form-field>
        </div>
        @if (!page()) { <div style="padding:20px"><app-skeleton [count]="4" /></div> }
        @else if (page()!.totalElements === 0) { <app-empty-state icon="inbox" title="No reports" /> }
        @else {
          <div class="table-wrap">
            <table class="admin-table">
              <thead><tr><th>Reference</th><th>Reported account</th><th>Category</th><th>Description</th><th>Reporter</th><th>Date</th></tr></thead>
              <tbody>
                @for (r of page()!.content; track r.id) {
                  <tr><td class="mono">{{ r.reference }}</td><td class="mono">{{ r.reportedAccount }}</td><td><span class="chip warning">{{ label(r.category) }}</span></td>
                    <td class="reason">{{ r.description }}</td><td><b>{{ r.reporterName }}</b><br><span class="faint tiny">{{ r.reporterEmail }}</span></td>
                    <td class="small">{{ r.createdAt | date: 'd MMM y' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25]" (page)="onPage($event)" />
        }
      </div>
    </div>
  `,
  styles: [`.pad { padding: 18px 24px 8px; }`],
})
export class ScamReportsComponent implements OnInit {
  private readonly fraud = inject(FraudMonitoringService);
  private readonly notify = inject(NotificationService);
  protected readonly page = signal<Page<ScamReport> | null>(null);
  protected readonly search = signal('');
  protected readonly search$ = new Subject<string>();
  private pageIndex = 0;
  private pageSize = 10;

  constructor() { this.search$.pipe(debounceTime(350)).subscribe(() => { this.pageIndex = 0; this.load(); }); }

  ngOnInit(): void { this.load(); }

  protected label(c: string): string { return SCAM_CATEGORY_LABELS[c] ?? c; }
  protected onPage(e: PageEvent): void { this.pageIndex = e.pageIndex; this.pageSize = e.pageSize; this.load(); }

  private load(): void {
    this.fraud.reports({ page: this.pageIndex, size: this.pageSize, search: this.search().trim() }).subscribe({
      next: p => this.page.set(p), error: err => this.notify.error(apiErrorMessage(err)),
    });
  }
}
