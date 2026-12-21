import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TransferResponse } from '../../core/models/api.models';
import { TransferService } from '../../core/services/banking.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { RiskMeterComponent, RiskRulesComponent } from '../../shared/components/risk.components';
import { InrPipe } from '../../shared/pipes/pipes';

/**
 * Step-up confirmation for a MEDIUM-risk transfer. Shows the backend's score and reasons; nothing here
 * re-scores the payment. The customer must tick the acknowledgement before the confirm call is allowed.
 */
@Component({
  selector: 'app-risk-warning-dialog',
  imports: [FormsModule, MatCheckboxModule, MatIconModule, MatProgressSpinnerModule, DatePipe, InrPipe, RiskMeterComponent, RiskRulesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog warn-dialog" role="alertdialog" aria-labelledby="rw-title" aria-describedby="rw-sub">
      <div class="warn-head">
        <span class="dialog-icon warning"><mat-icon class="filled">warning</mat-icon></span>
        <div class="stack" style="gap:4px">
          <span class="eyebrow warning-text">Scam Shield · Please check</span>
          <h2 id="rw-title">This payment looks unusual</h2>
          <p id="rw-sub" class="muted">{{ data.amount | inr }} to <strong class="mono">{{ data.receiverName }}</strong> ({{ data.toAccount }}). No money has moved yet.</p>
        </div>
      </div>

      <div class="body">
        <div class="meter-col">
          <app-risk-meter [score]="data.risk?.score ?? 0" [level]="data.risk?.level" [size]="200" />
          <p class="faint tiny center">Scores 30–69 need your confirmation. 70+ are paused for a cooling-off period.</p>
        </div>
        <div class="stack">
          <h3>Why we're asking</h3>
          <app-risk-rules [rules]="data.risk?.rules ?? []" />
        </div>
      </div>

      <details class="tips" open>
        <summary><mat-icon>tips_and_updates</mat-icon> How to spot a scam</summary>
        <ul>@for (tip of data.safetyTips ?? []; track tip) { <li>{{ tip }}</li> }</ul>
      </details>

      <label class="ack" [class.on]="acknowledged()">
        <mat-checkbox [ngModel]="acknowledged()" (ngModelChange)="acknowledged.set($event)" aria-describedby="ack-help">
          I know this person and this is not a request from a stranger.
        </mat-checkbox>
      </label>
      @if (data.confirmBy) { <p id="ack-help" class="faint tiny">Confirm before {{ data.confirmBy | date: 'h:mm a' }} or the payment is cancelled automatically.</p> }

      @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }

      <div class="dialog-actions">
        <button type="button" class="btn" (click)="cancel()" [disabled]="busy() !== null">
          @if (busy() === 'cancel') { <mat-spinner diameter="18" /> } <mat-icon>block</mat-icon> Cancel payment
        </button>
        <button type="button" class="btn btn-primary" (click)="confirm()" [disabled]="!acknowledged() || busy() !== null">
          @if (busy() === 'confirm') { <mat-spinner diameter="18" /> } <mat-icon>check</mat-icon> Confirm and send
        </button>
      </div>
    </div>
  `,
  styles: [`
    .warn-dialog { border-top: 3px solid var(--warning); padding-bottom: 0; }
    .warn-dialog .dialog-actions { position: sticky; bottom: 0; z-index: 1; margin: 0 -28px; padding: 14px 28px 20px; background: linear-gradient(transparent, var(--card) 28%); }
    .warn-head { display: flex; gap: 14px; align-items: flex-start; }
    .body { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 22px; align-items: start; }
    .meter-col { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 18px 10px; border-radius: 18px; background: rgba(8,11,18,.5); border: 1px solid var(--border); }
    .center { text-align: center; }
    .tips { border-radius: 14px; border: 1px solid var(--border); background: var(--card-2); padding: 12px 16px; }
    .tips summary { cursor: pointer; display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: .9rem; list-style: none; }
    .tips summary .mat-icon { color: var(--accent); }
    .tips ul { margin: 10px 0 0; padding-left: 20px; color: var(--text-2); font-size: .86rem; display: flex; flex-direction: column; gap: 6px; }
    .ack { display: block; padding: 12px 14px; border-radius: 14px; border: 1px solid rgba(251,191,36,.35); background: var(--warning-soft); transition: border-color var(--t-fast); }
    .ack.on { border-color: var(--success); background: var(--success-soft); }
    mat-spinner { --mat-progress-spinner-active-indicator-color: currentColor; }
    @media (max-width: 680px) { .body { grid-template-columns: 1fr; } }
  `],
})
export class RiskWarningDialogComponent {
  protected readonly data = inject<TransferResponse>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<RiskWarningDialogComponent, TransferResponse>>(MatDialogRef);
  private readonly transfers = inject(TransferService);

  protected readonly acknowledged = signal(false);
  protected readonly busy = signal<'confirm' | 'cancel' | null>(null);
  protected readonly error = signal<string | null>(null);

  protected confirm(): void {
    if (!this.acknowledged()) return;
    this.busy.set('confirm');
    this.error.set(null);
    this.transfers.confirm(this.data.referenceId).subscribe({
      next: r => this.ref.close(r),
      error: err => { this.busy.set(null); this.error.set(apiErrorMessage(err)); },
    });
  }

  protected cancel(): void {
    this.busy.set('cancel');
    this.error.set(null);
    this.transfers.cancel(this.data.referenceId).subscribe({
      next: r => this.ref.close(r),
      error: err => { this.busy.set(null); this.error.set(apiErrorMessage(err)); },
    });
  }
}
