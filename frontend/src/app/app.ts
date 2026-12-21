import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterOutlet } from '@angular/router';
import { LoadingService } from './core/services/ui.services';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MatProgressBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading.busy()) {
      <mat-progress-bar class="global-progress" mode="indeterminate" aria-label="Loading" />
    }
    <router-outlet />
  `,
  styles: [`
    .global-progress { position: fixed; top: 0; left: 0; right: 0; z-index: 1000; height: 3px;
      --mat-progress-bar-active-indicator-color: var(--accent); --mat-progress-bar-track-color: transparent; }
  `],
})
export class App {
  protected readonly loading = inject(LoadingService);
}
