import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

export interface PasswordCheck { label: string; ok: boolean; }

/** Mirrors the backend PasswordPolicy so customers see the rule before they submit. */
export function passwordChecks(value: string): PasswordCheck[] {
  return [
    { label: '8+ characters', ok: value.length >= 8 },
    { label: 'Upper & lower case', ok: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { label: 'A number', ok: /\d/.test(value) },
    { label: 'A symbol', ok: /[^A-Za-z0-9]/.test(value) },
  ];
}

export function strongPasswordValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  if (!value) return null;
  return passwordChecks(value).every(c => c.ok) && value.length <= 64 ? null : { weakPassword: true };
}

@Component({
  selector: 'app-password-strength',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="strength" aria-live="polite">
      <div class="bars" aria-hidden="true">
        @for (i of [0, 1, 2, 3]; track i) { <span [class.on]="i < score()" [style.background]="i < score() ? color() : null"></span> }
      </div>
      <span class="label" [style.color]="color()">{{ label() }}</span>
      <ul>
        @for (c of checks(); track c.label) {
          <li [class.ok]="c.ok"><mat-icon>{{ c.ok ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>{{ c.label }}</li>
        }
      </ul>
    </div>
  `,
  styles: [`
    .strength { display: grid; grid-template-columns: 1fr auto; gap: 8px 12px; margin: -2px 0 10px; }
    .bars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; align-self: center; }
    .bars span { height: 4px; border-radius: 2px; background: rgba(255,255,255,.08); transition: background var(--t-med); }
    .label { font-size: .76rem; font-weight: 700; min-width: 56px; text-align: right; }
    ul { grid-column: 1 / -1; list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; }
    li { display: inline-flex; align-items: center; gap: 4px; font-size: .76rem; color: var(--faint); }
    li .mat-icon { width: 14px; height: 14px; font-size: 14px; }
    li.ok { color: var(--success); }
  `],
})
export class PasswordStrengthComponent {
  readonly value = input('');
  protected readonly checks = computed(() => passwordChecks(this.value()));
  protected readonly score = computed(() => (this.value() ? this.checks().filter(c => c.ok).length : 0));
  protected readonly label = computed(() => ['', 'Weak', 'Fair', 'Good', 'Strong'][this.score()]);
  protected readonly color = computed(() => ['var(--faint)', 'var(--danger)', 'var(--warning)', '#60A5FA', 'var(--success)'][this.score()]);
}
