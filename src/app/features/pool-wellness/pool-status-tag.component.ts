import { Component, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';

/** A status as a tag with an icon and the text of its value (`POOL.V.<value>`): the colour is never the only cue. */
@Component({
  selector: 'app-pool-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag class="status-tag" [nzColor]="color()">
      @if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <span>{{ labelKey() ?? 'POOL.V.' + value() | translate }}</span>
    </nz-tag>
  `,
  styles: ['.status-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class PoolTagComponent {
  /** Value of the enumeration; its label is the dictionary text `POOL.V.<value>`. */
  readonly value = input<string>('');
  /** Dictionary key of a label that is not an enumeration value (it replaces `POOL.V.<value>`). */
  readonly labelKey = input<string | null>(null);
  readonly color = input<string>('default');
  /** Classes of the FontAwesome icon, none for a tag without icon. */
  readonly icon = input<string | null>(null);
}
