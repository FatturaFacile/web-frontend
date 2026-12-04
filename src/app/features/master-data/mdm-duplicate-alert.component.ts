import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { MdmDuplicateMatch } from '@core';
import { TranslatePipe } from '@shared';
import { MdmMatchListComponent } from './mdm-match-list.component';

/**
 * Non-intrusive banner of the customer / supplier form: while the user types or autofills the key fields, the stored partners that look
 * like the one being entered are listed with their score and reasons. Hidden while there is no match.
 */
@Component({
  selector: 'app-mdm-duplicate-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, MdmMatchListComponent, TranslatePipe],
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
  `,
  template: `
    @if (matches().length > 0) {
      <nz-alert
        data-test="duplicate-alert"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'MDM.UI.duplicates.alertTitle' | translate"
        [nzDescription]="description"
      ></nz-alert>
      <ng-template #description>
        <p data-test="duplicate-count">
          {{ 'MDM.UI.duplicates.alertDescription' | translate: { count: matches().length } }}
        </p>
        <app-mdm-match-list
          [matches]="matches()"
          (openMerge)="openMerge.emit($event)"
          (viewPartner)="viewPartner.emit($event)"
        />
      </ng-template>
    } @else if (failed()) {
      <nz-alert
        data-test="duplicate-check-failed"
        nzType="info"
        nzShowIcon
        [nzMessage]="'MDM.UI.duplicates.checkFailed' | translate"
      ></nz-alert>
    }
  `,
})
export class MdmDuplicateAlertComponent {
  readonly matches = input<readonly MdmDuplicateMatch[]>([]);
  /** The last duplicate check could not be run: the user is told to check by hand. */
  readonly failed = input(false);
  readonly openMerge = output<MdmDuplicateMatch>();
  readonly viewPartner = output<MdmDuplicateMatch>();
}
