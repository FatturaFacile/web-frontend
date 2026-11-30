import { Component, computed, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MspEnumName } from '@core';
import { TranslatePipe } from '@shared';
import { enumKey } from '../msp.util';

/** A status as a tag with an icon and the text of its value (`MSP.V.<enum>.<value>`): the colour is never the only cue. */
@Component({
  selector: 'app-msp-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag class="status-tag" [nzColor]="color()">
      @if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <span>{{ label() | translate }}</span>
    </nz-tag>
  `,
  styles: ['.status-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class MspTagComponent {
  /** Enumeration of the value (`contract_status`, `warranty_state`, ...). */
  readonly enumName = input.required<MspEnumName>();
  readonly value = input<string | null>(null);
  readonly color = input<string>('default');
  /** Classes of the FontAwesome icon, none for a tag without icon. */
  readonly icon = input<string | null>(null);

  protected readonly label = computed(() => enumKey(this.enumName(), this.value()));
}
