import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import { Payee } from '../../core/models/api.models';
import { PayeeService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage } from '../../core/utils/api-utils';
import { confirmAction } from '../../shared/components/confirm-dialog.component';
import { EmptyStateComponent, SkeletonComponent } from '../../shared/components/ui.components';
import { AddPayeeDialogComponent } from './add-payee-dialog.component';

@Component({
  selector: 'app-payees',
  imports: [FormsModule, RouterLink, DatePipe, MatIconModule, MatFormFieldModule, MatInputModule, MatTooltipModule, EmptyStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Payees</h1><p>People and businesses you've saved. Names are verified by the bank and shown masked.</p></div>
        <button type="button" class="btn btn-primary" (click)="add()"><mat-icon>person_add</mat-icon>Add payee</button>
      </header>

      <div class="card flush">
        <div class="toolbar">
          <mat-form-field class="search" subscriptSizing="dynamic">
            <mat-icon matPrefix style="margin:0 8px 0 12px;color:var(--faint)">search</mat-icon>
            <mat-label>Search payees</mat-label>
            <input matInput [ngModel]="query()" (ngModelChange)="query.set($event)" />
          </mat-form-field>
          <span class="muted small">{{ filtered().length }} of {{ payees().length }}</span>
        </div>

        @if (loading()) {
          <div style="padding:20px"><app-skeleton [count]="4" [height]="60" /></div>
        } @else if (error()) {
          <div style="padding:20px"><div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div></div>
        } @else if (payees().length === 0) {
          <app-empty-state icon="group_add" title="No payees yet" message="Add someone you trust before you send them money.">
            <button class="btn btn-primary" (click)="add()"><mat-icon>person_add</mat-icon>Add your first payee</button>
          </app-empty-state>
        } @else {
          <ul class="payees">
            @for (p of filtered(); track p.id) {
              <li class="payee">
                <span class="avatar" [class.flag]="p.flagged">{{ p.nickname.charAt(0).toUpperCase() }}</span>
                <div class="info">
                  <div class="row" style="gap:8px;flex-wrap:wrap">
                    <strong>{{ p.nickname }}</strong>
                    @if (p.flagged) { <span class="chip danger"><mat-icon>report</mat-icon>Reported for scams</span> }
                    @else if (p.newPayee) { <span class="chip warning"><mat-icon>fiber_new</mat-icon>New · extra checks</span> }
                    @else { <span class="chip success"><mat-icon>verified</mat-icon>Trusted</span> }
                  </div>
                  <span class="meta"><span class="mono">{{ p.maskedName }}</span> · <span class="mono">{{ p.maskedAccountNumber }}</span></span>
                  <span class="meta faint">Added {{ p.addedAt | date: 'd MMM y' }} · {{ p.firstTransferAt ? 'First paid ' + (p.firstTransferAt | date: 'd MMM y') : 'Never paid' }}</span>
                </div>
                <div class="actions">
                  <a class="btn btn-sm" [routerLink]="['/transfers']" [queryParams]="{ to: p.accountNumber }"><mat-icon>send</mat-icon>Pay</a>
                  <button type="button" class="icon-btn" (click)="remove(p)" [attr.aria-label]="'Remove ' + p.nickname" matTooltip="Remove payee"><mat-icon>delete</mat-icon></button>
                </div>
              </li>
            } @empty {
              <li class="muted" style="padding:24px">No payees match "{{ query() }}".</li>
            }
          </ul>
        }
      </div>
    </div>
  `,
  styles: [`
    .toolbar { display: flex; align-items: center; gap: 14px; padding: 16px 20px; border-bottom: 1px solid var(--border); }
    .search { flex: 1; max-width: 420px; }
    .payees { list-style: none; margin: 0; padding: 0 8px; }
    .payee { display: flex; align-items: center; gap: 14px; padding: 16px 12px; border-bottom: 1px solid var(--border); }
    .payee:last-child { border-bottom: 0; }
    .avatar { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; flex-shrink: 0; font-weight: 800; background: var(--accent-soft); color: var(--accent); }
    .avatar.flag { background: var(--danger-soft); color: var(--danger); }
    .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .meta { font-size: .82rem; color: var(--muted); }
    .actions { display: flex; gap: 8px; align-items: center; }
    @media (max-width: 560px) { .payee { flex-wrap: wrap; } .actions { width: 100%; justify-content: flex-end; } }
  `],
})
export class PayeesComponent implements OnInit {
  private readonly service = inject(PayeeService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);

  protected readonly payees = signal<Payee[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.payees().filter(p => p.nickname.toLowerCase().includes(q) || p.accountNumber.includes(q) || p.maskedName.toLowerCase().includes(q)) : this.payees();
  });

  ngOnInit(): void { this.load(); }

  private load(): void {
    this.service.list().subscribe({
      next: p => { this.payees.set(p); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
  }

  protected add(): void {
    this.dialog.open(AddPayeeDialogComponent, { width: '520px', maxWidth: '94vw' }).afterClosed().subscribe((p?: Payee) => {
      if (p) { this.notify.success(`${p.nickname} saved as a payee.`); this.load(); }
    });
  }

  protected remove(p: Payee): void {
    confirmAction(this.dialog, {
      title: `Remove ${p.nickname}?`, message: 'You can add them again later. Their next payment will be treated as a first payment.',
      confirmLabel: 'Remove payee', tone: 'danger', icon: 'person_remove',
    }).pipe(filter(Boolean), switchMap(() => this.service.remove(p.id))).subscribe({
      next: () => { this.notify.success(`${p.nickname} removed.`); this.load(); },
      error: err => this.notify.error(apiErrorMessage(err)),
    });
  }
}
