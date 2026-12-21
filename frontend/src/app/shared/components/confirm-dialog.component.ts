import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Observable, map } from 'rxjs';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger' | 'warning';
  icon?: string;
  /** Ask for an optional note (e.g. an admin's review reason). */
  noteLabel?: string;
}

export interface ConfirmDialogResult { confirmed: true; note?: string; }

@Component({
  selector: 'app-confirm-dialog',
  imports: [FormsModule, MatIconModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
      <div class="dialog-head">
        <span class="dialog-icon" [class.danger]="data.tone === 'danger'" [class.warning]="data.tone === 'warning'">
          <mat-icon>{{ data.icon ?? (data.tone === 'danger' ? 'warning' : 'help') }}</mat-icon>
        </span>
        <div class="stack" style="gap:6px">
          <h2 id="confirm-title">{{ data.title }}</h2>
          <p id="confirm-msg" class="muted">{{ data.message }}</p>
        </div>
      </div>
      @if (data.noteLabel) {
        <mat-form-field>
          <mat-label>{{ data.noteLabel }}</mat-label>
          <textarea matInput rows="3" maxlength="255" [ngModel]="note()" (ngModelChange)="note.set($event)"></textarea>
        </mat-form-field>
      }
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" (click)="ref.close()">{{ data.cancelLabel ?? 'Cancel' }}</button>
        <button type="button" class="btn" [class.btn-danger]="data.tone === 'danger'" [class.btn-primary]="data.tone !== 'danger'"
                (click)="ref.close({ confirmed: true, note: note() || undefined })" cdkFocusInitial>
          {{ data.confirmLabel ?? 'Confirm' }}
        </button>
      </div>
    </div>
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ConfirmDialogComponent, ConfirmDialogResult>>(MatDialogRef);
  protected readonly note = signal('');
}

/** Opens the confirm dialog and emits the result only when the user confirms. */
export function confirmAction(dialog: MatDialog, data: ConfirmDialogData): Observable<ConfirmDialogResult | undefined> {
  return dialog.open<ConfirmDialogComponent, ConfirmDialogData, ConfirmDialogResult>(ConfirmDialogComponent, {
    data, width: '480px', maxWidth: '94vw', autoFocus: 'dialog',
  }).afterClosed().pipe(map(r => r ?? undefined));
}
