import { Component, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';

/** A status as a tag with an icon and the text of its value (`WMSLOG.V.<value>`): the colour is never the only cue. */
@Component({
  selector: 'app-wl-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag class="wl-tag" [nzColor]="color()">
      @if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <span>{{ 'WMSLOG.V.' + value() | translate }}</span>
    </nz-tag>
  `,
  styles: ['.wl-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class WlTagComponent {
  /** Value of the enumeration; its label is the dictionary text `WMSLOG.V.<value>`. */
  readonly value = input<string>('');
  readonly color = input<string>('default');
  /** Classes of the FontAwesome icon, none for a tag without icon. */
  readonly icon = input<string | null>(null);
}
