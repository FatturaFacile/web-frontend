import { Component, computed, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { WeFeedback } from './we.util';

/** The outcome of an action: the text of the API when it sent one, else the dictionary text of the key. */
@Component({
  selector: 'app-we-feedback',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (feedback(); as current) {
      <nz-alert
        class="we-feedback"
        nzShowIcon
        nzCloseable
        [nzType]="current.type"
        [nzMessage]="current.key | translate: current.params ?? {}"
        [nzDescription]="current.text ?? null"
        (nzOnClose)="closed.emit()"
        role="status"
      ></nz-alert>
    }
  `,
  styles: ['.we-feedback{margin-bottom:16px;display:block}'],
})
export class WeFeedbackComponent {
  readonly feedback = input<WeFeedback | null>(null);
  readonly closed = output<void>();
}

/** A status as a tag with an icon and the text of its value (`WMSENT.V.<value>`): the colour is never the only cue. */
@Component({
  selector: 'app-we-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag class="we-tag" [nzColor]="color()">
      @if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <span>{{ label() | translate }}</span>
    </nz-tag>
  `,
  styles: ['.we-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class WeTagComponent {
  readonly value = input<string>('');
  readonly color = input<string>('default');
  readonly icon = input<string | null>(null);
  readonly label = computed(() => `WMSENT.V.${this.value()}`);
}
