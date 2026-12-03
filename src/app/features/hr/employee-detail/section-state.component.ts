import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { SliceError } from './employee-360.store';

const ERROR_KEYS: Readonly<Record<SliceError, string>> = {
  forbidden: 'HCM360.NOT_AVAILABLE',
  missing: 'HCM360.SECTION_MISSING',
  failed: 'HCM360.LOAD_ERROR',
};

/** Wraps a section: a spinner while it loads, the reason instead of the content when it could not be read. */
@Component({
  selector: 'app-section-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzSpinModule, TranslatePipe],
  template: `
    @if (errorKey(); as key) {
      <nz-alert nzType="info" nzShowIcon data-testid="section-error" [nzMessage]="key | translate" />
    } @else {
      <nz-spin [nzSpinning]="loading()">
        <ng-content />
      </nz-spin>
    }
  `,
})
export class SectionStateComponent {
  readonly loading = input(false);
  readonly error = input<SliceError | null>(null);

  protected readonly errorKey = computed(() => {
    const error = this.error();

    return error === null ? null : ERROR_KEYS[error];
  });
}
