import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { MdmDuplicateMatch } from '@core';
import { TranslatePipe } from '@shared';
import { MdmMatchListComponent } from './mdm-match-list.component';

/**
 * Pre-save interception: when the partner being saved has duplicates the user must decide — open the merge wizard, look at the existing
 * partner, ignore the warning and save anyway (recorded as KeepBoth), or go back to the form.
 */
@Component({
  selector: 'app-mdm-duplicate-warning-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzModalModule, MdmMatchListComponent, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'MDM.UI.duplicates.modal.title' | translate"
      [nzFooter]="footer"
      nzWidth="720px"
      [nzClosable]="!busy()"
      [nzMaskClosable]="false"
      (nzOnCancel)="cancelled.emit()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          class="intro"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'MDM.UI.duplicates.modal.message' | translate"
        ></nz-alert>
        <app-mdm-match-list
          [matches]="matches()"
          (openMerge)="openMerge.emit($event)"
          (viewPartner)="viewPartner.emit($event)"
        />
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button data-test="cancel" [disabled]="busy()" (click)="cancelled.emit()">
        {{ 'MDM.UI.duplicates.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        nzDanger
        data-test="ignore"
        [nzLoading]="busy()"
        (click)="ignored.emit()"
      >
        {{ 'MDM.UI.duplicates.action.ignore' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .intro {
      margin-bottom: 12px;
    }
  `,
})
export class MdmDuplicateWarningModalComponent {
  readonly open = input(false);
  readonly matches = input<readonly MdmDuplicateMatch[]>([]);
  /** Saving after "ignore": the buttons wait. */
  readonly busy = input(false);
  readonly openMerge = output<MdmDuplicateMatch>();
  readonly viewPartner = output<MdmDuplicateMatch>();
  /** Ignore the warning and save anyway. */
  readonly ignored = output<void>();
  readonly cancelled = output<void>();
}
