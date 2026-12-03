import { Component, computed, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { BulkFeedback } from '../bulk-operations.util';

/** The outcome of an action: the dictionary text of the key, plus the text the API sent with a refusal. */
@Component({
  selector: 'app-bulk-feedback',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (feedback(); as current) {
      <nz-alert
        class="bulk-feedback"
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
  styles: ['.bulk-feedback{margin-bottom:16px;display:block}'],
})
export class BulkFeedbackComponent {
  readonly feedback = input<BulkFeedback | null>(null);
  readonly closed = output<void>();
}

const STATUS_STYLE: Record<string, { color: string; icon: string }> = {
  pending: { color: 'default', icon: 'fa-regular fa-clock' },
  validating: { color: 'processing', icon: 'fa-solid fa-magnifying-glass' },
  processing: { color: 'processing', icon: 'fa-solid fa-spinner fa-spin' },
  completed: { color: 'success', icon: 'fa-solid fa-circle-check' },
  failed: { color: 'error', icon: 'fa-solid fa-circle-xmark' },
  rolled_back: { color: 'warning', icon: 'fa-solid fa-rotate-left' },
};

/** An operation status as a tag with an icon and the text `BULK.STATUS.<status>`: colour is never the only cue. */
@Component({
  selector: 'app-bulk-status-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag class="bulk-status-tag" [nzColor]="style().color">
      <i [class]="style().icon" aria-hidden="true"></i>
      <span>{{ label() | translate }}</span>
    </nz-tag>
  `,
  styles: ['.bulk-status-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class BulkStatusTagComponent {
  readonly status = input.required<string>();
  readonly style = computed(() => STATUS_STYLE[this.status()] ?? STATUS_STYLE['pending']);
  readonly label = computed(() => `BULK.STATUS.${this.status()}`);
}
