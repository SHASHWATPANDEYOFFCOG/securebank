import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ScamCategory, ScamReport, ScamReportResult } from '../../core/models/api.models';
import { ScamReportService } from '../../core/services/banking.services';
import { NotificationService } from '../../core/services/ui.services';
import { SCAM_CATEGORY_LABELS, apiErrorMessage } from '../../core/utils/api-utils';

const CATEGORIES: { value: ScamCategory; icon: string; hint: string }[] = [
  { value: 'FAKE_JOB', icon: 'work_off', hint: 'Paid to get hired, task or "like" jobs' },
  { value: 'INVESTMENT', icon: 'trending_down', hint: 'Guaranteed returns, crypto or trading groups' },
  { value: 'DIGITAL_ARREST', icon: 'local_police', hint: 'Fake police, CBI or customs on a video call' },
  { value: 'KYC_UPDATE', icon: 'badge', hint: 'Links or calls to "update KYC" or unblock accounts' },
  { value: 'OTHER', icon: 'more_horiz', hint: 'Lottery, loans, romance or anything else' },
];

@Component({
  selector: 'app-report-scam',
  imports: [ReactiveFormsModule, DatePipe, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <header class="page-head">
        <div><h1>Report a scam account</h1><p>Your report warns other customers before they pay the same account.</p></div>
      </header>

      <div class="why card rise">
        <mat-icon class="filled">groups</mat-icon>
        <p><strong>Community protection.</strong> When three different customers report the same account, Scam Shield flags it.
          Anyone who tries to pay it then sees a warning or a cooling-off pause, and our fraud team reviews it.</p>
      </div>

      @if (result(); as r) {
        <section class="card done rise" role="status">
          <span class="ok"><mat-icon class="filled">task_alt</mat-icon></span>
          <h2>Report received</h2>
          <p class="ref">Reference <span class="mono">{{ r.report.reference }}</span></p>
          <p class="muted">{{ r.message }}</p>
          @if (r.accountFlagged) { <span class="chip warning"><mat-icon>flag</mat-icon>Account is now flagged for other customers</span> }
          <div class="alert info" style="text-align:left"><mat-icon>support_agent</mat-icon><span>If you have already lost money, call <strong>1930</strong> right away and file a complaint at
            <a href="https://cybercrime.gov.in" target="_blank" rel="noopener">cybercrime.gov.in</a>. The sooner you report, the better the chance of recovery.</span></div>
          <button type="button" class="btn" (click)="startOver()"><mat-icon>add</mat-icon>Report another account</button>
        </section>
      } @else {
        <form class="card form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <mat-form-field>
            <mat-label>Suspected account number</mat-label>
            <input matInput formControlName="accountNumber" inputmode="numeric" maxlength="12" autocomplete="off" (input)="digitsOnly()" />
            <mat-hint align="end">{{ form.controls.accountNumber.value.length }}/12</mat-hint>
            @if (form.controls.accountNumber.touched && form.controls.accountNumber.invalid) { <mat-error>Enter the 12-digit account number</mat-error> }
          </mat-form-field>

          <fieldset>
            <legend>What kind of scam was it?</legend>
            <div class="cats" role="radiogroup">
              @for (c of categories; track c.value) {
                <button type="button" class="cat" role="radio" [attr.aria-checked]="category() === c.value" [class.selected]="category() === c.value"
                        (click)="form.controls.category.setValue(c.value)">
                  <mat-icon>{{ c.icon }}</mat-icon><b>{{ label(c.value) }}</b><span>{{ c.hint }}</span>
                </button>
              }
            </div>
            @if (form.controls.category.touched && form.controls.category.invalid) { <p class="danger-text small">Choose a category</p> }
          </fieldset>

          <mat-form-field>
            <mat-label>What happened?</mat-label>
            <textarea matInput formControlName="description" rows="5" maxlength="1000"
                      placeholder="How were you contacted, what were you asked to do, and when?"></textarea>
            <mat-hint align="end">{{ form.controls.description.value.length }}/1000</mat-hint>
            @if (form.controls.description.touched && form.controls.description.invalid) { <mat-error>Please write at least 20 characters</mat-error> }
          </mat-form-field>

          <p class="faint small"><mat-icon style="font-size:15px;width:15px;height:15px;vertical-align:-3px">lock</mat-icon>
            Your name is never shown to the reported account holder or to other customers.</p>

          @if (error()) { <div class="alert danger" role="alert"><mat-icon>error</mat-icon><span>{{ error() }}</span></div> }

          <button type="submit" class="btn btn-primary btn-lg" [disabled]="busy()">
            @if (busy()) { <mat-spinner diameter="20" /> Submitting… } @else { <mat-icon>send</mat-icon> Submit report }
          </button>
        </form>
      }

      @if (mine().length) {
        <section class="card">
          <div class="card-head"><h2><mat-icon>history</mat-icon>Your reports</h2></div>
          <ul class="reports">
            @for (r of mine(); track r.id) {
              <li><span class="mono">{{ r.reference }}</span><span class="chip">{{ label(r.category) }}</span><span class="mono muted">{{ r.reportedAccount }}</span>
                <span class="spacer"></span><span class="faint small">{{ r.createdAt | date: 'd MMM y' }}</span></li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: [`
    .narrow { max-width: 820px; }
    .why { display: flex; gap: 14px; align-items: flex-start; background: radial-gradient(100% 120% at 0% 0%, rgba(34,211,238,.12), transparent 60%), var(--card); }
    .why .mat-icon { color: var(--accent); }
    .why p { color: var(--text-2); font-size: .92rem; }
    fieldset { border: 0; padding: 0; margin: 4px 0 18px; }
    legend { font-weight: 600; margin-bottom: 10px; }
    .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
    .cat { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 14px; border-radius: 16px; border: 1px solid var(--border); background: var(--card-2);
      color: var(--text); text-align: left; font: inherit; cursor: pointer; transition: border-color var(--t-fast), background var(--t-fast); }
    .cat .mat-icon { color: var(--warning); }
    .cat span { font-size: .78rem; color: var(--muted); }
    .cat.selected { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent) inset; }
    .done { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
    .ok { display: grid; place-items: center; width: 72px; height: 72px; border-radius: 22px; background: var(--success-soft); color: var(--success); }
    .ok .mat-icon { font-size: 38px; width: 38px; height: 38px; }
    .ref { font-size: 1.05rem; }
    .reports { list-style: none; margin: 0; padding: 0; }
    .reports li { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--border); }
    mat-spinner { --mat-progress-spinner-active-indicator-color: #03141A; }
  `],
})
export class ReportScamComponent implements OnInit {
  private readonly service = inject(ScamReportService);
  private readonly notify = inject(NotificationService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly categories = CATEGORIES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<ScamReportResult | null>(null);
  protected readonly mine = signal<ScamReport[]>([]);

  protected readonly form = this.fb.group({
    accountNumber: ['', [Validators.required, Validators.pattern(/^\d{12}$/)]],
    category: this.fb.control<ScamCategory | ''>('', Validators.required),
    description: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
  });
  protected readonly category = toSignal(this.form.controls.category.valueChanges, { initialValue: '' as ScamCategory | '' });

  ngOnInit(): void { this.loadMine(); }

  protected label(c: string): string { return SCAM_CATEGORY_LABELS[c] ?? c; }

  protected digitsOnly(): void {
    const c = this.form.controls.accountNumber;
    const clean = c.value.replace(/\D/g, '').slice(0, 12);
    if (clean !== c.value) c.setValue(clean);
  }

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { accountNumber, category, description } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.service.report({ accountNumber, category: category as ScamCategory, description }).subscribe({
      next: r => { this.result.set(r); this.busy.set(false); this.notify.success(`Report ${r.report.reference} received.`); this.loadMine(); },
      error: err => { this.busy.set(false); this.error.set(apiErrorMessage(err)); },
    });
  }

  protected startOver(): void {
    this.result.set(null);
    this.form.reset({ accountNumber: '', category: '', description: '' });
  }

  private loadMine(): void {
    this.service.mine().subscribe({ next: r => this.mine.set(r), error: () => undefined });
  }
}
