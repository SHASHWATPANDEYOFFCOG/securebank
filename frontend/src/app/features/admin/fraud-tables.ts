import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter, switchMap } from 'rxjs';
import { AccountFlag, FlagStatus, FlagType, HeldTransfer, HoldStatus, Page } from '../../core/models/api.models';
import { FraudMonitoringService } from '../../core/services/admin.service';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { confirmAction } from '../../shared/components/confirm-dialog.component';
import { EmptyStateComponent, RiskBadgeComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { EnumLabelPipe, InrPipe, RelativeTimePipe } from '../../shared/pipes/pipes';

/** Held-transfer queue with the admin "reject and refund" action. */
@Component({
  selector: 'app-held-transfers-table',
  imports: [DatePipe, MatIconModule, MatPaginatorModule, MatTooltipModule, InrPipe, EnumLabelPipe, RelativeTimePipe, RiskBadgeComponent, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!page()) {
      <div style="padding:20px"><app-skeleton [count]="3" [height]="52" /></div>
    } @else if (page()!.totalElements === 0) {
      <app-empty-state icon="pause_circle" title="No held transfers" [message]="status() === 'HELD' ? 'Nothing is in a cooling-off window right now.' : 'No transfers match this filter.'" />
    } @else {
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Transfer</th><th>Customer</th><th>Receiver</th><th class="r">Amount</th><th>Risk</th><th>Triggered rules</th><th>Hold expiry</th><th>Status</th><th></th></tr></thead>
          <tbody>
            @for (h of page()!.content; track h.id) {
              <tr>
                <td><span class="mono">{{ h.referenceId.slice(0, 8).toUpperCase() }}</span><br><span class="faint tiny">{{ h.heldAt | date: 'd MMM, h:mm a' }}</span></td>
                <td><b>{{ h.customerName }}</b><br><span class="faint tiny">{{ h.customerEmail }}</span></td>
                <td><span class="mono">{{ h.receiverName }}</span><br><span class="mono faint tiny">{{ h.toAccount }}</span></td>
                <td class="r num"><b>{{ h.amount | inr }}</b></td>
                <td><app-risk-badge [level]="h.riskLevel" [score]="h.riskScore" /></td>
                <td><div class="rules">@for (r of h.rules; track r.code) { <span class="chip" [matTooltip]="r.reason">{{ r.name }}</span> }</div></td>
                <td>@if (h.status === 'HELD') { <span class="accent-text">{{ h.holdUntil | date: 'h:mm a' }}</span><br><span class="faint tiny">{{ h.holdUntil | relativeTime }}</span> }
                    @else { <span class="faint small">{{ h.resolvedAt | date: 'd MMM, h:mm a' }}</span> }</td>
                <td><span class="chip" [class.accent]="h.status === 'HELD'" [class.success]="h.status === 'CANCELLED'" [class.danger]="h.status === 'REJECTED_BY_ADMIN'">{{ h.status | enumLabel }}</span>
                  @if (h.resolutionNote) { <br><span class="faint tiny">{{ h.resolutionNote }}</span> }</td>
                <td class="r">@if (h.status === 'HELD') { <button type="button" class="btn btn-sm btn-outline-danger" (click)="reject(h)"><mat-icon>block</mat-icon>Reject</button> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (paginate()) { <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25, 50]" (page)="onPage($event)" /> }
    }
  `,
})
export class HeldTransfersTableComponent implements OnInit {
  readonly status = input<HoldStatus | ''>('HELD');
  readonly size = input(10);
  readonly paginate = input(true);
  readonly changed = output<void>();

  private readonly fraud = inject(FraudMonitoringService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  protected readonly page = signal<Page<HeldTransfer> | null>(null);
  private pageIndex = 0;
  private pageSize = 10;

  ngOnInit(): void { this.pageSize = this.size(); this.load(); }

  load(): void {
    this.fraud.heldTransfers({ page: this.pageIndex, size: this.pageSize, status: this.status() }).subscribe({
      next: p => this.page.set(p),
      error: err => this.notify.error(apiErrorMessage(err)),
    });
  }

  protected onPage(e: PageEvent): void { this.pageIndex = e.pageIndex; this.pageSize = e.pageSize; this.load(); }

  protected reject(h: HeldTransfer): void {
    confirmAction(this.dialog, {
      title: 'Reject this held transfer?',
      message: `${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(h.amount)} will be returned to ${h.customerName}. The customer sees that the bank stopped the payment.`,
      confirmLabel: 'Reject and refund', tone: 'danger', icon: 'block', noteLabel: 'Reason (recorded in the audit log)',
    }).pipe(filter(Boolean), switchMap(r => this.fraud.reject(h.id, r.note))).subscribe({
      next: () => { this.notify.success('Transfer rejected and funds returned.'); this.load(); this.changed.emit(); },
      error: err => this.notify.error(apiErrorMessage(err)),
    });
  }
}

/** Flagged-account review queue: confirm (freezes the account) or dismiss. */
@Component({
  selector: 'app-flags-table',
  imports: [DatePipe, MatIconModule, MatPaginatorModule, MatTooltipModule, EnumLabelPipe, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!page()) {
      <div style="padding:20px"><app-skeleton [count]="3" [height]="52" /></div>
    } @else if (page()!.totalElements === 0) {
      <app-empty-state icon="flag" title="No flagged accounts" message="Nothing matches this filter." />
    } @else {
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Account</th><th>Flag type</th><th class="r">Reports</th><th>Reason</th><th>Flagged</th><th>Review status</th><th></th></tr></thead>
          <tbody>
            @for (f of page()!.content; track f.id) {
              <tr>
                <td><span class="mono">{{ f.maskedAccountNumber }}</span><br><span class="mono faint tiny">{{ f.maskedHolderName || 'External account' }}</span></td>
                <td><span class="chip" [class.violet]="f.flagType === 'SUSPECTED_MULE'" [class.warning]="f.flagType === 'COMMUNITY_REPORTED'">
                  <mat-icon>{{ f.flagType === 'SUSPECTED_MULE' ? 'hub' : 'groups' }}</mat-icon>{{ f.flagType | enumLabel }}</span></td>
                <td class="r num">{{ f.flagType === 'COMMUNITY_REPORTED' ? f.reportCount : '—' }}</td>
                <td class="reason">{{ f.reason }}</td>
                <td><span class="small">{{ f.flaggedAt | date: 'd MMM y' }}</span></td>
                <td><span class="chip" [class.danger]="f.status === 'CONFIRMED'" [class.accent]="f.status === 'OPEN'">{{ f.status | enumLabel }}</span>
                  @if (f.reviewedBy) { <br><span class="faint tiny">by {{ f.reviewedBy }}</span> }</td>
                <td class="r">
                  @if (f.status === 'OPEN') {
                    <div class="row" style="gap:6px;justify-content:flex-end">
                      <button type="button" class="btn btn-sm btn-outline-danger" (click)="review(f, 'CONFIRM')"><mat-icon>gavel</mat-icon>Confirm</button>
                      <button type="button" class="btn btn-sm" (click)="review(f, 'DISMISS')"><mat-icon>close</mat-icon>Dismiss</button>
                    </div>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (paginate()) { <mat-paginator [length]="page()!.totalElements" [pageIndex]="page()!.page" [pageSize]="page()!.size" [pageSizeOptions]="[10, 25, 50]" (page)="onPage($event)" /> }
    }
  `,
})
export class FlagsTableComponent implements OnInit {
  readonly status = input<FlagStatus | ''>('OPEN');
  readonly type = input<FlagType | ''>('');
  readonly size = input(10);
  readonly paginate = input(true);
  readonly changed = output<void>();

  private readonly fraud = inject(FraudMonitoringService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  protected readonly page = signal<Page<AccountFlag> | null>(null);
  private pageIndex = 0;
  private pageSize = 10;

  ngOnInit(): void { this.pageSize = this.size(); this.load(); }

  load(): void {
    this.fraud.flags({ page: this.pageIndex, size: this.pageSize, status: this.status(), type: this.type() }).subscribe({
      next: p => this.page.set(p),
      error: err => this.notify.error(apiErrorMessage(err)),
    });
  }

  protected onPage(e: PageEvent): void { this.pageIndex = e.pageIndex; this.pageSize = e.pageSize; this.load(); }

  protected review(f: AccountFlag, action: 'CONFIRM' | 'DISMISS'): void {
    const confirm = action === 'CONFIRM';
    confirmAction(this.dialog, {
      title: confirm ? `Confirm ${f.maskedAccountNumber} as a scam account?` : `Dismiss this flag?`,
      message: confirm
        ? 'The account is frozen immediately, every transfer to it is blocked, and transfers already on hold to it are rejected and refunded.'
        : 'The flag is closed. Transfers to this account will no longer trigger the reported-receiver warning.',
      confirmLabel: confirm ? 'Confirm and freeze' : 'Dismiss flag', tone: confirm ? 'danger' : 'warning',
      icon: confirm ? 'gavel' : 'flag', noteLabel: 'Review note (recorded in the audit log)',
    }).pipe(filter(Boolean), switchMap(r => this.fraud.review(f.id, action, r.note))).subscribe({
      next: () => { this.notify.success(confirm ? 'Flag confirmed. The account is frozen.' : 'Flag dismissed.'); this.load(); this.changed.emit(); },
      error: err => this.notify.error(apiErrorMessage(err)),
    });
  }
}
