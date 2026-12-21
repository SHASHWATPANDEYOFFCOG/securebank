import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { Page, SecurityEvent, SecurityStatus, UnfreezeResponse } from '../../core/models/api.models';
import { AuditService, SecurityService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { apiErrorMessage, enumLabel } from '../../core/utils/api-utils';
import { PanicFreezeButtonComponent, UnfreezeDialogComponent } from '../../shared/components/panic-freeze.components';
import { SkeletonComponent } from '../../shared/components/ui.components';
import { MaskAccountPipe, RelativeTimePipe } from '../../shared/pipes/pipes';
import { PasswordStrengthComponent, strongPasswordValidator } from '../auth/password-strength';

function differentPassword(group: AbstractControl): ValidationErrors | null {
  const current = group.get('currentPassword')?.value;
  const next = group.get('newPassword')?.value;
  return current && next && current === next ? { same: true } : null;
}

@Component({
  selector: 'app-security-center',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, MatIconModule, MatFormFieldModule, MatInputModule, MatPaginatorModule, MatProgressSpinnerModule,
    MaskAccountPipe, RelativeTimePipe, PanicFreezeButtonComponent, SkeletonComponent, PasswordStrengthComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Security center</h1><p>Your protection status, sign-in activity and emergency controls.</p></div></header>

      @if (loading()) {
        <app-skeleton [count]="3" [height]="110" />
      } @else if (error()) {
        <div class="alert danger"><mat-icon>error</mat-icon><span>{{ error() }}</span></div>
      } @else if (status(); as s) {
        @if (s.panicFrozen) {
          <section class="frozen-banner rise" role="status">
            <mat-icon class="filled">ac_unit</mat-icon>
            <div class="grow"><strong>Panic Freeze is on.</strong> Activated {{ s.panicFrozenAt | date: 'd MMM y, h:mm a' }}. No money can leave your accounts.</div>
            <button type="button" class="btn" (click)="unfreeze()"><mat-icon>lock_open</mat-icon>Lift freeze</button>
          </section>
        }

        <section class="grid grid-4 stagger">
          <div class="status-tile ok"><mat-icon class="filled">shield</mat-icon><div><b>Scam Shield</b><span>{{ s.scamShieldEnabled ? 'Active on every transfer' : 'Off' }}</span></div></div>
          <div class="status-tile" [class.ok]="!s.panicFrozen" [class.bad]="s.panicFrozen"><mat-icon class="filled">{{ s.panicFrozen ? 'ac_unit' : 'lock_open' }}</mat-icon>
            <div><b>{{ s.panicFrozen ? 'Frozen' : 'Not frozen' }}</b><span>{{ s.activeAccounts }} of {{ s.totalAccounts }} accounts active</span></div></div>
          <div class="status-tile" [class.warn]="s.activeHolds > 0" [class.ok]="s.activeHolds === 0"><mat-icon class="filled">pause_circle</mat-icon>
            <div><b>{{ s.activeHolds }} on hold</b><span>{{ s.pendingConfirmations }} awaiting confirmation</span></div></div>
          <div class="status-tile ok"><mat-icon class="filled">key</mat-icon><div><b>Password</b>
            <span>{{ s.passwordChangedAt ? 'Changed ' + (s.passwordChangedAt | relativeTime) : 'Never changed' }}</span></div></div>
        </section>

        <section class="grid grid-2">
          <div class="card">
            <div class="card-head"><h2><mat-icon>notifications_active</mat-icon>Active warnings</h2></div>
            @if (s.warnings.length === 0) {
              <div class="all-clear"><mat-icon class="filled">verified_user</mat-icon><span>No active warnings. Everything looks normal.</span></div>
            } @else {
              <div class="stack">@for (w of s.warnings; track w) { <div class="alert warning"><mat-icon>warning</mat-icon><span>{{ w }}</span></div> }</div>
            }
            <h3 style="margin-top:22px">Account freeze state</h3>
            <ul class="accts">
              @for (a of s.accounts; track a.id) {
                <li><span class="mono">{{ a.accountNumber | maskAccount }}</span><span class="muted small">{{ a.accountType === 'SAVINGS' ? 'Savings' : 'Current' }}</span><span class="spacer"></span>
                  @if (a.status === 'ACTIVE') { <span class="chip success"><span class="dot"></span>Active</span> }
                  @else { <span class="chip danger"><mat-icon>ac_unit</mat-icon>{{ a.freezeReason === 'PANIC' ? 'Frozen by you' : 'Frozen by bank' }}</span> }</li>
              }
            </ul>
          </div>

          <div class="stack" style="gap:18px">
            @if (!s.panicFrozen) { <app-panic-freeze-button variant="card" (frozen)="load()" /> }
            <div class="card">
              <div class="card-head"><h2><mat-icon>login</mat-icon>Recent sign-ins</h2></div>
              <ul class="events">
                @for (e of s.recentLogins; track e.id) {
                  <li><mat-icon [class.bad]="e.action === 'LOGIN_FAILED'">{{ e.action === 'LOGIN_FAILED' ? 'gpp_bad' : 'login' }}</mat-icon>
                    <div class="grow"><b>{{ e.action === 'LOGIN_FAILED' ? 'Failed sign-in attempt' : 'Signed in' }}</b><span class="faint small">IP {{ e.ipAddress || 'unknown' }}</span></div>
                    <span class="faint small">{{ e.timestamp | relativeTime }}</span></li>
                } @empty { <li class="muted small">No sign-in activity recorded yet.</li> }
              </ul>
            </div>
          </div>
        </section>

        <section class="grid grid-2">
          <form class="card form" [formGroup]="pwForm" (ngSubmit)="changePassword()" novalidate>
            <div class="card-head"><h2><mat-icon>password</mat-icon>Change password</h2></div>
            <mat-form-field><mat-label>Current password</mat-label><input matInput type="password" formControlName="currentPassword" autocomplete="current-password" /></mat-form-field>
            <mat-form-field><mat-label>New password</mat-label><input matInput type="password" formControlName="newPassword" autocomplete="new-password" />
              @if (pwForm.controls.newPassword.touched && pwForm.controls.newPassword.hasError('weakPassword')) { <mat-error>Use a stronger password</mat-error> }</mat-form-field>
            <app-password-strength [value]="newPw()" />
            @if (pwForm.hasError('same')) { <p class="danger-text small">Choose a password different from your current one.</p> }
            <p class="faint small">After a password change, Scam Shield checks your transfers more closely for 24 hours.</p>
            @if (pwError()) { <div class="alert danger"><mat-icon>error</mat-icon><span>{{ pwError() }}</span></div> }
            <button type="submit" class="btn btn-primary" [disabled]="pwBusy()" style="align-self:flex-start">@if (pwBusy()) { <mat-spinner diameter="18" /> } Update password</button>
          </form>

          <div class="card flush">
            <div class="card-head" style="padding:24px 24px 0"><h2><mat-icon>history</mat-icon>Security events</h2></div>
            <ul class="events padded">
              @for (e of events()?.content ?? []; track e.id) {
                <li><mat-icon>{{ iconFor(e.action) }}</mat-icon><div class="grow"><b>{{ label(e.action) }}</b><span class="faint small ellipsis">{{ e.details }}</span></div>
                  <span class="faint small nowrap">{{ e.timestamp | date: 'd MMM, h:mm a' }}</span></li>
              } @empty { <li class="muted small">No events yet.</li> }
            </ul>
            @if (events(); as p) { <mat-paginator [length]="p.totalElements" [pageIndex]="p.page" [pageSize]="p.size" [hidePageSize]="true" (page)="eventsPage($event)" /> }
          </div>
        </section>
        <p class="muted small">Lost money to a scam? Call the National Cyber Crime Helpline <strong>1930</strong> or report at <a href="https://cybercrime.gov.in" target="_blank" rel="noopener">cybercrime.gov.in</a>. <a routerLink="/report-scam">Report the account to SecureBank</a> too.</p>
      }
    </div>
  `,
  styles: [`
    .frozen-banner { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 18px 20px; border-radius: 18px; background: var(--danger-soft); border: 1px solid rgba(248,113,113,.4); }
    .frozen-banner > .mat-icon { color: var(--danger); }
    .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .status-tile { display: flex; gap: 14px; align-items: center; padding: 18px; border-radius: 18px; background: var(--card); border: 1px solid var(--border); }
    .status-tile div { display: flex; flex-direction: column; min-width: 0; }
    .status-tile span { font-size: .8rem; color: var(--muted); }
    .status-tile > .mat-icon { display: grid; place-items: center; width: 44px; height: 44px; padding: 10px; box-sizing: border-box; border-radius: 14px; font-size: 24px; flex-shrink: 0; }
    .status-tile.ok > .mat-icon { background: var(--success-soft); color: var(--success); }
    .status-tile.bad > .mat-icon { background: var(--danger-soft); color: var(--danger); }
    .status-tile.warn > .mat-icon { background: var(--warning-soft); color: var(--warning); }
    .all-clear { display: flex; gap: 10px; align-items: center; color: var(--success); padding: 12px 0; }
    .accts, .events { list-style: none; margin: 10px 0 0; padding: 0; }
    .accts li, .events li { display: flex; align-items: center; gap: 12px; padding: 11px 0; border-top: 1px solid var(--border); }
    .events.padded { padding: 0 24px; }
    .events .mat-icon { color: var(--accent); } .events .mat-icon.bad { color: var(--danger); }
    .nowrap { white-space: nowrap; }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
  `],
})
export class SecurityCenterComponent implements OnInit {
  private readonly security = inject(SecurityService);
  private readonly audit = inject(AuditService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly status = signal<SecurityStatus | null>(null);
  protected readonly events = signal<Page<SecurityEvent> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly pwBusy = signal(false);
  protected readonly pwError = signal<string | null>(null);

  protected readonly pwForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, strongPasswordValidator]],
  }, { validators: differentPassword });
  protected readonly newPw = toSignal(this.pwForm.controls.newPassword.valueChanges, { initialValue: '' });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.security.status().subscribe({
      next: s => { this.status.set(s); this.loading.set(false); },
      error: err => { this.error.set(apiErrorMessage(err)); this.loading.set(false); },
    });
    this.loadEvents(0);
  }

  private loadEvents(page: number): void {
    this.audit.myEvents(page, 8).subscribe({ next: p => this.events.set(p), error: () => undefined });
  }

  protected eventsPage(e: PageEvent): void { this.loadEvents(e.pageIndex); }

  protected unfreeze(): void {
    this.dialog.open(UnfreezeDialogComponent, { width: '480px', maxWidth: '94vw' }).afterClosed().subscribe((r?: UnfreezeResponse) => {
      if (r) { this.notify.success(r.message); this.load(); }
    });
  }

  protected changePassword(): void {
    if (this.pwForm.invalid) { this.pwForm.markAllAsTouched(); return; }
    const { currentPassword, newPassword } = this.pwForm.getRawValue();
    this.pwBusy.set(true);
    this.pwError.set(null);
    this.security.changePassword(currentPassword, newPassword).subscribe({
      next: r => { this.pwBusy.set(false); this.pwForm.reset(); this.notify.success(r.message); this.load(); },
      error: err => { this.pwBusy.set(false); this.pwError.set(apiErrorMessage(err)); },
    });
  }

  protected label(action: string): string { return enumLabel(action); }

  protected iconFor(action: string): string {
    if (action.startsWith('LOGIN_FAILED')) return 'gpp_bad';
    if (action.startsWith('LOGIN')) return 'login';
    if (action.startsWith('PANIC')) return 'emergency_home';
    if (action.startsWith('TRANSFER') || action.startsWith('HOLD')) return 'swap_horiz';
    if (action.startsWith('PAYEE')) return 'group';
    if (action.startsWith('PASSWORD')) return 'key';
    if (action.startsWith('SCAM')) return 'report';
    return 'history';
  }
}
