import { Component, inject } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslatePipe } from '@shared';
import { GroupConsolidationStore } from './group-consolidation.store';

/** The failure of the last call of the store, as the translated text of its error code. */
@Component({
  selector: 'app-cons-error',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
        data-testid="cons-error"
      />
    }
  `,
  styles: [':host{display:block;margin-bottom:12px}'],
})
export class ConsErrorComponent {
  protected readonly store = inject(GroupConsolidationStore);
}
